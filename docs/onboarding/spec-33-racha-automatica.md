# spec-33 — Racha automática con los pagos de la Cartera

**Estado:** aprobado por WD y despachado (2026-12-09), después del PASA de spec-32.

## Por qué

WD (2026-12-09): "quiero que cada que ponga un pago de un cliente, se sume su streak, es decir aumentar a 1 el streak, es difícil para mí mantener eso de forma manual. si se pasan más de 2 días hábiles, reiniciárselo".

Hoy la racha (`ClienteCredito.racha`, `models/ClienteCredito.ts:29`) solo cambia con el CSV de Créditos. Las plantillas del piloto la muestran, y spec-27 la usa en los recordatorios.

## Aprobado por WD (2026-12-09)

Respuestas de WD a las preguntas del Arquitecto:

1. **"si"**: suma cuando el pago de la semana queda **cubierto completo**. Si se paga en partes, suma una sola vez, con la parte que lo completa.
2. **"pagar hasta 1 dia habil tarde suma +1"**.
3. **"es automatico despues de los 2 dias habiles"**, y para pagar justo 2 días hábiles tarde: **"se le reinicia la racha"**.
4. CSV de Créditos: "si lo llevamos por este medio sería lo mejor, no? menos equivocaciones". **El CSV deja de cambiar la racha.** Las rachas ya cargadas son el punto de partida.

La regla queda así. "Días hábiles tarde" son los días hábiles de México (`utils/fecha.ts`, sin fines de semana ni festivos oficiales y bancarios) que pasaron después del día que tocaba pagar:

| Caso | Racha |
|---|---|
| Se cubre el día del pago o antes (0 días hábiles tarde) | +1 |
| Se cubre 1 día hábil tarde | +1 |
| Se cubre 2 o más días hábiles tarde | 0 |
| Sin cubrir y ya van 2 días hábiles tarde | 0 **automático**, aunque todavía no pague. Al cubrirlo después ya no suma |
| Se deshace un comprobante y el pago que había contado vuelve a quedar abierto | Se revierte **exactamente** lo que hizo ese pago (+1 → −1; un reinicio regresa la racha que tenía antes) |
| Un pago que cerró el CSV (no lo cubrió un pago) | No cambia la racha |

- Cada pago semanal cambia la racha **una sola vez**: o suma, o la reinicia.
- La racha nunca baja de 0.
- Un cliente sin perfil del piloto (`ClienteCredito`) no tiene racha: no se hace nada.

## Qué hace

**Servidor**

- **Cuándo se cubre:** en la transición pura que ya cierra un pago cubierto (`closeIfCovered`, `mappers/creditPayment.mapper.ts:110`, `closedBy: "PAYMENT"`), se calcula el efecto en la racha: `INCREMENT` o `RESET`. El día de pago es el `paidOn` de la aplicación que lo completó. Los días hábiles tarde se cuentan con una función **pura** que reusa `isBusinessDayInMexico` y las piezas de `utils/fecha.ts`.
- **Guardar el efecto** en el pago cerrado, para poder revertirlo y para no aplicarlo dos veces. Por ejemplo: qué efecto tuvo y la racha que había antes de un reinicio. El inventario propone los campos.
- **Escribir la racha** en `ClienteCredito`, con operación **atómica** (§12), ligada por `numeroCredito`. Se aplica después de guardar la cartera, dentro del mismo patrón de concurrencia de `mutateCreditPayment`. Si falla, se loguea sin PII y queda marcado para que un reintento lo aplique; el inventario propone el mecanismo y que nunca se aplique doble.
- **Reinicio automático:** un proceso diario, en hora de México, revisa los pagos sin cubrir con 2 o más días hábiles tarde y que no han reiniciado su racha. Reinicia la racha a 0 y deja marcado ese pago para no repetirlo. El inventario propone dónde vive (patrón de los workers con intervalo que ya existen, p. ej. `metaEventsWorker`) y que sea seguro con varias instancias.
- **Deshacer un comprobante** (`removeProofPayment`): si el pago reabierto había cambiado la racha, se revierte su efecto.
- **CSV de Créditos** (`mappers/clienteCreditoCsv.mapper.ts`): la columna `racha` **ya no se aplica** (se ignora, sin error). Si el panel tiene un texto de ayuda o un resumen del CSV que menciona la racha, se ajusta para decir que la racha se calcula sola. El inventario lo ubica.
- **Logs:** solo `numeroCredito` enmascarado o ids, y el efecto. Sin teléfono, sin nombre (§22). Hay que ver si el número de crédito cuenta como dato sensible en logs, según lo que ya hace el logger.

**Panel**

- Sin pantallas nuevas. La racha que ya se muestra donde exista (p. ej. la Cartera o el piloto) se actualiza sola.

## Librerías evaluadas (Arquitecto, 2026-12-09)

- Días hábiles: `date-holidays`, ya instalado y usado en `utils/fecha.ts`.
- Proceso diario: el patrón de intervalo de los workers que ya existen, sin librería de cron nueva. `node-cron` 4.6.0 sigue instalado y lo usan 4 procesos (corrección del inventario: no se quitó en spec-26); se reusa su patrón. Si el inventario cree que hace falta una, se detiene y avisa (§13).
- Conclusión: ninguna librería nueva.

## Reglas (recordatorio)

- Types solo en `types/`.
- `*Input` en toda función nueva o tocada; sin `any`, `as` ni `interface`; TSDoc; límites (p. ej. los 2 y 1 días hábiles, el intervalo del proceso) en `limits.constants.ts`.
- Lógica pura en mappers, con tests.
- Archivo tocado = corregido completo.
- Nada de PII en logs.
- Tests con esperados literales:
  - 0 y 1 día hábil tarde → +1;
  - 2 días hábiles tarde → 0;
  - un viernes con lunes festivo cuenta bien los días hábiles;
  - pago en partes suma una vez;
  - reinicio automático una sola vez;
  - pagar después del reinicio no suma;
  - deshacer revierte +1 y revierte un reinicio a la racha anterior;
  - el CSV ya no cambia la racha;
  - sin perfil del piloto no pasa nada;
  - no se aplica doble con dos escrituras a la vez.

## Prueba manual de WD

1. Validar en la Cartera el comprobante de un cliente que paga a tiempo: su racha sube 1.
2. Pago físico 1 día hábil tarde: sube 1.
3. Un cliente que lleva 2 días hábiles sin pagar: su racha queda en 0 sola.
4. Deshacer el comprobante del paso 1: la racha regresa a como estaba.
5. Subir el CSV de Créditos con otra racha: no cambia.

## Decisiones técnicas (Arquitecto, 2026-12-09, a pregunta de Tests y del Revisor)

- **Perfil nuevo creado por el CSV:** la racha empieza en 0 (el default del schema). La columna `racha` se ignora por completo: una fila que **solo** trae racha ya no cuenta como fila del piloto.
- **Cómo se cuentan los días hábiles tarde:** son los días hábiles en (díaDePago, díaEnQueCubrió]. Si el día de pago cae en sábado, domingo o festivo y se cubre el lunes hábil, es **1** día tarde (+1). Queda con test.
- **Bloqueo `SIN_DATOS_PILOTO`:** salta cuando no hay perfil del piloto; eso no cambia. Su texto deja de pedir la racha: "No se puede mandar: a este cliente le falta nivel y límite. Cárgalos en el CSV de Créditos".
- **Deshacer un +1 cuando después hubo un reinicio:** la racha no cambia. El reinicio posterior manda, y la racha nunca baja de 0.
- **Fechas del test del festivo:** el lunes 16 de marzo de 2026 es festivo en `date-holidays` MX (verificado). Si toca pagar el viernes 13 y se paga el martes 17, es 1 día hábil tarde (+1).
- **No aplicar doble:** el inventario define la marca que hace atómica la escritura en `ClienteCredito` (por ejemplo, el efecto del pago pasa de "pendiente" a "aplicado" con un `updateOne` condicional) y el reintento la respeta.
- **Pendiente de WD:** la fecha de arranque del proceso diario, qué hace deshacer un reinicio cuando ya hubo pagos después, y si el proceso diario reinicia la racha por un pago reabierto al deshacer un comprobante.

## Decisiones del inventario (Arquitecto, 2026-12-09)

- **Diseño aprobado:**
  - las puras en `mappers/creditStreak.mapper.ts` y `types/creditStreak.types.ts`;
  - `businessDaysLateInMexico` en `utils/fecha.ts`, reusando `isBusinessDayInMexico`;
  - `streakEffect` en el ciclo y en el pago cerrado;
  - un registro (`streakEffects`) en `ClienteCredito` con `updateOne` condicionado por `key`, para no aplicar doble;
  - el barrido periódico `creditStreakSweep` con el patrón de node-cron (`asesorSweep`), que también reaplica los efectos pendientes.
- **D1:** el "día que tocaba pagar" es `dueDay`, el que ya se corrió por festivo, que es el que ve el cliente.
- **D2:** "Actualizar monto", cuando deja el pago cubierto con lo que ya se pagó, **sí** cuenta, con el `paidOn` del último pago aplicado: el cliente pagó lo que le tocaba. Un cierre del CSV **no** cuenta: el efecto solo se calcula cuando lo cubrieron pagos.
- **D3:** si hay perfiles repetidos con el mismo `numeroCredito`, se aplica a todos (`updateMany` con la misma condición de `key`). Se loguea un aviso sin el número.
- **D5:** la columna `racha` del CSV se acepta y se ignora sin error. El encabezado no cambia. Se quita de `hasPilotData`. El panel cambia sus textos para decir que la racha se calcula sola.
- **Logs:** solo la `key` (el día) y el id de la cartera, nunca `numeroCredito`.
- **Un reinicio automático no se revierte al deshacer un comprobante**, porque no lo causó ese pago.
- **Deshacer no reabre el ciclo:** el pago queda en el historial con un faltante. El barrido no revisa el historial, así que **la pregunta 3 a WD (que el barrido reinicie un pago reabierto) no aplica**.

## Decisiones de WD sobre los riesgos del Revisor (2026-12-09)

WD: "1.- creo que si. 2.- creo que si. 3.- si, esta bien. o sea la regla es, la fuente de verdad de las rachas va a ser el bot, el repo, si el csv sube algo de alguien que ya tenemos nosotros actualizado [...] la fuente de verdad es la que tenemos nosotros, no la del csv".

1. **Fecha de arranque:** el barrido automático solo considera los pagos cuyo `dueDay` cae en la fecha del deploy o después. Los pagos registrados cuentan igual para todos los créditos. La fecha de arranque es una constante con TSDoc; si el inventario propone otro mecanismo, se discute.
2. **Deshacer:**
   - si se deshace un pago que **reinició** la racha, la racha **no cambia** (esa semana sigue sin pagarse a tiempo);
   - si se deshace un pago que **sumó +1**, se resta 1, sin bajar de 0.
   - Ya no hace falta guardar la "racha previa" de un reinicio.
3. **La regla cambia** (reemplaza las filas 3 y 4 de la tabla):

| Caso | Racha |
|---|---|
| Se cubre a tiempo o 1 día hábil tarde | +1 |
| Pasan 2 días hábiles sin cubrir | 0 automático |
| Se cubre ese pago después del reinicio automático | **1** (primer pago de una racha nueva) |
| Se cubre 2 o más días hábiles tarde, antes del reinicio automático | **1** (reinicia y cuenta este pago) |
| Se deshace un comprobante y se vuelve a registrar | Cuenta otra vez, con su fecha real |

**La fuente de verdad de la racha es el sistema; el CSV no la cambia.**

**Clientes nuevos en el CSV.** WD: **"B"**. Un perfil nuevo siempre empieza con racha 0; el CSV nunca la pone, ni la primera vez. Coincide con la decisión técnica del perfil nuevo.

## Confirmaciones de WD (2026-12-09)

WD: "1.- desde hoy lo subimos. 2.- si, si se deshace, se cancela, se rechaza, se pasa a 0 si ya iba tarde".

- La fecha de arranque `CREDIT_STREAK_AUTO_RESET_START_DAY = "2026-12-09"` se queda así: el deploy es hoy.
- **Deshacer un RESTART** (el pago tardío que dejó la racha en 1) → **0**. Reemplaza el KEEP: esa semana sigue sin pagarse.

## Riesgo del Revisor "pagó a tiempo, validado tarde": WD elige C (2026-12-09)

WD: "para eso dejamos la ventana de 24 horas de no quitar el strike, por que en las proximas 24 horas ya debimos haber validado".

- **Opción C:** el equipo valida o captura dentro de la ventana. No se revierte un reinicio automático.
- **Corrección del umbral del barrido** (ya estaba aprobado: "se reinicia a 0 automáticamente **al tercer día hábil**"). El barrido reinicia cuando `businessDaysLateInMexico(dueDay → hoy) ≥ 3`, es decir, al empezar el tercer día hábil, no el segundo. Así el equipo tiene **todo el segundo día hábil** para validar un pago hecho el primer día hábil tarde. Con ≥ 2, un cliente que paga dentro de la tolerancia perdería la racha antes de que el equipo pudiera validar.
  - Ejemplo: le toca el lunes, paga el martes (1 tarde, +1) y el equipo valida a más tardar el miércoles. El jueves, si sigue sin cubrir, se reinicia.
- La constante `STREAK_AUTO_RESET_LATE_BUSINESS_DAYS` queda en **3**, con TSDoc que explique la ventana del equipo.
- El cálculo al cubrir no cambia: con `paidOn` 2 o más días hábiles tarde → RESTART (1).

## Deshacer un pago viejo (WD, 2026-12-09)

WD: "no deberia de deshacer un pago de la semana 1 en semanas posteriores".

- **La regla:** deshacer un pago cambia la racha **solo si ese pago es el último efecto de racha del crédito**:
  - un +1 → DECREMENT;
  - un RESTART → CANCEL, que da 0.
- Si después ya hubo **cualquier** otro efecto (+1, RESTART o RESET), la racha **no cambia** (KEEP). Deshacer en la Cartera sigue funcionando para corregir montos; solo deja de mover la racha.
- Con esto se resuelven los dos casos del Revisor: ya no se pierden semanas pagadas después.

## ✅ PASA FINAL (Revisor, 2026-12-09)

- **Rondas:**
  - 1: riesgo "pagó a tiempo, validado tarde" → WD eligió C y el umbral queda en 3;
  - 2: CANCEL;
  - 3: deshacer solo si es el último efecto → PASA.
- **Pruebas:** 3932 tests (antes 3877). Servidor y panel en 0.
- **Deploy:**
  - la lógica va en el servidor; el panel solo cambia textos;
  - `CREDIT_STREAK_AUTO_RESET_START_DAY = "2026-12-09"`: si el deploy no es hoy, hay que ajustarla;
  - no hay migración.
