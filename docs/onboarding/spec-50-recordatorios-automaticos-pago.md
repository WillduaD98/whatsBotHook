# spec-50: Recordatorios automáticos de pago (Cartera fase B2)

**Estado:** APROBADO por WD (2026-12-11). Despachado: primero el inventario.
- **Condición: no se instala nada.** Se usa el patrón de barrido de spec-53.
- Viene de spec-18, B2. Decisión previa de WD (2026-12-08): "para todos los recordatorios usamos los de piloto, los de -2 dias y -1 dia y el dia del pago".
- WD (2026-12-11): "la hora de envio a las 9:00 am, y luego otra vez a las 18:00 si no hemos recibido comprobante del pago si tienen que pagar ese dia, del resto solo 1 vez a los -2 y -1 dias. b.- fines de semana y festivos no cobramos entonces no enviamos mensajes, c.- pagos atrasados mandamos mensajes de plantilla de pago atrasado, -1 dia, -2 y atrasado largo o moroso, el moroso empieza ya despues de 3 o mas dias de falla. Hay que dar un boton a clientes que tienen guita como para ya no mandarselos, una opcion para esos atrasados. d.- dar un aviso diario de un reporte de los que no se han podido mandar por alguna razon, y si es falta de dato, el dato faltante o datos. e.- si cuenta."

## Reglas (de WD)
**Antes y el día del pago (plantillas del piloto):**
- Día −2, a las 9:00: `faltan_dos_dias_pago_racha`.
- Día −1, a las 9:00: `streak_alert`.
- Día 0 (el día del pago), a las 9:00: `due_date_action`. Otra vez a las 18:00, **solo si no se ha recibido comprobante** de ese pago.

**Atrasados (plantillas genéricas de atraso, las de spec-18):**
- 1 día de atraso: `pago_atrasado`.
- 2 días de atraso: `regulariza_tu_pago`.
- 3 o más días de atraso (moroso): `pago_atrasado_cobranza`.

**Para todos:**
- **Sábado, domingo y días festivos no se manda nada:** no se cobra.
- Cuentan en el tope de 3 plantillas por cliente por hora (spec-48).
- **Botón en la Cartera, por cliente,** para dejar de mandarle los recordatorios de atraso.
- **Reporte diario** de lo que no se pudo mandar y por qué. Si es por falta de datos, dice cuál o cuáles faltan.
- **Siempre:**
  - desde el número correcto;
  - guardado en el chat;
  - nunca dos veces el mismo recordatorio del mismo pago;
  - nada a créditos liquidados o ya pagados.

## Aclaraciones pendientes de WD
1. ¿Qué es "clientes que tienen guita"? ¿Los que tienen un convenio, los que ya avisaron que van a pagar, u otra cosa? ¿El botón pausa solo los de atraso, o todos?
2. **Moroso (3 o más días):** ¿cada cuánto se le manda? ¿Todos los días hábiles, o con otra frecuencia? ¿Hay un tope, por ejemplo dejar de mandar a los N días?
3. **Días de atraso:** ¿se cuentan en días hábiles (sin fines de semana ni festivos) o naturales?
4. **Si el día −2 o −1 cae en sábado, domingo o festivo:** ¿se recorre al día hábil anterior o se salta?
5. **Festivos:** ¿cuáles? Propuesta: los oficiales de la Ley Federal del Trabajo (art. 74) más los que WD agregue, en una lista que se pueda editar.
6. **Reporte diario:** ¿dónde? ¿En una sección del panel, o un WhatsApp a WD? ¿A qué hora?
7. **18:00 del día 0:** "no hemos recibido comprobante" quiere decir cualquier comprobante de ese crédito recibido ese día, esté validado o en revisión. ¿Correcto?

## Respuestas de WD a las aclaraciones (2026-12-11)
- WD: "1.- clientes con guita son clientes que pagaron una parte, llegamos a un acuerdo, nos siguen debiendo pero logramos recuperar una parte por negociacion. 2.- se les manda todos los dias habiles. 3.- dias habiles, 4.- dia habil anterior. 5.- festivos oficiales de la ley, lista editable. 6.- seccion del panel cartera. 7.- mensaje de las 6:00pmn es nuevamente mandar la plantilla si es el dia del pago, de streak, para recordar presionar que no se le pase el dia"
- WD confirmó que las 3 plantillas de antes del pago son las del piloto de la racha.

### Cómo queda
- **Botón "Con acuerdo" en la Cartera:** para los clientes que pagaron una parte y llegaron a un acuerdo de negociación. Al activarlo **dejan de salirles los recordatorios de atraso**.
- **Moroso (3 o más días hábiles):** `pago_atrasado_cobranza` **todos los días hábiles**.
- **Días de atraso:** se cuentan en días hábiles.
- **Si el aviso de −2 o de −1 cae en fin de semana o festivo:** se manda el día hábil anterior.
- **Festivos:** los oficiales de la Ley Federal del Trabajo (art. 74), en una lista que WD puede editar.
- **Reporte diario:** en una sección de la Cartera en el panel.
- **18:00 del día 0:** se manda otra vez `due_date_action` para que el cliente no deje pasar el día. Solo si no ha llegado comprobante de ese pago.

### Pendiente de WD
8. El beneficio de `faltan_dos_dias_pago_racha` cuando se manda solo: siempre el mismo, o cuál.
9. Si −2 y −1 caen el mismo día hábil (por ejemplo, el pago es en lunes: los dos se recorren al viernes). Propuesta: mandar solo el de −1.
10. "Con acuerdo": ¿se quita a mano con el mismo botón, o se quita solo cuando el cliente se pone al corriente?
11. 18:00: ¿cuenta cualquier comprobante que el cliente haya mandado ese día, aunque todavía esté en revisión?

## Respuestas de WD a 8–11 (2026-12-11)
- WD: "1.- que venga un selector, diferentes plazos viene por default, monto mas alto elegible cambiable manual. 2.- 2 dias antes habiles seria jueves, 1 dia habil antes es jueves. me explico? 3.- se quita a mano. 4.- si el cliente ya mando un comprobante, pero sigue en revision, ya no se le manda el aviso de las 6 pm"

### Cómo queda
- **8. Beneficio:** selector por cliente en la Cartera. El valor por defecto es "diferentes plazos en tu próximo crédito"; se puede cambiar a mano a "un monto más alto para tu próximo crédito".
- **9. −2 y −1 se cuentan en días hábiles:** con pago en lunes, −2 cae en jueves y −1 en viernes. Así nunca coinciden. (WD escribió "jueves" las dos veces; por la lógica de días hábiles, −1 es el viernes. Se confirma con WD en el reporte.)
- **10. "Con acuerdo":** se quita a mano con el mismo botón.
- **11. 18:00:** cualquier comprobante de ese pago recibido ese día, aunque esté en revisión, cancela el aviso de las 18:00.

### Antes de despachar
- Calcular días hábiles y festivos es una pieza genérica: los festivos móviles de la ley son el primer lunes de febrero, el tercer lunes de marzo y el tercer lunes de noviembre. Se consulta al especialista en librerías (§13) antes del spec completo.
- **Confirmado por WD (2026-12-11), "si, como lo describiste":** con pago en lunes, la de −2 sale el jueves, la de −1 el viernes y la del día 0 el lunes a las 9:00, y otra vez a las 18:00 si no llegó comprobante.

## Especialista en librerías (2026-12-11): no se instala nada
- Se reusa `utils/fecha.ts` con `date-fns@4.4.0`, `@date-fns/tz@1.5.0` y `date-holidays@3.40.0`, que ya están instaladas (spec-12, spec-18, spec-33, spec-53). Tienen 0 vulnerabilidades y los festivos móviles y el del 1 de octubre ya se verificaron.
- Código propio:
  - un envoltorio "N días hábiles antes del pago, sin contarlo";
  - pasar los festivos editables (que viven en Mongo) como entrada a las funciones de día hábil;
  - el modelo, el servicio y la ruta de la lista editable.
- **Decisión pendiente de WD (12):** hoy el calendario de la racha y de los vencimientos ya trata como inhábiles, además de los festivos de la ley, Jueves Santo, Viernes Santo, 2 de noviembre y 12 de diciembre (decisión de WD en spec-12). Recomendación: un solo calendario para todo. La lista editable se aplica también a la racha y a los vencimientos, para que nunca se contradigan.
- **12, decisión de WD (2026-12-11):** "si, me gusta un solo calendario para todo, por que hariamos varios ?" → un solo calendario: festivos de ley + los 4 bancarios + la lista editable. Aplica a recordatorios, racha y vencimientos.

---
# SPEC COMPLETO (borrador para aprobación de WD, 2026-12-11)

## Qué entra
1. **Calendario único** (decisión 12): festivos de ley + los 4 bancarios + lista editable desde la Cartera. Aplica a recordatorios, racha y vencimientos.
2. **Barrido automático** de recordatorios de pago: cada 5 min, sin traslape, como el de spec-53.
3. **Bitácora de recordatorios:** una colección que impide los dobles envíos y alimenta el reporte diario.
4. **En la Cartera:**
   - botón "Con acuerdo" por crédito;
   - selector del beneficio;
   - sección "Recordatorios no enviados";
   - sección "Días inhábiles".

## 1. Qué toca y cuándo (solo en día hábil)
Para cada crédito **no liquidado** con el pago pendiente, `d = dueDay`, en el día hábil de hoy:

| Turno | Condición | Plantilla |
|---|---|---|
| ANTES_2 (9:00) | hoy = 2.º día hábil antes de `d` (sin contar `d`) | `faltan_dos_dias_pago_racha` con el beneficio del crédito |
| ANTES_1 (9:00) | hoy = 1.er día hábil antes de `d` | `streak_alert` |
| DIA_MANANA (9:00) | hoy = `d` | `due_date_action` |
| DIA_TARDE (18:00) | hoy = `d` y no llegó comprobante (ver abajo) | `due_date_action` |
| ATRASO_1 (9:00) | 1 día hábil de atraso | `pago_atrasado` |
| ATRASO_2 (9:00) | 2 días hábiles de atraso | `regulariza_tu_pago` |
| MOROSO (9:00) | 3 o más días hábiles de atraso, **todos los días hábiles** | `pago_atrasado_cobranza` |

- **Ventanas de envío:** la mañana va de 9:00 a 12:00; la tarde, de 18:00 a 20:00. Si el server se reinicia, el barrido lo recupera dentro de la ventana. Fuera de la ventana ya no sale y queda en el reporte como "no salió a tiempo".
- **Comprobante (DIA_TARDE):** cualquier comprobante de ese crédito recibido ese día cancela el aviso de la tarde, esté en revisión o validado. Uno **rechazado no cuenta**: el cliente sigue debiendo y el aviso sí sale.
- **Ya pagó:** si el pago ya está cubierto, no sale ninguno.
- **Atrasos (3) "Con acuerdo":** no salen. Tampoco van al reporte, porque es una decisión de WD.
- **No sale nunca:**
  - a créditos inactivos o liquidados;
  - a un número bloqueado (ContactBlock 52/521);
  - a un crédito sin teléfono (este sí va al reporte).
- **Tope de 3 plantillas por hora (spec-48):** cuenta. Si se llega al tope, el barrido vuelve a intentar dentro de la ventana; si la ventana se acaba, va al reporte.
- **El botón manual "Recordatorio" y el automático se hablan:** si ese mismo turno ya salió a mano ese día, el automático no lo repite.
- **Días de atraso en el botón manual:** hoy el botón cuenta días **naturales** para elegir la plantilla. Con un solo calendario, **pasa a días hábiles** igual que el automático, para que los dos elijan lo mismo. *(Cambio visible: está en la lista de aprobación.)*

## 2. Bitácora (`PaymentReminderLog`)
- Clave única `{numeroCredito, dueDay, turno, dia}`. El reclamo es un insert atómico: si choca con la clave única, ya está tomado (§12). Nunca sale dos veces.
- Estado: `ENVIADO` o `NO_ENVIADO`, con motivo:
  - `SIN_TELEFONO`;
  - `FALTAN_DATOS`, con la lista de campos que faltan;
  - `TOPE_PLANTILLAS`;
  - `META_RECHAZO`, con código y título de Meta;
  - `FUERA_DE_VENTANA`.
- Sin datos personales: sin nombre ni teléfono, solo número de crédito, turno, motivo y la hora.
- Se borra sola a los 90 días (TTL).

## 3. Calendario único
- `utils/fecha.ts` sigue siendo la única fuente. Los días que WD agrega o quita viven en Mongo (`NonWorkingDayOverride {day, kind: AGREGAR|QUITAR, by, at}`).
- Esos días se cargan en un caché en memoria al arrancar, al editar y en cada barrido. Lo ven `isBusinessDayInMexico` y todas las funciones que se apoyan en ella (racha, vencimientos y recordatorios).
- **Inventario del Implementador:** que proponga cómo pasar esa lista sin romper la pureza de las funciones que ya tienen tests (caché en un módulo con estado, o por `*Input`). Lo decido con su inventario.

## 4. Panel (Cartera)
- **"Con acuerdo"**: un interruptor por crédito; se quita a mano. Guarda quién y cuándo. Escritura con whitelist (§23).
- **Selector "Beneficio"** por crédito: "diferentes plazos en tu próximo crédito", que es el valor por defecto, o "un monto más alto para tu próximo crédito".
- **"Recordatorios no enviados"**: los de hoy por defecto, con filtro por día. Cada uno muestra crédito, turno, motivo y los datos que faltan.
- **"Días inhábiles"**:
  - los del año, con una marca para los de ley o bancarios;
  - agregar un día;
  - quitar uno de la lista oficial (por ejemplo, si se decide trabajar ese día).
- Rutas privadas con `requireAuth` y cuidando el doble clic (spec-48).
- Las preferencias del crédito sobreviven a la recarga del CSV.

## Textos del panel para aprobar
- Botón: **"Con acuerdo"**. Ayuda: "Pagó una parte y llegamos a un acuerdo. Mientras esté activo no se le mandan recordatorios de atraso."
- Selector: **"Beneficio del recordatorio de 2 días"**.
- Sección: **"Recordatorios no enviados"**. Motivos:
  - "Sin teléfono";
  - "Faltan datos: {campos}";
  - "Llegó al tope de 3 plantillas por hora";
  - "WhatsApp lo rechazó: {motivo}";
  - "No salió a tiempo".
- Sección: **"Días inhábiles"**. Botones: "Agregar día" y "Quitar".

## Deploy
- Primero el servidor y el panel juntos.
- No hay backfill: los recordatorios empiezan al día hábil siguiente del deploy. Los atrasados de hoy reciben el suyo según sus días de atraso a partir de ese día.
- Revisar que haya un método de pago en Billing Hub.

## Inventario previo, antes de editar
1. Cómo se sabe "pago cubierto" y en qué momento `dueDay` pasa al siguiente pago.
2. Qué datos necesita cada plantilla (racha, nivel, límite, nombre…), cuáles pueden faltar y desde qué número sale cada una.
3. Cómo se liga un comprobante a un crédito y a un día.
4. Qué hace la recarga del CSV con los campos nuevos.
5. La propuesta para pasar los días editables al calendario (sección 3).
6. Qué funciones de legado se tocan y su deuda.

## APROBADO por WD (2026-12-11): "apruebo"
- Se aprueba el spec completo, las decisiones 1 a 6 y los textos del panel, tal como se le presentaron.

## Bordes (Arquitecto, 2026-12-11, preguntas de Tests)
1. **Ventanas:** de 9:00 a 12:00 y de 18:00 a 20:00. Las 9:00 y las 18:00 justas sí salen; las 12:00 y las 20:00 justas ya no.
   - El primer barrido después de que cierra la ventana marca `FUERA_DE_VENTANA` los turnos de hoy que no salieron.
   - Si el server estuvo caído todo el día, no se rellenan días pasados.
2. **Calendario:** el esperado sale de la ley + los 4 bancarios, escrito literal en el test.
   - El 1 de octubre del cambio de sexenio (2030) entra.
   - La jornada electoral federal (art. 74 VIII) entra por ley, pero siempre cae en domingo, así que no cambia ningún día hábil.
   - La lista de 2027 que propuso Tests es correcta.
3. **`dueDay` inhábil:** se usa tal cual (el CSV ya lo recorre con `scheduledDay` → `dueDay`). Si un día que se agregó después lo vuelve inhábil:
   - ese día no sale nada (ni DIA_MANANA ni DIA_TARDE);
   - −1 y −2 se cuentan desde él;
   - el atraso empieza el siguiente día hábil.
   - Los `dueDay` ya guardados **no se recalculan** al editar la lista.
4. **Atraso:** con pago el viernes, el lunes es ATRASO_1, el martes ATRASO_2 y desde el miércoles MOROSO. El mismo día del pago, después de las 20:00, sigue siendo día 0.
5. **18:00:** "recibido ese día" va de las 00:00 de México al momento del envío. Se revisa **justo antes de mandar**. Si el comprobante llegó entre el reclamo y el envío, no sale, y la fila queda `OMITIDO` (no aparece en el reporte).
6. **Bitácora:** una fila por turno; el estado se actualiza. Con el tope de 3 por hora, la fila queda `PENDIENTE` y se reintenta. Al cerrarse la ventana pasa a `NO_ENVIADO/TOPE_PLANTILLAS`. El reporte solo muestra el estado final.
7. **Botón manual ↔ automático:** el envío manual cuenta como el turno que usa esa misma plantilla hoy.
   - Manual de atraso con 1 día → ATRASO_1.
   - Manual el día del pago antes de las 18:00 → DIA_MANANA (DIA_TARDE sigue en pie).
   - Manual el día del pago desde las 18:00 → DIA_TARDE.
8. **El botón manual pasa a días hábiles:** con pago el viernes, el lunes = 1 de atraso, el martes = 2 y el miércoles = 3 o más. Antes del pago (pago el viernes): miércoles = −2, jueves = −1, viernes = día 0. *(Corregido por Tests: decía "jueves = −2", un error mío.)* Con más de 2 días hábiles antes: "aún no toca".
9. **"Faltan datos":** los nombres literales salen del inventario. En el panel se muestran como etiquetas en español (por ejemplo "CLABE", "referencia", "racha"), nunca el nombre técnico del campo.
10. **Pago cubierto:** sale del inventario.

## Preguntas del Revisor (2026-12-11)
- **P1, aprobado:** el cambio del botón manual a días hábiles es la "decisión 3" de las 6 que se le presentaron a WD: "El botón manual 'Recordatorio' de la Cartera: hoy elige la plantilla de atraso contando días naturales. Lo cambio a días hábiles, igual que el automático". WD respondió "apruebo".
- **P2:** ver "Bordes", punto 3. El inventario confirma cómo la racha y el vencimiento usan `dueDay` hoy, para que haya una sola verdad. Si no coincide, se decide con el inventario.
- **P3:** **solo se pueden agregar o quitar días de hoy en adelante.** Los días pasados no se tocan, para no recalcular hacia atrás la racha ni los atrasos.
  - Texto del error, pendiente de aprobación de WD: "Solo puedes cambiar días de hoy en adelante."
- **P4:** se reintenta con un reclamo atómico sobre la misma fila: `PENDIENTE` → `ENVIANDO`, con la hora del reclamo → `ENVIADO`.
  - Una fila `ENVIANDO` con más de 10 min se puede volver a reclamar.
  - `META_RECHAZO` es final (como el 131047 en spec-53).
  - Un error que no es de Meta sube (§9) y la fila queda reclamable.
- **P4 corregido (Revisor, 2026-12-11), reemplaza el P4 de arriba:** se manda **a lo más una vez**.
  - Se puede volver a reclamar solo cuando es seguro que no llegó a Meta: `TOPE_PLANTILLAS` (se cuenta antes de llamar a Meta) o un fallo antes de la llamada (al leer los datos, `FALTAN_DATOS`). Se reintenta dentro de la ventana; al cerrarse, queda final.
  - Ya iniciada la llamada a Meta, la fila **nunca** vuelve a ser reclamable:
    - si Meta rechaza → `NO_ENVIADO/META_RECHAZO`;
    - timeout, error de red o un fallo de la BD después de que Meta aceptó → `NO_ENVIADO/ENVIO_INCIERTO`.
  - Una fila `ENVIANDO` de más de 10 min se pasa a `ENVIO_INCIERTO` y va al reporte. **Nunca se reenvía sola.**
  - Motivo nuevo para el reporte, pendiente de aprobación de WD: "No sabemos si salió: revisa el chat".

## Decisiones sobre el inventario del Implementador (2026-12-11)
- **3 entregas, cada una con su revisión y su PASA:**
  - E1: calendario + "Días inhábiles";
  - E2: botón manual en días hábiles + "Con acuerdo" y el selector del beneficio;
  - E3: barrido + bitácora + "Recordatorios no enviados".
- **Calendario, opción A:** `utils/calendarOverrides.ts` con estado de módulo de solo lectura y `setCalendarOverrides`.
  - `isMexicoHoliday` lo consulta. Las firmas de las funciones no cambian. El estado vacío se comporta igual que hoy.
  - Se carga desde Mongo al arrancar, después de cada edición y al inicio de cada barrido. Supone una sola instancia (B13).
- **Preferencias:** `reminderPrefs` en CreditPayment, fuera de `CreditPaymentState`, para que ni el CSV ni `revision` las toquen. Se escriben con whitelist y `$set` solo de ese subcampo.
- **Núcleo compartido:** se extrae `sendDueReminder` (§6). El plan de envío va en un mapper propio, `paymentReminderPlan.mapper.ts`, que cuenta en días hábiles en ambas direcciones. El envío manual también se anota en la bitácora.
- **La pestaña de la Cartera** (`tabOf`, días naturales) se queda como está, porque es solo una etiqueta.
- **Q1:** el automático sale desde el número por defecto, igual que el botón manual de hoy. Una plantilla no necesita la ventana de 24 h.
- **Q2:** el automático **no** marca `lastTeamMessageAt`, porque no lo manda una persona.
- **Q3:** el aviso de las 18:00 se cancela con un comprobante en `pendiente`, `validado` o `regresado_por_cliente`. No se cancela con uno en `rechazado` ni en `descartado`.
- **Q4:** se reusa `PILOTO_REMINDER_BENEFITS` (portfolio.constants), sin duplicar. Por defecto va `[0]`, "diferentes plazos en tu próximo crédito".
- **Q5:** "Con acuerdo" apaga solo ATRASO_1, ATRASO_2 y MOROSO.
- **Textos aprobados por WD (2026-12-11), "si, apruebo ambos textos":** "No sabemos si salió: revisa el chat" (motivo ENVIO_INCIERTO) y "Solo puedes cambiar días de hoy en adelante." (P3).
- **Anexo del Implementador, aceptado:** el núcleo se parte en `prepareDueReminder` (valida, decide el plan y arma los datos) y `sendPreparedReminder` (envío a Meta + chat). El automático reclama la fila entre los dos. Todo lo que puede fallar antes de Meta se hace antes del reclamo.

## E1: IMPL LISTO (2026-12-11)
- **Decisiones menores del Implementador, aceptadas:**
  - los años van de 2020 a 2100 (en limits);
  - agregar un sábado o un domingo no guarda nada, porque ya es inhábil;
  - repetir el mismo cambio no hace nada.
- El caché se recarga al arrancar y después de cada cambio. **En E3**, el barrido también lo recarga al empezar cada pasada.
- **Quitar un día que no es oficial ni agregado:** responde 200 y no guarda nada, igual que agregar un fin de semana (decisión del Arquitecto, 2026-12-11). Así no se necesita un texto nuevo. El panel solo muestra "Quitar" en los días de la lista, así que este caso solo llega con una llamada directa o con una vista vieja.
- **Textos de "Días inhábiles" aprobados por WD (2026-12-11), "visto bueno":** "Festivo de ley", "Festivo bancario", "Agregado", "No hay días inhábiles este año.", "Cargando…", "Día", "Error al cargar los días inhábiles", "No se pudo guardar; intenta de nuevo"; aria-labels "Año anterior" y "Año siguiente".
- **Aceptado:** si al arrancar no se puede leer el calendario, el server no arranca (falla cerrado).

## E1: PASA FINAL (Revisor, 2026-12-11)
- 4860/4860 en 3 corridas. No se instaló nada. Deploy: server y panel juntos, sin migración.

## E2: OK DE EDICIÓN (2026-12-11)
- Botón manual en días hábiles, con el plan en `paymentReminderPlan.mapper.ts`.
- `prepareDueReminder` y `sendPreparedReminder`: el botón manual los llama seguidos.
- `reminderPrefs`: "Con acuerdo" con quién y cuándo, y el beneficio, por defecto `PILOTO_REMINDER_BENEFITS[0]`.
- Rutas con whitelist.
- Panel: el interruptor y el selector, con los textos aprobados.
- El envío manual **todavía no** escribe en la bitácora: eso entra en E3, junto con el modelo.
- Mientras E3 no exista, el botón manual usa el beneficio guardado en el crédito.
- **E2, beneficio en el botón manual (Arquitecto, 2026-12-11): opción (a).**
  - El body del recordatorio manual **ya no lleva** beneficio. Se usa el guardado en `reminderPrefs` o, si no hay, `PILOTO_REMINDER_BENEFITS[0]`.
  - Desaparece `FALTA_BENEFICIO_RECORDATORIO`. Un `benefit` en el body se rechaza con la whitelist estricta (400 `DATOS_INVALIDOS`).
  - En el panel desaparece la elección del beneficio al mandar: queda solo el selector del crédito (WD: "que venga un selector, diferentes plazos viene por default").
  - El server y el panel se suben juntos.
- **E2, punto 5 del Revisor:** "Con acuerdo" **no** bloquea el botón manual. Mandar a mano es una decisión de una persona del panel. Solo apaga los atrasos automáticos (E3).
- **WD confirma (2026-12-11):** "me parece bien, solo recuerda que el de plazos es el que viene por default, el de montos solo si se selecciona". El valor por defecto es "diferentes plazos" `[0]`; "monto más alto" solo si alguien lo elige en el selector.

## E2: código listo, textos y decisiones (2026-12-11)
- **Decisiones menores del Implementador, aceptadas:**
  - (a) en el botón manual, un día inhábil antes del pago cuenta como −1 y uno después cuenta como 1 de atraso, nunca como día 0;
  - (b) el tope de 3 por hora se revisa después de validar; así un error de validación ya no gasta un lugar del tope;
  - (c) "Con acuerdo" no bloquea el botón manual;
  - (d) activar "Con acuerdo" dos veces conserva el primer quién y cuándo, y apagarlo deja `null`.
- **Observación del Arquitecto:** el botón de cada fila se llama "Con acuerdo" pero abre también el selector del beneficio. Se le propone a WD un nombre neutral. Textos pendientes de WD:
  - botón de la fila: **"Recordatorios"**; título de la ventana: **"Recordatorios · {nombre}"**;
  - dentro de la ventana, sin cambio: el interruptor "Con acuerdo" con su ayuda y el selector "Beneficio del recordatorio de 2 días";
  - el botón se ve resaltado cuando "Con acuerdo" está activo;
  - en el diálogo de "Recordatorio": "Beneficio del recordatorio de 2 días: {beneficio guardado}" y "…su racha y el beneficio guardado".
- **CORRECCIÓN DE WD (2026-12-11) a la decisión (a):** "no, con pago el viernes, el sabado no cuenta com atraso, que no estas entendiendo? NADA APLICA si no es dia habil oficial".
  - **(a) se revoca.** En un día inhábil (sábado, domingo, festivo o día agregado) **no aplica ningún recordatorio**: ni el automático ni el botón manual.
  - El atraso solo cuenta en días hábiles: con pago el viernes, el lunes es el primer día de atraso.
  - El botón manual en un día inhábil no manda nada. Se responde 409 con un texto pendiente de WD: "Hoy no es día hábil: no se mandan recordatorios."
- **Textos de E2 aprobados por WD (2026-12-11), "si, me parece bien":**
  - "Hoy no es día hábil: no se mandan recordatorios." (DIA_INHABIL, 409);
  - el botón de la fila "Recordatorios", resaltado si "Con acuerdo" está activo;
  - el título "Recordatorios · {nombre}";
  - "Beneficio del recordatorio de 2 días: {beneficio guardado}";
  - "…su racha y el beneficio guardado".
- **E2, renglón de la Cartera en día inhábil (Arquitecto, 2026-12-11; aplica la regla de WD "NADA APLICA si no es dia habil oficial"):** opción (a).
  - En día inhábil el plan es `DIA_INHABIL`: el renglón no anuncia ninguna plantilla (ni "atraso" ni −1).
  - El botón "Recordatorio" se ve deshabilitado y muestra el texto ya aprobado "Hoy no es día hábil: no se mandan recordatorios.". No hace falta un texto nuevo.
  - Se elimina el ±1 forzado de `reminderBusinessDayOffset` en día inhábil.

## E2: PASA FINAL (Revisor, 2026-12-11)
- 4916/4916 en 3 corridas. No se instaló nada. Deploy: el servidor y el panel juntos.
- **Pendiente de WD:** la pestaña "atrasado" y los "días de atraso" del renglón de la Cartera siguen en días naturales. Se le pregunta si también pasan a días hábiles, para que coincidan con su regla "NADA APLICA si no es dia habil oficial".

## E3: OK DE EDICIÓN (2026-12-11)
- Barrido + bitácora + "Recordatorios no enviados", según "SPEC COMPLETO", "Bordes", "Preguntas del Revisor", "P4 corregido", "Decisiones sobre el inventario" y lo de E1/E2.
- El plan se toma de `reminderPlanForDay` (día inhábil = nada).

## E3: código listo (2026-12-11)
- **Decisiones del Implementador (a–i) aceptadas por el Arquitecto:**
  - los campos de la bitácora en inglés (`turn`, `day`, §11);
  - SIN_TELEFONO se puede reclamar dentro de la ventana;
  - el barrido salta los pagos cubiertos;
  - un número bloqueado queda fuera del reporte;
  - 18:00: la búsqueda va por crédito o por teléfono;
  - el orden después del reclamo;
  - el manual se anota en la bitácora; si esa escritura falla, sale 500 (§9);
  - no hay pasada al arrancar; los candidatos son los créditos con `dueDay` ≤ hoy + 14;
  - el núcleo es compartido y solo un envío de una persona (TEAM) marca `lastTeamMessageAt`.
- **Textos nuevos, pendientes de WD:**
  - turnos: "2 días antes", "1 día antes", "Día del pago, 9:00", "Día del pago, 18:00", "1 día de atraso", "2 días de atraso", "Moroso";
  - campos: "nombre", "fecha", "monto", "CLABE", "referencia", "racha";
  - "No hay recordatorios no enviados este día."; "Error al cargar los recordatorios no enviados";
  - el renglón: "{número de crédito} · {turno}", con el motivo abajo.
- **Textos de E3 aprobados por WD (2026-12-11): "me parece perfecto".** Incluye los turnos, los campos, el mensaje de lista vacía, el error de carga y el formato del renglón.
- **Pestaña "Atrasados" (misma respuesta de WD, que cubre todo el mensaje):** la pestaña y los "días de atraso" del renglón pasan a días hábiles.
  - En un día inhábil después del pago, el crédito sigue en "Hoy" o "Al corriente". El lunes después de un pago del viernes aparece en "Atrasados" con 1 día.
  - Va como **E4**, chica, después del PASA de E3.

## E3 R1 (NO PASA, 2026-12-11): decisiones
- **F1:** el envío manual **reclama la fila (ENVIANDO) antes de llamar a Meta**, con el mismo reclamo atómico que el automático. Se revoca la decisión (g).
  - Si la fila del turno ya está ENVIANDO o ENVIADO, el manual no manda: responde 409 `RECORDATORIO_YA_ENVIADO`.
    - Texto pendiente de WD: "Este recordatorio ya se mandó hoy."
  - Ya iniciada la llamada a Meta, rigen las mismas reglas del P4 corregido: META_RECHAZO o ENVIO_INCIERTO, sin reintento.
    - En el manual, el usuario ve el error de siempre. Un fallo de la BD después de que Meta aceptó deja la fila en ENVIANDO, que pasa a ENVIO_INCIERTO a los 10 min; nunca se reenvía.
- **F2: opción (a), respetar lo que aprobó WD** (decisión 5: "empiezan el siguiente día hábil después de subirlo").
  - En el primer arranque se guarda un día de inicio (`activeFrom` = siguiente día hábil) en un documento propio, sin sobrescribir uno que ya exista. El barrido no hace nada antes de ese día: no manda y no reporta.
  - Repetir el cierre de ventana tras un reinicio es inofensivo gracias a la clave única. Se acepta.
- **M1:** el bloqueo se revisa **antes** que los datos faltantes. Un número bloqueado nunca aparece en el reporte, aunque le falten datos.
- **Reenvío manual, decisión de WD (2026-12-11):** "Si se puede, por lo menos el del dia del pago, por que si el cliente tuvo un problema o algo, volverle a mandar la plantillad e pago para que entre en el flujo de mandar comprobante o pedir datos de pago".
  - **Día del pago (`due_date_action`, turnos DIA_MANANA y DIA_TARDE):** el manual **sí puede reenviar** aunque el turno ya esté ENVIADO.
    - Ese reenvío no reclama fila, porque ya existe. Queda en el historial del chat, como cualquier envío.
    - Solo se bloquea si el turno está ENVIANDO en ese momento → 409 `RECORDATORIO_SALIENDO`, "Este recordatorio se está mandando en este momento."
  - **Los demás turnos** (−2, −1 y los de atraso): con ENVIANDO o ENVIADO → 409 `RECORDATORIO_YA_ENVIADO`, "Este recordatorio ya se mandó hoy."
  - Los dos textos se le presentaron a WD con sus opciones. WD eligió la combinación, así que se toman como aprobados.
  - El 409 no gasta el tope: primero se lee la fila, después el tope, después el reclamo.
- **Detalles del Revisor en R1, aceptados por el Arquitecto:** si el reclamo manual pierde la carrera contra el barrido (unos milisegundos), el 409 ya gastó un lugar del tope (aceptado en la decisión de orden). En esa misma carrera, el día del pago puede responder "se está mandando" en vez de reenviar; volver a tocar el botón lo resuelve.

## E3: PASA FINAL (Revisor, 2026-12-11)
- 5041/5041 en 3 corridas, más una después de R2. No se instaló nada. Deploy: el servidor y el panel juntos, sin migración.
- **Ojo para WD en el deploy:** `activeFrom` se guarda la **primera vez que el server arranca contra la base de producción**. Si alguien lo arranca antes, por ejemplo en local apuntando a producción, desde ahí cuenta.

## E4: pestaña "Atrasados" y días de atraso en días hábiles (decisión de WD), primero el inventario
- Un pago atrasado solo pasa a "Atrasados" cuando tiene al menos 1 día hábil de atraso. Los "días de atraso" del renglón se cuentan en días hábiles.
- Si el pago ya venció pero todavía no tiene un día hábil de atraso (el sábado o el domingo después de un pago del viernes, o un festivo), se queda en la pestaña **"Hoy"** (como pendiente del último día hábil). Así no desaparece de la vista.
- **Bordes de E4 (Arquitecto, 2026-12-11):**
  1. Pago en sábado: sábado y domingo en "Hoy"; el lunes en "Atrasados" con 1 día.
  2. Pago el viernes 13/03/2026 con el lunes 16 festivo: sábado, domingo y lunes en "Hoy"; el martes 17 con 1 día.
  3. Un día agregado por WD cuenta igual que un festivo.
  4. `needsAmountUpdate` también pasa a días hábiles (un solo calendario).
  5. "Al corriente" no cambia.
  6. Los tests fijan qué renglones quedan en cada pestaña. Si el corte del filtro es una función pura (pipeline, §15), también se fija literal.
  7. Los días que muestra el renglón se fijan en `lateDays` del servidor; el panel no tiene tests.
- **E4, alcance (Arquitecto, 2026-12-11):** la regla única es "atrasado ⇔ `dueDay` < L", donde L es el último día hábil ≤ hoy, calculado en JS y pasado al pipeline.
  - **Entran en E4:** `hasLatePayment` (morosos de spec-35) y `latePending`, junto con la pestaña. WD pidió un solo calendario y que nada aplique en día inhábil.
  - **El tope de los días de atraso del renglón y los textos del encabezado** se deciden con el inventario. Cualquier texto que cambie va a WD.
- **Inventario de E4, decisiones del Arquitecto (2026-12-11):**
  - `L = nthBusinessDayBackInMexico({day: hoy, count: 1})`, que ya existe; no hace falta un util nuevo. Va como campo de `PortfolioRowLookupInput`, calculado una vez por lectura.
  - Pipeline: late = `dueDay < L`; today = `L ≤ dueDay ≤ hoy`; si no, current.
  - **`tabOf` deja de copiar la regla (§6):** el mapper lee `row.tab`, que ya calculó el aggregate. Antes se verifica que todos los que llaman a `toPortfolioRowDto` vienen de ese aggregate.
  - `lateDays = countBusinessDaysAfter({from: dueDay, to: hoy, limit: daysPast})`. Sin tope nuevo: solo se recorre la página.
  - `needsAmountUpdate` sigue a la pestaña nueva sin código extra.
- **Pendiente de WD:**
  - (i) el bloqueo de moroso desde el primer día hábil de atraso;
  - (ii) en la columna "Atraso", "N días" o "N días hábiles";
  - (iii) el renglón de un pago ya vencido que sigue en "Vence hoy" (fin de semana o festivo). Propuesta: "Venció el {día corto}", por ejemplo "Venció el vie 11 dic"; la pestaña conserva su nombre.
- **Respuestas de WD (2026-12-12, vía su celular):**
  - (i) WD: "ya te había dicho mi respuesta" (línea 6: "fines de semana y festivos no cobramos", y "NADA APLICA si no es dia habil oficial"). **Decisión:** el bloqueo automático de moroso (spec-35, `blockedAsLateClient` → `hasLatePayment`) sigue a la pestaña "Atrasados". Arranca el **primer día hábil de atraso**, nunca en sábado, domingo ni festivo. Ejemplo: pago el viernes 11; el sábado 12 y el domingo 13 no se bloquea; desde el lunes 14 sí. Los "3 o más días" de WD (línea 6) son la plantilla de cobranza (turno MOROSO, ya en E3), no este bloqueo.
  - (ii) WD: "3 hábiles". **Texto de la columna "Atraso":** "{N} días hábiles"; con 1, "1 día hábil".
  - (iii) WD: "vencido el viernes". **Texto del renglón** de un pago vencido que sigue en "Hoy" (fin de semana o festivo): "Vencido el {día corto}", por ejemplo "Vencido el vie 11 dic". La pestaña conserva su nombre.
  - spec-54 queda en pausa: WD, "después de este paso, no decido nada de momento".
  - No se instala nada.
- **E4:** se agrega `tab: PortfolioRowTab` a `PortfolioRowLean`, porque el aggregate ya lo trae. Los tests del mapper arman `tab` a mano en cada fila; es un cambio declarado. La regla de la pestaña se prueba en el corte L (función pura) y en las etapas literales del pipeline.
- **PASA E4 (Revisor, 2026-12-12, ronda 1):** 5063/5063 en 3 corridas (base 5041, +22). Toolchain limpio en server y client; no se instaló nada.
  - Una sola regla de pestaña (tabExpression con L); tabOf eliminado. hasLatePayment, latePending y los conteos salen del mismo pipeline.
  - Textos aprobados por WD, exactos: "1 día hábil", "{N} días hábiles", "Vencido el {shortWeekDay}" (reusado de chatDates).
  - Único esperado ajustado, declarado: pago del sáb 05/12 visto el mar 08/12 → lateDays de 3 a 2.
  - Observación no bloqueante, al backlog: `lateDaysLabel` (client/src/lib/portfolio.ts:195) decide "Vencido el…" frente a "Vence hoy" con el reloj del navegador. Futuro: que el DTO del renglón traiga el dato.
- **WD aprueba E4 (2026-12-12, vía su celular):** "Me parecen bien". Él hace commit y deploy.
