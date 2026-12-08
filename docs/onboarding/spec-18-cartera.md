# spec-18: cartera del producto semanal (tarea B, fase B1) — APROBADO por WD (2026-12-08)

**Pedido de WD (2026-12-08):** "quiero que vayas planteando tambien el manejo de los pagos, si un cliente que tiene como hoy, su fecha de pago, que avise que el cliente no ha pagado, y si ya se paso (digamos ayer tuvo que pagar y no mando el comprobante), dar la opcion de si paso fisico, y si no, actualizar el monto del pago ya con las comisiones, y dar un aviso de tipo 'cobranza' o 'atrasados'… esto para yo tener un mejor control".

**Respuestas de WD (2026-12-08):**
1. "en el mismo CSV, columna: Fecha de pago, monto: Monto".
2. "la comision por atraso es algo complicado… creo es mejor actualizar el monto, que cada dia de un aviso de 'actualizar' cada dia de atraso que pase (el mismo dia no cuenta…)".
3. "si el cliente paga el 07/12/2026, al 08/12/2026 ya entra en cobranza como que se atraso".
4. "si paga el mismo dia tiene hasta las 23:59 horas".
5. "me gustaria ir apuntando a que los recordatorios se manden de forma automatizada".
6. "trato de subirlo de forma semanal. pudiera ser editable para los atrasados el monto, en vez de tener que subir otra vez el mismo csv".
7. "atrasado y cobranza es lo mismo, a un atrasado le tenemos que cobrar".

## Hoy (diagnóstico)
- `Credit` guarda el número, el nombre, la CLABE, la referencia, `activo` y el teléfono (spec-16). No guarda fecha de pago ni monto.
- Los recordatorios se mandan a mano desde el chat, escribiendo la fecha y el monto. Hay 5 plantillas: antes, hoy, atraso, atraso2 y atrasolargo.
- Los comprobantes llegan y se validan con su monto (`PaymentProof`).
- No existe un calendario de pagos ni un estado de cartera.

## Reglas
1. **Fuente:** el CSV de créditos suma las columnas "Fecha de pago" (el pago que toca) y "Monto" (cuánto toca). Al subirlo, **el CSV manda**: sobrescribe la fecha y el monto de cada crédito.
2. **Entre cargas** (WD sube el CSV cada semana):
   - cuando un pago se cumple (comprobante validado o "Pago físico"), el siguiente pago se calcula como **fecha + 7 días con el mismo monto original**, hasta que el próximo CSV lo corrija;
   - **Confirmado por WD (2026-12-08):** "si alguien paga los lunes, siempre paga los lunes. excepto si es festivo oficial". Ver "Respuestas de WD (segunda tanda)".
3. **Estados** (calculados con la hora de México, America/Mexico_City):
   - **Al corriente:** su fecha de pago es posterior a hoy.
   - **Vence hoy:** su fecha es hoy y todavía no se cumple. Cuenta hasta las 23:59.
   - **Atrasado:** su fecha ya pasó y no se cumplió. Muestra los días de atraso (fecha 07/12 → el 08/12 lleva 1 día). Atrasado y cobranza son lo mismo (WD).
   - **Liquidado / inactivo:** `activo = false` en el CSV; no aparece.
4. **A tiempo:** un comprobante que **llegó** antes de las 23:59 de su fecha cumple ese pago, aunque se valide después. "Pago físico" lleva su fecha de pago.
5. **Monto en atraso (sin calcular comisiones):**
   - Desde el día 1 de atraso, el cliente muestra el aviso **"Actualizar monto"**.
   - Alguien del equipo escribe el monto nuevo; el aviso se quita por ese día y vuelve al día siguiente si sigue atrasado.
   - El día de la fecha de pago no hay aviso.
   - Cada cambio guarda quién, cuándo, de cuánto a cuánto.
   - Al subir el CSV, su monto manda.
6. **Pago cumplido:** al validar un comprobante de ese cliente, el pago que toca queda cumplido. **Pago parcial (WD: "sigue atrasado"):** ver "Respuestas de WD (segunda tanda)".
7. **Nada de pagos a Meta** (spec-14, términos de Meta y LFPDPPP).

## Panel
- **Pantalla "Cartera"**, con pestañas:
  - **Vence hoy**;
  - **Atrasados** (más días de atraso arriba);
  - **Al corriente**.
- **Cada renglón lleva:**
  - nombre del CSV;
  - número de crédito;
  - fecha de pago;
  - monto original y monto actualizado;
  - días de atraso;
  - si mandó comprobante.
- **Acciones:**
  - "Pago físico" (fecha y monto);
  - "Actualizar monto";
  - "Mandar recordatorio": la plantilla se sugiere según el estado y los días (hoy → `recordatorio_hoy_es_tu_pago`; 1 día → `pago_atrasado`; 2 días → `regulariza_tu_pago`; más → `pago_atrasado_cobranza`);
  - abrir el chat.
- **Diseño:** mismo estilo del Embudo. Se presenta maqueta a WD antes de construir.

## Fase B2 (spec propio, después)
- Recordatorios automáticos con las reglas de cuándo mandar cada plantilla.
- Solo cuando B1 esté en uso y los estados sean confiables.

## Pendiente de WD antes de mandar a construir (resuelto el 2026-12-08)
- Aprobar este borrador.
- Las preguntas de las reglas 2 y 6.
- El formato de la fecha y del monto en el CSV (una fila de ejemplo con datos inventados).
- La maqueta.

## Respuestas de WD (2026-12-08, segunda tanda)
- **Regla 2:** "si, esta bien, si alguien paga los lunes, siempre paga los lunes. excepto si es festivo oficial".
  - El siguiente pago es fecha + 7 días.
  - Si esa fecha cae en un **día festivo oficial** (`date-holidays`, ya instalado, México), el pago pasa al **siguiente día hábil**.
  - La semana siguiente vuelve a su día normal: se calcula desde la fecha original, no desde la corrida.
  - La fecha que trae el CSV se respeta tal cual.
- **Regla 6, pago parcial:** "sigue atrasado".
  - Los comprobantes validados del mismo pago **se suman**.
  - El pago se cumple cuando lo validado alcanza el monto que toca (el actualizado, si existe).
  - Mientras tanto se muestra "Pendiente: $X".
- **Formato del CSV** (ejemplo de WD):
  - **Fecha:** día/mes/año, con año de 4 o de 2 dígitos (`02/09/2026`, `07/12/26` → 2026). Siempre **día primero** (formato mexicano). Otro formato rechaza la fila con "Fecha de pago inválida (usa dd/mm/aaaa)".
  - **Monto:** se acepta con o sin `$`, con o sin comas de miles y con espacios (`750.00`, `$750.00`, `$1,200.00`). Debe ser mayor que 0. Si no, la fila se rechaza con "Monto inválido".
  - Una fila sin fecha ni monto se carga como hoy, sin cartera; no es error.
  - Los encabezados se reconocen con `toCsvHeaderKey`, como los demás: "Fecha de pago" → `fechadepago` (lo que da `toCsvHeaderKey` real) y "Monto" → `monto`. Se acepta también `fechapago` ("FechaPago" o "Fecha_pago").

## Maqueta
https://claude.ai/artifact/1yezon1UZ6h7LamzkHytMc (versión 1, 2026-12-08). **Aprobada por WD** con el cambio de nombre del botón a "Pago físico" ("pago fisico, me parece bien, mandalo").

## Aprobación de WD (2026-12-08)
- **El nombre del botón:** "en vez de 'pago en sucursal' es 'pago recolectado' o 'pago fisico'". El Arquitecto recomendó "Pago físico", y WD contestó: "pago fisico, me parece bien, mandalo".
- **El botón se llama "Pago físico"** en todo el spec y en el panel (antes decía "Pagó en sucursal"; la maqueta versión 1 aún lo muestra así). El diálogo se titula "Pago físico · {nombre}" y su botón dice "Registrar pago".
- **Validación de comprobantes** (explicada a WD y aceptada en el mismo mensaje):
  - Sigue igual: misma pantalla, mismos botones y el mismo monto al validar.
  - Al validar, el monto se **aplica solo** al pago que toca del crédito ligado (por `numeroCredito` del comprobante o por `Credit.waId`, spec-16).
  - El diálogo de validar suma una línea de contexto: "Pago del {fecha} · toca ${monto} · pendiente ${pendiente}".
  - Si no hay crédito ligado: "Sin crédito ligado; no se aplica a la cartera". Se valida como hoy.
  - Un comprobante **rechazado** no aplica nada.
  - Si un comprobante validado se cambia después a rechazado, su monto se **resta** del pago al que se aplicó.

## Diseño técnico (requisitos para el inventario)
- **Estados calculados al leer, sin cron** en B1. Vence hoy, Atrasado, días de atraso y el aviso "Actualizar monto" (atrasado y sin cambio de monto hoy, hora de México) salen de la fecha que toca frente a hoy. No se guarda un estado que pueda quedar viejo.
- **Una sola fuente por crédito:** el pago que toca (fecha, monto original, monto actualizado y lo aplicado). El Implementador propone en el inventario si va en `Credit` o en una colección propia (p. ej. `CreditPayment`). Lo que se le pide: historial de cambios de monto (quién, cuándo, de y a), de pagos aplicados (comprobante o físico, quién, cuándo, monto) y operaciones **atómicas** (§12).
- **Fechas:** `date-fns` (ya instalado) para leer dd/mm/aaaa y dd/mm/aa, y `date-holidays` (ya instalado, el mismo que usa spec-12) para los festivos. Sin librerías nuevas.
  - Si hace falta una regex para el monto, va en `utils/` con su función y TSDoc. Antes se busca en `utils/` lo que ya exista.
  - La hora de México sale de lo que ya existe en `utils/fecha.ts`.
- **Rutas nuevas** (todas con `requireAuth`, Zod en la entrada y whitelist de campos, §23/§24):
  - leer la cartera por pestaña, paginada;
  - registrar un pago físico;
  - actualizar el monto.
  - El actor sale del token, nunca del cuerpo.
- **Panel:**
  - pantalla "Cartera" nueva, con el mismo estilo del Embudo (Tailwind, `lib/buttons.ts`, `<dialog>` de `components/ui`);
  - montos y fechas con los formateadores que ya existan en `lib/`;
  - en celular, tarjetas.
- **Plantilla sugerida en "Recordatorio":**
  - hoy → `recordatorio_hoy_es_tu_pago`;
  - 1 día → `pago_atrasado`;
  - 2 días → `regulariza_tu_pago`;
  - 3 o más → `pago_atrasado_cobranza`.
  - Se manda con `sendPaymentReminder` (ya existe), y el panel confirma antes. Los cortes de días van en `limits.constants.ts`.
- **Datos personales:** sin nombres, teléfonos ni montos en logs. La cartera no se manda a Meta.

## Orden
1. Tests fija lo actual:
   - la carga del CSV de créditos (encabezados, motivos y el reporte);
   - la validación y el rechazo de comprobantes (`updatePaymentProofStatus`) y su DTO;
   - `sendPaymentReminder`.
2. El Revisor manda "foto lista".
3. El Implementador manda su inventario:
   - el modelo;
   - las rutas;
   - la aplicación de pagos;
   - el cálculo de la siguiente fecha con festivos;
   - los archivos del panel.
4. El Arquitecto da el OK.
5. IMPL LISTO → TESTS LISTOS → veredicto. Verificación en el navegador.

## Precisiones (Arquitecto, a pregunta de Tests)
- **Encabezado:** `fechadepago` (lo que da `toCsvHeaderKey` real), y también `fechapago`. "Monto" → `monto`.
- **Borde de "a tiempo":** cuenta todo el día calendario de la fecha de pago en hora de México. Un comprobante cuya llegada (`createdAt`) cae en ese día, **hasta las 23:59:59.999**, cumple a tiempo. Las 00:00:00.000 del día siguiente ya es atraso (1 día). WD dijo "hasta las 23:59", que es el minuto completo.

## Inventario B1: decisiones del Arquitecto (2026-12-08)
Se aprueba el inventario como se propuso: `CreditPayment` (uno por crédito, con `history[]`), estados al leer con `CalendarDay`, operaciones atómicas condicionadas al `dueDay` visto (409 si cambió), las rutas `/api/portfolio*` con `requireAuth`, Zod, whitelist y el actor del token, la plantilla elegida por el servidor y los componentes reutilizados. Las 7 preguntas:
1. **CSV con la misma fecha que el pago abierto:** se conservan los aplicados. Se pisa `originalAmount`, y `currentAmount` vuelve a null, porque "el CSV manda". Si el pago ya queda cubierto con lo aplicado, se cierra en esa misma escritura. **Con otra fecha:** el pago abierto pasa a `history` con `closedBy: CSV` y se abre uno nuevo.
2. **Festivo:** se reutiliza tal cual `isBusinessDayInMexico` de spec-12 (public + bank), por §6, sin una segunda definición de "día hábil". Se le avisa a WD.
3. **Un validado se rechaza después de que su pago ya se cubrió y avanzó:** no se reabre ni se mueven fechas. Se resta del `history` y el renglón actual muestra un aviso: ~~"Se rechazó un comprobante del pago del {fecha}: faltan ${monto}"~~ **(texto rechazado por WD; el vigente es "⚠ Comprobante rechazado · faltan ${monto} del pago del {fecha}", ver "Aprobado por WD")**. El aviso se quita con "Pago físico" de ese faltante o con el siguiente CSV.
4. **Fechas de un dígito** ("7/12/26", "2/9/2026"): sí se aceptan (`d/M/yyyy` y `d/M/yy`). Siempre día primero.
5. **`parseMonto` legado:** se usa tal cual, sin tocarlo. Si se tocara, habría que corregir el archivo completo. Su modernización queda como deuda anotada en estado-actual.
6. **Si falla la cartera al validar:** 200, porque el comprobante sí quedó validado, más un `log.warn` con el id del comprobante, sin PII. Con esa falla, el renglón no tiene el pago aplicado; se corrige con "Pago físico" o con el siguiente CSV.
7. **La línea de contexto** va en el `window.prompt` actual. Pasar validar a `<dialog>` queda como deuda, en una tarea aparte.
- **Además:**
  - el texto de búsqueda `q` lleva un `.max()` con su límite en limits.constants;
  - la búsqueda usa `escapeRegex`, que ya existe;
  - "lun 30 nov" va como `shortWeekDay` nuevo, porque no hay uno igual.
- **Motivos exactos (a pregunta de Tests):**
  1. Fila con solo uno de los dos datos. Si trae monto sin fecha, el motivo es "Fecha de pago inválida (usa dd/mm/aaaa)"; si trae fecha sin monto, "Monto inválido". El motivo nombra el dato que falta. Si faltan los dos, la fila se carga sin cartera.
  2. Una fecha con forma válida que no existe en el calendario ("31/02/2026") se rechaza con "Fecha de pago inválida (usa dd/mm/aaaa)".
  3. **Ejemplo de festivo:** el lunes 16/11/2026 (tercer lunes de noviembre, festivo) pasa al martes 17/11/2026, y el pago siguiente vuelve al lunes 23/11/2026.
- **Quién validó (a pregunta del Implementador): opción (a).** El historial necesita el "quién" en todos los pagos aplicados. `controllers/paymentProof.controller.ts` (38 líneas, 2 funciones) se corrige **completo**, porque se toca el archivo:
  - las dos funciones pasan a `asyncHandler`, delgadas (§7);
  - los errores salen por `errorHandler` (§9), sin `try/catch` que responda 500;
  - los 400 y 404 actuales se conservan;
  - el cuerpo del 500 pasa a ser el mensaje seguro de `errorHandler`;
  - el actor sale de `panelActorOf({ authUser: req.authUser })`.

## Respuestas de WD (2026-12-08, por su otra sesión)
- **Festivos:** "cuentan los oficiales y también los bancarios (como el 12 de diciembre)". Queda confirmado `isBusinessDayInMexico` (public + bank).
- **El aviso de faltante (decisión 3): NO aprobado.** WD quiere que, cuando se rechace un comprobante, al **cliente** se le dé la opción de "por favor llámanos hoy" o de pedir atención personalizada, y que esa opción lo mande a la cola de Atención personalizada.
  - El Arquitecto propone el texto y el funcionamiento a WD.
  - **Nada se edita hasta su OK.** Mientras tanto, B1 sigue sin ese aviso en el renglón.
- **Respuestas de WD sobre el comprobante rechazado (2026-12-08, por su otra sesión):**
  1. Sí era "llámanos hoy".
  2. Aprueba el mensaje al cliente, pero **el botón dice "Atención personalizada"**, y el texto no debe decir "un asesor".
  3. **Sí quiere el aviso interno** en la Cartera.
  4. Preguntó en qué cambia el flujo del bot. **Todavía no se despacha nada de esto**: falta su OK al texto final y a la explicación.
- **Aprobado por WD (2026-12-08, por su otra sesión):** el aviso interno de la Cartera es **"⚠ Comprobante rechazado · faltan ${monto} del pago del {fecha}"**. La fecha va como "lun 7 dic" (`shortWeekDay`), y el monto con `formatPesos`. Va en B1: se pinta en el renglón cuando `shortfall` no es null. Reemplaza al texto de la decisión 3.
- El mensaje al cliente con el botón "Atención personalizada" va en **spec-19**, tarea chica aparte, justo después de B1 (WD).
- **IMPL LISTO B1 (Arquitecto):** "Abrir el chat" sale de B1. Hoy el panel no puede abrir un chat por teléfono desde otra pantalla, y la maqueta no trae ese botón. Queda como **deuda, en una tarea aparte**. Los textos nuevos que WD no ha visto se le presentan antes del PASA FINAL.
- **NO PASA B1 (Revisor): decisiones del Arquitecto.**
  - **Bloqueante, idempotencia por `proofId`:** aplicar un `proofId` que ya está en `applications` o en `history[].applications` no hace nada (no se suma dos veces). Si llega validado → validado con otro monto, primero se quita y luego se aplica en la **misma** escritura atómica. Lo cubre la condición del filtro (`$ne`) o la revisión en el mapper dentro de la operación condicionada por `revision`.
  - "Abrir el chat" ya está escrito como deuda, fuera de B1.
  - El motivo `CSV_PAYMENT_WRITE_FAILED` pasa a `shared/credit.constants.ts`, junto a los demás motivos del CSV (§6).
  - **Textos nuevos:** se le presentaron a WD el 2026-12-08. No hay PASA FINAL sin su OK.
- **Bug de Tests (`mutateFirstLinked`): decisión del Arquitecto.** Un comprobante queda ligado al crédito **donde se aplicó**, no al que resulte de volver a calcular el enlace.
  - **Quitar** (rechazo, o validado → validado) busca por `proofId` en `applications` / `history.applications` de cualquier `CreditPayment` (índice en esos campos).
  - **Aplicar** no hace nada si ese `proofId` ya está aplicado en **cualquier** crédito.
- **Bordes de Tests (aprobados por el Arquitecto):**
  1. **Límites:** monto máximo 1,000,000 y búsqueda de 100 caracteres, con nombre en limits.constants. El número de crédito de la ruta **no** lleva un límite propio de 20: se valida con la regla que ya existe (`normalizeCreditNumber` / `CREDIT_NUMBER_LENGTH`), §6.
  2. y 5. **Los textos de error y el motivo del CSV:** ya se le presentaron a WD; se fijan como están y se ajustan si WD los cambia.
  3. **Recordatorio a un pago al corriente:** se manda la plantilla **`antes`** (`recordatorio_de_pago1`, ya aprobada en Meta). Ya no da 400. La tabla queda: al corriente → `antes`; vence hoy → `hoy`; 1 día → `atraso`; 2 → `atraso2`; 3+ → `atrasolargo`.
  4. **"Vence hoy"** se ordena por nombre. **Aprobado.**
  6. **Fecha y monto inválidos a la vez:** el motivo es el de la fecha (un motivo por fila). **Aprobado.**
  7. **Acción guardada con el crédito ya inactivo:** responde 404 aunque se haya escrito. Es una carrera rara con un CSV que lo desactiva al mismo tiempo. **Aprobado y documentado:** lo escrito queda en el historial, y el siguiente CSV manda.
- **Textos aprobados por WD (2026-12-08):** "si, apruebo los textos, que diga el nombre mas claro". Quedan aprobados todos los textos nuevos de B1 que se le presentaron. **Cambio:** donde se muestra la plantilla, en "se enviará:" y en el diálogo de Recordatorio, va un nombre claro, nunca el nombre técnico:
  - `antes` → "recordatorio de pago";
  - `hoy` → "aviso de hoy";
  - `atraso` → "aviso de atraso";
  - `atraso2` → "regulariza tu pago";
  - `atrasolargo` → "aviso de cobranza".
  - El diálogo dice, por ejemplo: "Se le enviará por WhatsApp el aviso de atraso con la CLABE y la referencia."
  - Las etiquetas viven en una sola tabla por tipo (§6). El nombre técnico solo se usa por dentro, para mandar la plantilla.

## ✅ B1 PASA FINAL del Revisor (2026-12-08)
- **Resultados:** 3483/3483 ×3; typecheck, deps y build en 0. Panel: tsc, lint y build OK. Textos aprobados por WD.
- **Falta (WD):**
  - desplegar;
  - volver a subir el CSV con "Fecha de pago" y "Monto";
  - las pruebas manuales.
- **Deudas:**
  - "Abrir el chat" desde la Cartera;
  - pasar validar a `<dialog>`;
  - modernizar `parseMonto`;
  - recordatorios automáticos (B2).

## B2 (recordatorios automáticos): pregunta abierta para WD
- **WD (2026-12-08):** "a que hr se van a mandar los recordatorios? eso no lo preguntaste".
- **Respuesta:** en B1 no hay envío automático; el recordatorio sale solo cuando alguien lo manda desde la Cartera.
- **Antes de escribir el spec de B2 hay que decidir con WD:**
  - la hora de cada aviso;
  - cuántos días antes va el "antes";
  - si se manda en fin de semana o festivo.

## Petición de WD: recordatorios de la Cartera con las plantillas del PILOTO (2026-12-08)
- **Cita:** "en temas de recordatorios de la cartera, quiero que se manden los de PILOTO, que viene con la racha streak, etc. no los genericos, no me preguntaste eso y creo se mandan los genericos".
- **Hoy:** el botón "Recordatorio" de la Cartera (`sendPortfolioReminder`) manda las 5 plantillas genéricas según los días de atraso: antes, hoy, atraso, atraso2 y atrasolargo. El Arquitecto no le preguntó a WD en B1.
- **Plantillas del piloto que existen** (`shared/pilotoTemplates.constants.ts`):
  - `faltan_dos_dias_pago_racha` (día −2);
  - `streak_alert` (día −1);
  - `due_date_action` (día 0);
  - `prox_credito_gancho` (gancho de renovación).
  - Necesitan nombre, racha, nivel y límite (de ClienteCredito, cargados por CSV). **No hay plantilla del piloto para pagos atrasados.**
- **Preguntas abiertas para WD:** el reparto por día, qué hacer con los atrasados y qué pasa si faltan la racha, el nivel o el límite.
- **Decisión de WD (2026-12-08). Cita:** "para todos los recordatorios usamos los de piloto, los de -2 dias y -1 dia y el dia del pago."
  - Día −2 → `faltan_dos_dias_pago_racha`, día −1 → `streak_alert`, día 0 → `due_date_action`.
  - **Sigue pendiente:** más de 2 días antes, los atrasados (no hay plantilla del piloto) y la falta de racha, nivel o límite.
