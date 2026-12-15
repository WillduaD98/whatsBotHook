# spec-56: Número de cliente

**Estado:** BORRADOR (2026-12-14). Pendiente de decisiones de WD; no hay OK DE EDICIÓN.

## Lo que pidió WD (citado)
- "Vamos a tener Numero de Cliente y Numero de credito, el cliente se va a identificar con su numero de cliente, el numero de credito es interno."
- "1.- El numero de cliente en mi sistema ya existe. 2.- el numeroCredito es el que usamos actualmente para identificar los numeros de telefonos con un credito, hay que estar al pendiente de ese cambio. 3.- CLABE y referencai se mantienen igual siemrpe. 4.- su numero de cliente, NO de credito. 5.- Esos van a salir cuando subamos el proximo CSV con el formato nuevo"
- "si, el sistema pide la captura del nuevo. Nuestro sistema NUNCA lo genera."

## Por qué
- La renovación (spec-55 E3b) será un **crédito nuevo con su propio número**, ligado al mismo cliente. Así un CSV nunca choca con lo capturado: cada fila es de un crédito.
- Nuestro sistema nunca genera números: el de cliente llega por CSV y el de crédito nuevo lo escribe WD.

## Inventario (Implementador, 2026-12-14), resumen
- **Del cliente (C), hoy amarrado al crédito o al teléfono:**
  - teléfono y su corrección (`Credit.waId`, `phoneEditedAt`, `creditPhone.service`, `CreditPhoneChange`);
  - perfil del piloto (`ClienteCredito`, llave waId, con puntero `numeroCredito`);
  - racha (se aplica buscando el perfil por `numeroCredito`: con un crédito nuevo, un comprobante tardío del viejo ya no la movería);
  - la verificación del bot (pide "número de crédito");
  - a qué crédito va un comprobante (`linkedCreditNumbers`).
- **Del crédito (K), se quedan como están:**
  - `PaymentReminderLog` y `hookOnceKey` (un gancho por crédito);
  - acuerdo y beneficio del recordatorio (`CreditPayment.reminderPrefs`);
  - rutas `/portfolio/:numeroCredito`, salvo `phone`;
  - `RenovacionCita.numeroCredito`;
  - `Message.numeroCredito`;
  - días inhábiles (globales).
- **Textos:** ninguna plantilla de Meta lleva el número de crédito. El bot lo **pide** en 3 textos (`cliente.constants.ts:70`, `:93-95`; `clienteMessages.mapper.ts:25`). El panel lo muestra en varios lugares, solo a operadores.
- **CSV:** columna nueva en `CREDITS_CSV_COLUMN_BY_HEADER` y en los types de fila; validación en `toCreditFields` y `parseClienteCreditoCsvRow`; normalización en `utils/normalize` con su límite en `limits.constants`.
- **Varios créditos:** hoy un renovado deja dos `Credit` activos con el mismo teléfono. El bot y los comprobantes resuelven un solo crédito por teléfono.
- **Datos viejos:** sin número de cliente hasta el próximo CSV. El campo tiene que ser opcional y el bot debe aceptar los dos números durante la transición.

## Propuesta del Arquitecto (en etapas chicas)
- **E1, leer y guardar:**
  - columna "Número de cliente" en el CSV;
  - `numeroCliente` (opcional) en `Credit` y `ClienteCredito`;
  - búsqueda por número de cliente en la Cartera y el catálogo;
  - mostrarlo en el panel.
  - No cambia ningún comportamiento.
- **E2, el bot:** pide el número de cliente. Durante la transición acepta los dos. El comprobante va al crédito **sin liquidar** de ese cliente; con la renovación bloqueada hasta liquidar, normalmente hay uno solo.
- **E3, lo del cliente pasa al cliente:**
  - la corrección de teléfono aplica a todos sus créditos;
  - la racha y el perfil se resuelven por cliente, no por un crédito;
  - en Renovaciones, el crédito viejo sale cuando su cita queda "Renovado".
- **Después: spec-55 E3b,** la captura de la renovación como crédito nuevo.

## Preguntas a WD (abiertas)
1. ¿"Número de cliente" es obligatorio en el CSV del formato nuevo?
2. Formato: ¿solo números? ¿Cuántos dígitos, de cuánto a cuánto?
3. Si una fila trae un número de cliente distinto al que ya tenía ese teléfono o ese crédito: ¿error en el reporte de carga (recomendado) o gana el CSV?
4. ¿La "referencia" de pago es igual al número de crédito? Si sí, el cliente lo ve en los recordatorios.
5. En Renovaciones, ¿el crédito viejo sale cuando la cita queda "Renovado"?
6. (de spec-55) ¿La racha se conserva al renovar? (Primer pago: desembolso + 7 días, recorrido si es inhábil; tomado como definido.)

## Respuestas de WD (2026-12-14)
- WD: "1.- obligatorio. 2.- solo numeros, pueden ser de 4-10. 3.- no lo puedes marcar como error por que vamos a cambiar los actuales que tienen el numeroCredito como si fuera su numeroCliente. 4.- la referencia de pago NO es igual, a que te refieres de donde sacas esto? se mantiene igual ya te dije 3 veces, es el mismo dato de siempre. 5.- Si. 6.- Si"
  1. "Número de cliente" es **obligatorio** en el CSV del formato nuevo.
  2. Solo dígitos, de 4 a 10. El límite va en `limits.constants.ts`.
  3. Un número de cliente distinto al guardado **no es error**: gana el CSV. Hoy hay clientes cuyo `numeroCredito` hace de número de cliente, y eso va a cambiar.
  4. La referencia de pago es otro dato y no cambia. La pregunta sobraba: era una precaución del inventario y WD ya lo había dicho.
  5. Sí: en Renovaciones, el crédito viejo sale cuando su cita queda "Renovado".
  6. Sí: la racha se conserva al renovar.
- **Abierta (de la 3):** en el CSV nuevo, ¿los créditos de hoy conservan su número de crédito, o reciben uno nuevo y el número viejo pasa a ser el de cliente? Si cambian, hace falta migrar el historial (pagos, comprobantes, recordatorios, acuerdos) del número viejo al nuevo.
- **WD (2026-12-14):** "el numeroCredito ahorita va a pasar a ser el numeroCliente, y el numeroCredito se va a agregar."
  - Es la **opción b**. En el primer CSV con el formato nuevo, el número de crédito de hoy viene como número de cliente y cada crédito trae un número de crédito nuevo.
  - **Hace falta una migración, que corre una sola vez:** pasar todo lo guardado con el número viejo al número nuevo. Eso abarca crédito, cartera, comprobantes ligados, recordatorios y `hookOnceKey`, citas, mensajes, historial de teléfono, el puntero del perfil y las claves de racha.
  - **Propuesta del Arquitecto:**
    - la migración es explícita: no corre sola en cada carga;
    - primero muestra una vista previa (cuántos créditos cambian y cuáles chocan) y luego WD confirma;
    - si un número nuevo choca con uno que ya existe, ese renglón no se migra y aparece en el reporte;
    - antes de migrar, WD saca un respaldo de la base.
  - Inventario de la migración pedido al Implementador.

## Migración: inventario y decisiones técnicas (Arquitecto, 2026-12-14)
Abreviaturas: cv = número de crédito viejo, que pasa a ser número de cliente; cn = número de crédito nuevo.
- **Se reescribe de cv a cn:**
  - `Credit` (y se agrega `numeroCliente` = cv);
  - `CreditPayment`;
  - `ClienteCredito.numeroCredito` (y se agrega `numeroCliente`), a la vez que la cartera, para que la racha pendiente no se quede sin perfil;
  - `PaymentReminderLog`, incluido `hookOnceKey`, para evitar un envío doble del día y un segundo gancho;
  - `RenovacionCita`: todas, abiertas y cerradas;
  - `Message`, solo si el `$lookup` de último recordatorio (`portfolioPipeline.ts:147`) filtra por número; se confirma en la implementación.
- **Se queda como histórico:**
  - `PaymentProof.numeroCredito`, que es lo que tecleó el cliente. `linkedCreditNumbers` traduce un número que sea `numeroCliente` al crédito sin liquidar de ese cliente; eso cubre también lo que teclee en adelante;
  - `CreditPhoneChange`, que es auditoría;
  - los slots del bot a medio flujo: se leen tolerantes, con la misma traducción.
  - `streakEffects` y `reminderPrefs` viajan con su documento.
- **Colisiones:** la vista previa **rechaza** cualquier cn igual a un número que ya existe, y cualquier cn o cv repetido en el archivo. Así no hace falta una fase temporal.
- **Orden por crédito:** CreditPayment → PaymentReminderLog → RenovacionCita → ClienteCredito → Credit. La marca de migrado va al final.
  - Idempotente: cada escritura filtra `{numeroCredito: cv}`.
  - Reanudable sin duplicar.
  - Con transacción por crédito si el servidor la soporta.
- **Recordatorios:** mientras se aplica la migración, el barrido no envía. Lo frena una marca en la BD que el barrido revisa, porque es una sola instancia.
- **Vista previa en la carga del CSV:** un endpoint hermano privado (`requireAuth` + rate-limit) que no escribe y devuelve cuántos créditos se migran, cuántos son nuevos y cuáles se rechazan, con su motivo. La lógica de decisión es pura y la comparten la vista previa y la aplicación.
- **Formato:** si trae la columna `numeroCliente`, es el formato nuevo. Después de la migración, un archivo con el formato viejo se rechaza.
- **Preguntas a WD:**
  1. ¿La base de datos está en MongoDB Atlas? Atlas tiene transacciones.
  2. Un cliente que ya renovó antes tiene hoy 2 números de crédito: ¿cuál de los dos queda como su número de cliente en el CSV nuevo?
  3. ¿El CSV trae también los créditos ya pagados, o solo los vigentes?
- **WD (2026-12-14):** "de que hablas de migraciiones? que carajos? y ya sabias de lo de mongoDb atlas?. 2.- el numero de credito viejo cuando se paga se va, se desaparece, se elimina, NUNCA van a andar 2 creditos activos al mismo tiempo. 3.- no se que recomiendas"
  - **Atlas:** ya estaba registrado (estado-actual: spec-14 y spec-39, Atlas 8.0.4, `mongodb+srv://`). Hay transacciones. La pregunta sobraba.
  - **(2)** En el sistema de WD un crédito pagado desaparece; nunca hay 2 activos a la vez. El crédito pagado que ya esté en nuestra BD no viene en el CSV nuevo: se queda como histórico y no se migra. El número de cliente de esa persona es el número de su crédito vigente de hoy.
  - **(3)** El CSV trae solo los créditos vigentes; es lo que manda hoy el sistema de WD. No cambia nada.

## APROBADO por WD (2026-12-15): "pues mandalo / mandalo"
**Etapas:**
- **E1, número de cliente y la primera carga** (esta entrega):
  - el CSV lee "Número de cliente": obligatorio en el formato nuevo, solo dígitos de 4 a 10, con el límite en `limits.constants.ts`, la normalización en `utils/normalize.ts` y el espejo en el panel;
  - `numeroCliente` opcional en `Credit` y `ClienteCredito`;
  - **la primera carga con el formato nuevo** pasa el historial de cv a cn (lista, orden, colisiones e idempotencia en "Migración: decisiones técnicas"), con una transacción por crédito (Atlas);
  - el barrido de recordatorios se pausa mientras se aplica;
  - **vista previa** privada que no escribe: cuántos cambian de número, cuántos son nuevos y cuáles se rechazan y por qué; WD confirma y se aplica;
  - después de esa carga, un archivo con el formato viejo se rechaza;
  - **traducción:** un número tecleado que sea `numeroCliente` se resuelve al crédito sin liquidar de ese cliente, en la verificación del bot, `linkedCreditNumbers` y los slots. Así, después de la carga, el cliente que teclea su número de siempre sigue funcionando;
  - panel: mostrar el número de cliente y buscar por él en la Cartera y el catálogo.
- **E2, el bot pide "número de cliente":** textos para WD.
- **E3, lo de la persona pasa al cliente:** corrección de teléfono en todos sus créditos; racha y perfil por cliente.
- **Después: spec-55 E3b,** la captura de la renovación como crédito nuevo. El crédito viejo sale de Renovaciones; la racha se conserva; primer pago = desembolso + 7 días, recorrido si cae en día inhábil.

**Textos de E1:** los del resumen de la vista previa, los botones y los rechazos. El Implementador los propone y van a WD **antes del PASA**.

## Bordes de E1 (Arquitecto, 2026-12-15)
1. **Cuándo un renglón migra:** cuando existe un `Credit` con `numeroCredito` = `numeroCliente` del renglón (cv), sin `numeroCliente` todavía.
   - Si cn ≠ cv, se reescribe a cn.
   - Si cn = cv, solo se le pone `numeroCliente`; no hay nada que reescribir.
   - Si cv no existe en la BD, es un crédito nuevo y se crea como hoy.
2. **Ya migrado = carga normal:** si cn ya existe con el mismo `numeroCliente` del renglón, se actualiza como hoy, sin rechazo. Se rechaza solo si cn ya existe en **otro** crédito: uno con otro `numeroCliente`, o uno sin `numeroCliente` que no sea el cv del renglón. Una segunda corrida del mismo archivo no cambia nada.
3. **Rechazos por renglón**, nunca el archivo completo, salvo los errores de formato que ya existen.
   - Si cv o cn vienen repetidos en el archivo, se rechazan **todos** los renglones del grupo, porque no se sabe cuál es el bueno.
   - La aplicación salta los rechazados y aplica el resto.
   - Un renglón rechazado, ya corregido, migra en una carga posterior: la detección es por renglón, no depende de la marca.
4. **Marca "formato nuevo activo":** global y para siempre. Se pone en la primera aplicación con formato nuevo, aunque haya renglones rechazados. Desde ahí, el formato viejo se rechaza.
5. **Pausa del barrido:**
   - se quita en `finally`, también si la carga truena;
   - vence sola después de un tiempo con nombre en `limits.constants.ts` (30 min), por si el proceso muere;
   - mientras está puesta, el barrido **salta el ciclo completo**, sin enviar ni hacer otra cosa.
6. **Message:** `numeroCredito` **se reescribe** a cn. Es barato y conserva el "último recordatorio" en la Cartera.
7. **Formato:** `numeroCliente` usa **la misma normalización que `numeroCredito`** (solo dígitos, conserva los ceros a la izquierda), porque cv tiene que coincidir exacto. "0001" vale (4 dígitos).
8. **Traducción en bot, comprobantes y slots:**
   - primero, los candidatos ligados al teléfono;
   - si coincide un `numeroCredito`, gana;
   - si no, un `numeroCliente` se resuelve a su crédito sin liquidar;
   - un `numeroCliente` sin crédito sin liquidar se trata igual que un número desconocido hoy.
9. **Créditos que no vienen en el CSV:** no se tocan en nada, igual que hoy.
10. **`ClienteCredito.numeroCliente`** sale del renglón del CSV, en la primera carga y en las siguientes.
- **E1 se parte en tres (Arquitecto, 2026-12-15).** Se despliegan juntas al final.
  - **E1a, leer y decidir:** normalización y límite, la columna, `numeroCliente` en los schemas, la clasificación pura (MIGRAR, NUEVO, ACTUALIZAR, RECHAZAR) y la vista previa privada `POST /credits/upload/preview` con su botón y su resumen.
  - **E1b, aplicar:** marca de pausa en la colección `SystemFlag`, la carga por crédito con transacción en este orden: CreditPayment → PaymentReminderLog (con hookOnceKey) → Message → RenovacionCita → ClienteCredito → Credit. Luego el upsert normal, el rechazo del formato viejo y el botón "Aplicar".
  - **E1c, traducción y panel.**
- **Message:** confirmado. `buildLastReminderStages` (`portfolioPipeline.ts:143-165`) hace `$lookup` por `numeroCredito`, así que se reescribe.
- **El archivo no se guarda en el servidor.** El panel conserva en el navegador el archivo de la vista previa y "Aplicar" lo vuelve a mandar; WD no lo elige dos veces. Al aplicar, el servidor valida todo de nuevo.
- **Formato viejo (ajusta el borde 4):** se rechaza en cuanto exista algún `Credit` con `numeroCliente`. Se deriva de los datos y no hace falta otra marca. Si en la primera aplicación se rechazan todos los renglones, el formato viejo sigue entrando.
- **Borde 7, precisión (Arquitecto, 2026-12-15):** `numeroCliente` se normaliza con `normalizeCreditNumber`, que quita lo que no es dígito ("12-34" → "1234"; " 0123 " → "0123"). El largo de 4 a 10 se mide **después** de normalizar. Fuera de rango o vacío, el renglón se rechaza. Es la misma regla con la que se guardó cv, para que coincidan exacto.

## Notas del Revisor sobre la foto de E1 (base-spec56e1/), decisiones del Arquitecto (2026-12-15)
1. **Pausa:**
   - se pone de forma **atómica** (solo si no estaba), así un doble clic o dos pestañas no corren dos cargas;
   - se quita en `finally` y vence a los 30 min;
   - un fallo deja un log de error, sin números ni teléfonos.
   - Antes de empezar, la aplicación **espera a que termine la pasada del barrido en curso**, con un tope en `limits.constants.ts`. Si no termina, 409 y se reintenta.
   - La misma marca pausa también **el barrido de racha** (`creditStreakSweep`).
2. **Transacción:** todas las escrituras de un crédito llevan la misma `session`. Los tests fijan que cada operación la recibe.
3. **Otros escritores durante la carga:**
   - las acciones de escritura del panel sobre la Cartera (`/portfolio/*`) y otra carga del CSV responden **409** mientras la marca está puesta; su texto va a WD;
   - el bot y el webhook solo actualizan documentos existentes por número: si llegan con cv después de migrar, no encuentran nada y la traducción (E1c) lo resuelve. El Implementador confirma que en ese camino nada hace upsert ni create por `numeroCredito`; si algo lo hace, revisa la marca.
4. **Colisiones:** cn se compara contra los `numeroCredito` **y** los `numeroCliente` guardados, y contra los cv y cn del archivo. Una cadena (el cn de un renglón es el cv de otro) se rechaza en los dos renglones. La traducción sigue el orden del borde 8, con su test.
5-6. Ya decididos: normalización (borde 7) y Message se reescribe.
7. Una sola función pura de decisión. La aplicación **recalcula** contra la BD del momento y la vista previa no escribe nada.
8. El rechazo del formato viejo se deriva de la BD (existe un `Credit` con `numeroCliente`). Su texto va a WD.
9. El reporte al panel puede llevar números, porque lo ve un operador autenticado. Los logs llevan solo conteos y códigos.
10. Rutas con `requireAuth`, rate-limit, el middleware de CSV que ya existe y Zod strict. "Aplicar" vuelve a mandar el archivo, nunca la lista de decisiones.
11. Tests de dos corridas (mismo resultado) y de una carga que truena en el crédito N y se reanuda sin duplicar.
- **Bordes del Revisor (2026-12-15), aceptados:**
  1. **El vencimiento se mide contra el último avance, no contra el inicio:** la carga renueva `expiresAt` después de cada crédito (heartbeat). Así la marca solo vence si el proceso murió. Los 30 min van en `limits.constants.ts`. Test: una carga que avanza conserva la marca aunque pase el tope total.
  2. **El texto del rechazo del formato viejo** no dice "ya se cargó", porque la carga pudo quedar a medias. Dice que hace falta el formato nuevo con "Número de cliente". Va a WD.
- **Encabezados (Revisor, bloqueante 4 de E1a):** "Número de cliente" normaliza a `numerodecliente`. Se aceptan los alias `numerocliente`/`numerodecliente` y `numerocredito`/`numerodecredito`. Se pidieron a WD los encabezados reales de su archivo.

## Formato del CSV nuevo (2026-12-15)
- **WD:** "Ya te dije, NumeroCliente y NumeroCredito, ya te lo habia dicho. pero necesitamos otras columnas ademas, para lo de los plazos, pagos, etc. esas dime tu cuales quieres por ahora que sean los nombres. dejalo como spec"
- **WD (corrección):** "no me metas cosas que ya existen [...] revisa lo que ya tiene el CSV, de ahi parte". Se retira la tabla con "obligatoria/recomendada/opcional", porque reetiquetaba columnas que ya existen.
- **Decisión:** el CSV de hoy **no cambia**. Mismas columnas, mismos nombres y mismas reglas que ya acepta el lector (`shared/credit.constants.ts:30-49`). Lo único nuevo:
  - se agrega la columna **`NumeroCliente`**, obligatoria en el formato nuevo;
  - **`NumeroCredito`**, que ya existe, trae ahora el número de crédito nuevo de su sistema.
- Sin columnas nuevas para plazos o pagos: ya existen las de hoy.

## Punto de retorno (WD hace /clear a todas las terminales, 2026-12-15)
- **E1a (vista previa):**
  - IMPL LISTO R1 con los 4 bloqueantes del Revisor corregidos: setter único, lector común, rango armado con las constantes de limits y alias de encabezados;
  - faltan: TESTS LISTOS R1, la revisión R2 y **la aprobación de WD de los textos de E1a**. Abajo están literales, con "numeroCredito" → "Número de crédito";
- **Textos de E1a propuestos (pendientes de WD):**
  - botón "Vista previa" / "Revisando...";
  - resumen: "Vista previa (todavía no se guardó nada) → Recibidos: {N} · Cambian de número: {N} · Nuevos: {N} · Se actualizan: {N} · Rechazados: {N}", más la lista "Fila {n}: {motivo}";
  - error: "Error al revisar el CSV de créditos";
  - 400: "Este archivo no trae la columna Número de cliente; la vista previa es para el formato nuevo.";
  - motivos:
    - "Número de cliente vacío o inválido (solo números, de 4 a 10)";
    - "Número de crédito inválido (solo números, de 4 a 10)";
    - "Número de cliente repetido en el archivo";
    - "Número de crédito repetido en el archivo";
    - "El número de crédito de esta fila es el número de cliente de otra fila";
    - "Ese número de crédito ya es de otro cliente";
  - formato viejo (E1b): "Este archivo usa el formato anterior. Para cargar créditos ahora hace falta el formato nuevo, con la columna Número de cliente."
- **Siguen:**
  - E1b (aplicar: pausa con heartbeat, transacción por crédito, 409 en `/portfolio/*`);
  - E1c (traducción y panel);
  - spec-56 E2 (textos del bot) y E3 (lo de la persona pasa al cliente);
  - spec-55 E3b (captura de la renovación).
- **Sin commit en el árbol de WD:** spec-50 E4, spec-55 E1, E2, E3a y E3c (con PASA) y spec-56 E1a (en revisión). La foto del Revisor es `base-spec56e1/`.

## Verificación del CSV (Implementador, 2026-12-15, solo lectura)
- **Una sola carga de CSV**, la de Créditos: `POST /api/credits/upload` y `/preview`. No hay carga aparte para la cartera ni para los pagos.
- **Columnas por origen:**
  - legado: `numeroCredito`, `nombre`, `clabe`, `referencia` (obligatorias), `waId`, `limite`, `plazos`, `nivel`, `racha`, `renovaciones`;
  - spec-16: `NumeroWhatsapp`;
  - spec-18: "Fecha de pago" y "Monto". WD, spec-18-cartera.md:6: "en el mismo CSV, columna: Fecha de pago, monto: Monto";
  - spec-42: "Pagos totales", "Pagos realizados" y "Saldo".
- **Sin "Fecha de pago" y "Monto"** el crédito no tiene cartera ni recordatorios.
- **Sin "Pagos totales" y "Pagos realizados"**, el crédito **nunca se liquida**. No le sale el gancho (spec-55 E2), no aparece en Renovaciones y no se puede marcar "Renovado" (409 CREDITO_SIN_LIQUIDAR).
- **WD (2026-12-15):** "NUNCA hemos metido pagos, pagos realizados, n isaldos ni fechas de pago". Esto se aclara con WD: si su archivo no trae las columnas de spec-42, todo spec-55 queda apagado.

## E1a ronda 2: pendientes (2026-12-15)
- **Revisor (b):** `useApiRequest.run(request)` pasa a `run({ request })` con `ApiRequestRunInput` en `client/src/types/api.types.ts`.
- **Archivo tocado `client/src/types/chat.types.ts`:**
  - **(Arquitecto, se hacen ahora)** (1) `ChatActionInput` deriva de `ApiRequestRunInput` y de `Pick<ApiAccessInput,'onUnauthorized'>`; (2) `SendModalPrepareOutcome` usa `ApiRequestRunInput`; (5) `Pick` completo → `ApiAccessInput`; (6) línea en blanco doble.
  - **Para WD:** (3) `AddChatMessage` sin `*Input` y (4) `waId`, `stage` y `verificationStatus` como `string` suelto. Los dos arrastran a muchos archivos del chat. Recomendación: una tarea propia justo después de spec-56.
- **Para WD (Revisor c):** `canonicalNumberSetter(value: unknown)` es el setter de Mongoose, un contrato del framework. Se propone la misma excepción que los handlers de Express: delgado y delegando a una función con `*Input`.
- **Para WD:** los textos de E1a, y si su sistema puede exportar "Pagos totales" y "Pagos realizados".

## Respuestas de WD (2026-12-15): "1.- si. 2.- no excepsiones esta vez. 3.- si. 4.- siempre que hablas de textos no se a donde dices que los mandas, yo nucna los veo por aqui"
1. **Sí:** los puntos 3 (`AddChatMessage` sin `*Input`) y 4 (`waId`, `stage` y `verificationStatus` como `string` suelto) de `client/src/types/chat.types.ts` van en **una tarea propia justo después de spec-56**. Ya no frenan el PASA de E1a.
2. **Sin excepción para el setter de Mongoose.** `canonicalNumberSetter(value: unknown)` no se acepta: la normalización tiene que cumplir `*Input`. El Implementador propone cómo, con inventario de todas las escrituras y búsquedas de esos campos.
3. **Sí:** el sistema de WD puede exportar "Pagos totales" y "Pagos realizados". Van en el CSV, en las columnas que ya existen (spec-42).
4. Los textos de E1a se le vuelven a mostrar a WD completos en el chat.
- **Setter de Mongoose, decisión del Arquitecto (2026-12-15), aplicando la decisión 2 de WD:** **Opción A.**
  - Se quita `set:` de los 4 campos (`Credit` y `ClienteCredito`: `numeroCredito` y `numeroCliente`) y se borra `canonicalNumberSetter`.
  - La forma canónica la dan las 4 entradas que ya normalizan con `normalizeCreditNumber({ text })` (que es `*Input`): la ruta del panel, el CSV, el texto del bot y el comprobante. Se conserva `trim: true`.
  - El inventario del Implementador no encontró ninguna lectura ni escritura que hoy dependa del setter.
  - **Tests de caracterización:** "12-34" y " 1234 " siguen encontrando "1234" en `findCreditByNumber`, `findCreditForPhone`, la ruta del panel (`toPortfolioCreditNumber`), el CSV, el alcance de comprobantes y la vista previa.
  - **Validador de nivel en `ClienteCredito.ts:43`** (callback con parámetro suelto, archivo tocado): se reemplaza por `min: MIN_LOYALTY_LEVEL` declarativo. Que sea entero lo garantizan sus entradas: CSV, Zod del panel y +1/−1 con piso.
  - `LoyaltyLevel.ts:15` no se toca en esta ronda. Se suma a la tarea propia después de spec-56, junto con los puntos 3 y 4 de chat.types.
  - Se descartan B (hooks: también son callbacks del framework) y C (duplica la normalización de las entradas).
  - **Verificación opcional en el deploy (WD, en Atlas, solo lectura):** `db.credits.countDocuments({ numeroCredito: { $not: /^\d+$/ } })` y lo mismo en `clientecreditos`. Debe dar 0.
- **Bordes del Revisor sobre la Opción A (Arquitecto, 2026-12-15):**
  1. **Nivel entero:** opción (a). La regla "entero desde 1" de `ClienteCredito.nivel` se queda en las entradas, que ya la cumplen:
     - el CSV rechaza "nivel debe ser un entero de 1 a 24";
     - E3a sube y baja de uno en uno, con piso `$max` 1;
     - no hay otra escritura de `nivel`.
     El modelo solo conserva `min: MIN_LOYALTY_LEVEL`. **Cambio declarado:** en `loyaltyLevel.model.test.ts`, el caso 1.5 de `ClienteCredito` deja de ser inválido a nivel modelo, y se fija en la entrada (CSV) con su test. Para el cliente nada cambia: un nivel 1.5 sigue sin poder entrar. El de `LoyaltyLevel` no cambia, porque ese archivo no se toca. Es consecuencia directa de la decisión 2 de WD ("no excepsiones esta vez").
  2. **Esperados que dependían del setter** (p. ej. `clientNumber.model.test.ts`: "CR-000.123" → "000123"): Tests corre la suite con el setter quitado y lista lo que se rompe **antes** de tocar nada. Esos esperados se declaran movidos a la caracterización de cada entrada. El Revisor los compara contra la foto.
- **Textos de E1a APROBADOS por WD (2026-12-15):** "me parecen bien los textos". Son los de la lista "Textos de E1a propuestos" de "Punto de retorno", con "Número de crédito" en los motivos y "el número de crédito de esta fila es el número de cliente de otra fila" en minúsculas. También queda aprobado el texto del formato viejo (E1b).
  - **Ensayo de Tests sin el setter (2026-12-15):** 5 fallos, todos esperados del setter a nivel modelo: `clientNumber.model.test.ts` y el describe "setter de numeroCredito en los modelos" de `normalize.test.ts`. **Los dos se declaran quitados o movidos**: `canonicalNumberSetter` se borra y su comportamiento queda fijado en la caracterización por entrada (`creditNumberEntries.test.ts` y `credits.preview.test.ts`). Cualquier otro fallo es regresión.

## PASA E1a (Revisor, 2026-12-15, ronda 3)
- 5389/5389 en 3 corridas. Toolchain en 0 en server y client. Sin instalaciones.
- Esperados quitados: solo los declarados.
- **No se despliega sola**: va junto con E1b y E1c.
- **Backlog, para la tarea propia después de spec-56** (con los puntos 3 y 4 de chat.types y `LoyaltyLevel.ts:15`): los helpers de types de los tests usan `string` para número de crédito y waId; pasarlos a `CreditNumber`/`WaId`.
- **Sigue E1b (aplicar):** foto del Revisor → edición. Textos nuevos (botón "Aplicar", resumen después de aplicar, 409 "carga en curso") los propone el Implementador y van a WD antes del PASA. El del formato viejo ya está aprobado.

## Bordes de E1b (Arquitecto, 2026-12-15; los subió Tests)
1. **Si truena en el crédito N:** la carga se **detiene** con 500. La transacción de N se descarta, 1..N-1 quedan aplicados y la marca se quita en `finally`. Se reanuda con otra carga del mismo archivo, sin duplicar: 1..N-1 salen como ACTUALIZAR.
2. **Orden:** primero todas las cargas por crédito, cada una en su transacción. Después, el upsert normal de **todas** las filas válidas: NUEVO, ACTUALIZAR y las ya migradas, con el piloto. Si truena una carga, no corre ningún upsert.
3. **Formato viejo con algún `Credit` con `numeroCliente`:** **400** con el texto aprobado y un código propio.
4. **La vista previa sigue abierta** mientras está la marca, porque no escribe. Si la espera al barrido en curso pasa el tope, responde **el mismo 409 y el mismo texto** que "carga en curso". El texto va a WD.
5. **Marca vencida** (más de 30 min sin heartbeat): el barrido corre normal y la ignora, sin borrarla. Una carga nueva la toma reemplazándola de forma atómica.
6. **NUEVO y ACTUALIZAR** guardan `numeroCliente` del renglón en `Credit` **y** en `ClienteCredito`.
7. **`hookOnceKey`** queda con cn, en el mismo formato de hoy. **Se reescriben todos** los `Message` con `numeroCredito` = cv, de cualquier tipo.
8. **La respuesta de "Aplicar"** es el resumen de la carga de siempre más "migrados". Su texto va a WD.
- BD falsas con session por modelo en `helpers/<modelo>Store.ts`, reusando las existentes: aprobado.
- **Más escritores durante la carga (Revisor, foto de E1b; decisión del Arquitecto):** amplía la Nota 3. Mientras la marca está puesta, responden **el mismo 409** también:
  - `PATCH /payment-proofs/:id`;
  - `PATCH /piloto/citas/:id/status` y `/date`;
  - `POST /chats/:waId/payment-reminder` y `/piloto-template`.
  Todos escriben por número de crédito y podrían hacerlo con cv a media carga. Se implementa con **un solo middleware** que revisa la marca y se monta en esas rutas y en las de `/portfolio/*`, sin copiar el chequeo.
  - **Marca vencida** (más de 30 min sin heartbeat): el middleware **deja pasar** la petición, igual que el barrido en el borde 5. Un proceso muerto no deja el panel bloqueado. "Vigente" se decide con una sola función que comparten el barrido, el middleware y la toma de la marca.

## Inventario de E1b (Implementador, 2026-12-15) y decisiones del Arquitecto
- **Bot:** `saveRenewalAppointment` escribe `numeroCredito` del perfil. En una carrera durante la carga, puede quedar una cita con cv.
  - **Se acepta y lo cubre E1c:** la traducción de cv (que es `numeroCliente`) al crédito sin liquidar de ese cliente aplica también a las lecturas de `RenovacionCita`: `requireRenewable` y los nombres de las citas en el panel. La ventana dura lo que una transacción por crédito.
- **Escritores del panel:** ya decididos ("Más escritores durante la carga"), con un solo middleware.
- **La marca con toma atómica, heartbeat y vencimiento es una pieza genérica (§13):** se consultó al especialista en librerías. **No se construye** hasta tener la decisión con WD.
- **Lector `isPaymentReminderSweepRunning()`** exportado y uno equivalente para `creditStreakSweep`. Son pocas líneas y lógica propia.
- **Partición aprobada,** con un deploy al final:
  - **E1b-1, pausa:** SystemFlag, la marca, los barridos y el middleware 409;
  - **E1b-2, aplicar en el servidor;**
  - **E1b-3, panel.**
- **Ruta:** "Aplicar" usa **la misma** `POST /api/credits/upload`. Con la columna `numeroCliente`, la carga hace la migración y el upsert. Así "Subir" con un archivo nuevo ya no puede duplicar. El panel reusa `uploadCreditsCsv` con el archivo conservado.
- **Textos propuestos (pendientes de WD):**
  - "Aplicar" / "Aplicando...";
  - "Aplicado → Recibidos: {N} · Cambiaron de número: {N} · Nuevos: {N} · Se actualizaron: {N} · Rechazados: {N}", más "Fila {n}: {motivo}";
  - "Error al aplicar el CSV de créditos";
  - 409: "Hay una carga de créditos en curso. Espera unos minutos e intenta de nuevo."
- **Especialista en librerías, sobre la marca (2026-12-15): recomienda in-house.**
  - La única librería mantenida es `mongo-locks` 3.2.0 (BSD-3). Se descarta: vencimiento por índice TTL (borra con 60 s o más de retraso), tiempos fijos en su código, `console.error` dentro y sin lectura de "¿está activa?".
  - Las demás llevan años abandonadas o no usan Mongo.
  - In-house son unas 30 líneas sobre Mongoose:
    - toma con `findOneAndUpdate` + upsert, filtrando "libre o vencida", y `ownerId` aleatorio; el 11000 por índice único de `key` = ocupada;
    - heartbeat y liberación filtran por `ownerId`;
    - "activa" = `expiresAt > now`.
  - Tests: tomar libre, tomar vencida, rechazar ocupada, heartbeat de otro dueño y soltar. Los tiempos van en `limits.constants.ts`.
  - **Pendiente de WD** aprobar la construcción in-house.
- **Diseño de E1b-2 aprobado (Arquitecto, 2026-12-15):** se suman `services/clientNumberMigration.service.ts`, `services/clientNumberApply.service.ts` y `errors/CreditsErrores.ts` (`FORMATO_ANTERIOR` → 400, con el texto aprobado); el type de su código va en `types/credit.types.ts`. Los pasos de la migración van en una tabla con un retorno concreto, no `Promise<unknown>` (§1). Las migraciones corren en orden, una tras otra, no con `Promise.all`, para cumplir el borde 1. El enganche del heartbeat se agrega cuando llegue la marca.
- **Pre-auditoría de E1b-2 (Revisor), decisiones del Arquitecto:**
  - **H1:** si el paso final no encuentra el `Credit` (`matchedCount` 0), lanza un error y la transacción se deshace. Va con su test.
  - **R2:** "número tomado" se revisa contra `Credit` **y** `CreditPayment` (una lectura `$in` más dentro de `readExistingNumbers`, compartida con la vista previa). Una fila de `PaymentReminderLog` o un `hookOnceKey` con cn solo existe si hay un `CreditPayment` con cn, así que con eso queda cubierto.
  - **R1, duración:** el Implementador estima cuánto tarda con cientos de créditos y revisa si `apiFetch` del panel tiene tope de tiempo. Si el tope es menor que la estimación, se sube solo para esta llamada, con una constante nueva en `client/src/lib/limits.ts`. Si la conexión del panel se corta, el servidor termina igual: la marca impide otra carga y al recargar la página se ve el resultado. Esto se confirma en E1b-3.
  - **Nota para el reporte de E1b-3 a WD:** si la conexión se corta a media carga, al recargar se ven los datos aplicados pero no la lista de filas rechazadas. Para recuperarla, se corre otra vez la Vista previa, que recalcula contra la BD.
- **BD falsa para E1b-2 (Arquitecto, aprobada):** opción A. `helpers/creditNumberMigrationStore.ts`, con una colección por modelo, solo con los filtros de la migración y de la aplicación, más una sesión falsa con commit y abort y `failOn` para el fallo en el crédito N. Los stores existentes no se tocan: sus filtros son de otros flujos, así que no hay duplicación de lo mismo. Lo de `credits.upload.test`, donde faltaba simular `Credit.exists`, es un hueco del test, no un cambio de esperado.
- **R1, duración en Render (Implementador, con fuente):** "Render web services allow HTTP responses to take up to 100 minutes" (https://render.com/docs/render-vs-vercel-comparison, sección "Long-running requests and jobs"). Con 25 s a 4.5 min estimados para 500 créditos, una sola petición alcanza. `apiFetch` no tiene tope. Falta confirmar con WD el tamaño del CSV y si está en el plan Free de Render (https://render.com/docs/free, sin leer).

## WD aprueba (2026-12-15): "me parecen bien las 4 recomendaciones"
- **El candado se construye in-house**, sin librería, como recomendó el especialista:
  - `SystemFlag` con índice único en `key`;
  - toma con `findOneAndUpdate` + upsert ("libre o vencida") y `ownerId` aleatorio; el 11000 se traduce a "ocupada";
  - heartbeat y liberación filtran por `ownerId`; "activa" = `expiresAt > now`;
  - los tiempos van en `limits.constants.ts`;
  - tests: tomar libre, tomar vencida, rechazar ocupada, heartbeat de otro dueño y soltar.
- **Textos de "Aplicar" APROBADOS (literales):**
  - botón "Aplicar" / "Aplicando...";
  - resumen "Aplicado → Recibidos: {N} · Cambiaron de número: {N} · Nuevos: {N} · Se actualizaron: {N} · Rechazados: {N}", más "Fila {n}: {motivo}";
  - error "Error al aplicar el CSV de créditos";
  - 409 "Hay una carga de créditos en curso. Espera unos minutos e intenta de nuevo."
- **Una sola petición** (sin segundo plano) y sin tope en el panel. Lo de Render (plan de pago o gratis) se confirma en el checklist del deploy.

## PASA E1b-2 (Revisor, 2026-12-15)
- 5412/5412 en 3 corridas. Toolchain en 0. Sin instalaciones. Ningún esperado quitado.
- H1 y R2 cerrados. R1 pasa a E1b-3.
- No se despliega sola. Sigue E1b-1 (candado).
- **Diseño de E1b-1 aprobado (Arquitecto, 2026-12-15):**
  - Tiempos: TTL de 30 min, tope de la espera al barrido de 2 min, revisión cada 1 s. Los tres en limits.
  - El heartbeat va después de cada crédito, después de la espera y antes de la carga normal. No lleva constante de intervalo.
  - Si el heartbeat no encuentra su marca (perdida), la carga se detiene con un error nuestro (500, sin números).
  - El formato viejo no toma la marca, como antes; solo lo frena el middleware.
  - "Vigente" se decide en un solo lugar, `isFlagActive`. El filtro de la toma es su complemento y está documentado.
- **Decisiones de E1b-3 (Arquitecto, 2026-12-15, sobre el inventario del Implementador):**
  1. **Un solo botón:** dice "Aplicar" / "Aplicando..." cuando hay vista previa del archivo elegido, y "Subir" / "Subiendo..." si no la hay. El error "Error al aplicar el CSV de créditos" sale en el primer caso. Sin textos nuevos.
  2. **Error de red:** se corrige `useApiRequest` y `readOkJson`. Se muestra el `message` solo si lo mandó el servidor, con un error con nombre en `lib/`. Si el error es de red, se muestra el `errorMessage` aprobado de cada pantalla. Así deja de salir "Failed to fetch" en todas. Es un cambio declarado.
  3. **Cuentas que cuadran:** el servidor devuelve `actualizados` **sin** los migrados, para que Recibidos = Cambiaron de número + Nuevos + Se actualizaron + Rechazados. Es un cambio declarado a la respuesta de E1b-2, con su test.
  - **Sin nota en pantalla para la recuperación;** se explica a WD en el reporte.
  - **Corrección al punto 3 (Arquitecto, 2026-12-15):** se anula. `actualizados` es `modifiedCount`, es decir, los créditos cuyos datos cambiaron de verdad, no las filas ACTUALIZAR. Casi no se encima con los migrados, así que el servidor **no cambia** y no hay cambio declarado a E1b-2. Los números se muestran tal como vienen, igual que "Subir" hoy, sin texto nuevo. La suma no da "Recibidos": se le explica a WD en el reporte.
  - **Precisión del Revisor, pendiente de WD:** "Se actualizan" de la Vista previa cuenta las filas ACTUALIZAR. "Se actualizaron" de Aplicado cuenta los créditos con datos cambiados (`modifiedCount`). Ejemplo: con 100 filas cargadas y sin cambios, la Vista previa dice 100 y Aplicado dice 0. Se le preguntó a WD si cambia la etiqueta de Aplicado.

## PASA E1b-1 (Revisor, 2026-12-15)
- 5483/5483 en 3 corridas. Toolchain en 0. Sin instalaciones. Ningún esperado quitado.
- H1 cerrado con `SystemFlagExpiryLean`.
- Sigue E1b-3 (panel). Los conteos de "Se actualizaron" esperan la respuesta de WD.
  - **Alcance del punto 2 (corrección):** `useApiRequest` solo lo usan la Vista previa y la carga del CSV, así que el arreglo del error de red cambia solo esa pantalla. Las otras ~15 pantallas con su propio `e instanceof Error ? e.message` van a la tarea propia después de spec-56.

## PASA E1b-3 (Revisor, 2026-12-15): E1b completa
- 10 archivos de client/src; el servidor no cambió. Client tsc y eslint en 0. Server 5483/5483 x3.
- PASA con los conteos tal como vienen. Si WD elige otra cosa, es un cambio nuevo con su propia revisión.
- **El deploy va con E1c:** ya estaba decidido que E1a, E1b y E1c se suben juntas. Sin E1c, un cliente que teclea su número de siempre no se encuentra después de la primera carga.
- Sigue E1c (la traducción en el bot y en los comprobantes, el número de cliente en el panel y las lecturas de RenovacionCita).

## Inventario de E1c (Implementador) y decisiones del Arquitecto (2026-12-15)
- **Verificación del bot:** la traducción vive en el mismo service que `findCreditForPhone`, en el orden del borde 8, **con el mismo teléfono** (spec-48).
- **Crédito sin liquidar** = `Credit` activo con ese `numeroCliente`, cuya cartera no tiene `settledAt` (sin cartera cuenta como sin liquidar). **Si hay más de uno, se trata como número desconocido** (borde 8). Una sola función decide "sin liquidar" y se reusa.
- **Comprobantes:** el lector `readClientNumberTranslations({ numbers })` arma un `Map`. `linkedCreditNumbers` sigue pura y recibe el mapa opcional; los 3 services y `proofLink.mapper` lo pasan. Los slots se cubren con lo mismo.
- **RenovacionCita:** `requireRenewable` y los nombres de las citas usan **la misma** traducción, sin otra copia.
- **Panel:**
  - `numeroCliente` en el DTO y el schema de Créditos, la Cartera y el chat;
  - **búsqueda por número de cliente** en Créditos y en la Cartera (ya aprobado en la propuesta de E1);
  - Cartera: junto al nombre, en la tabla y en las tarjetas;
  - chat: junto al número de crédito.
- **Etiqueta propuesta "Número de cliente":** pendiente de WD.
- Comprobantes: `PaymentProofItem` sigue mostrando lo que tecleó el cliente (histórico). Sin cambio.
- **E1c se parte en dos (Implementador; aprobado):** E1c-1 servidor (traducción, búsqueda y DTO) y E1c-2 panel (schemas, columna y etiqueta). Se despliegan junto con E1a y E1b.
- **Bordes de E1c (subidos por Tests; Arquitecto, 2026-12-15):**
  1. La búsqueda es **parcial** y busca en `numeroCredito` y `numeroCliente` con el mismo texto y la misma regla que hoy. Se reusa la función y la regex de `utils/` que ya existen; no se copian.
  2. En el bot, un número de cliente que se traduce cuenta como **acierto**. Uno ambiguo o sin crédito sin liquidar cuenta como **intento fallido**, igual que un número desconocido (spec-52).
  3. Un comprobante con un número ambiguo o sin crédito sin liquidar queda **"Sin crédito ligado"**, igual que hoy. Los slots, igual.
- **El mapa es obligatorio (Revisor; Arquitecto, 2026-12-15):** corrige L358. `linkedCreditNumbers` recibe el mapa **obligatorio**, para que tsc cace un olvido. Quien no traduce pasa un `Map` vacío a propósito, con un comentario.
- **Nota para spec-55 E3b y para el reporte a WD:** un crédito sin cartera nunca se liquida. Si el mismo cliente tuviera otro crédito vigente, habría 2 "sin liquidar" y su número se trataría como desconocido. Hoy no pasa, porque renovar exige liquidar antes (`CREDITO_SIN_LIQUIDAR`). Al capturar la renovación (E3b), el crédito viejo tiene que quedar liquidado o inactivo.
- **Citas con cv: ni A ni B, opción C (Arquitecto, 2026-12-15).** Corrige L279 y "RenovacionCita" de las decisiones de E1c: las citas **no se traducen**.
  - **Por qué:** la traducción "al crédito sin liquidar" choca con `requireRenewable`, que exige un crédito liquidado.
  - **Cómo se cierra la carrera:** al final de `applyClientNumberCsv`, después de todas las migraciones y antes de soltar la marca, se vuelve a correr **el mismo paso** de RenovacionCita (cv → cn) para cada par migrado.
    - No es copia: es la misma función de paso, y es idempotente.
    - Cubre la cita que el bot escribió con cv mientras corría la carga. El bot lee el perfil y escribe en milisegundos y la carga dura minutos, así que una escritura después de esa pasada final no es realista. Riesgo aceptado.
  - `requireRenewable` y los nombres de las citas no cambian.
  - Va con test: una cita escrita con cv a media carga termina en cn.
  - **Precisiones del Revisor a la opción C (aceptadas):**
    1. La pasada final corre **después de `loadCreditsCsv`**, justo antes de soltar la marca, para dar margen a la escritura del bot que coincida con la última migración.
    2. Lleva **su propia sesión** (`startSession` y `endSession` en `finally`, o una transacción). Nada de un valor fabricado para cumplir el type.
    3. Solo toca los pares migrados con cv ≠ cn; sin pares, no corre nada. Renueva la marca antes de empezar. Lleva tests de esos dos casos, además del de la cita a media carga.
- **H1 de E1c-1 (Revisor; Arquitecto, 2026-12-15):** opción (a).
  - `CreditNumber` y `ClientNumber` se mueven a una hoja nueva, `types/creditNumber.types.ts`, que no importa nada. Se definen una sola vez, sin re-export. `credit.types`, `clientNumber.types` y `creditPayment.types` los importan de ahí.
  - `ProofNumberTranslations = ReadonlyMap<ClientNumber, CreditNumber>`.
  - **Archivo completo:** los 9 campos legados de `creditPayment.types.ts` (L102, 124, 158, 364, 401, 410, 422-423, 498 y 512-513) pasan a `CreditNumber`/`WaId` **en esta ronda**, por la regla. No cambia el comportamiento.
  - Si importar `WaId` crea un ciclo, el Implementador avisa antes de editar.

## PASA E1c-1 (Revisor, 2026-12-15)
- 5512/5512 en 3 corridas. Toolchain en 0, sin ciclos. Sin instalaciones. Esperados cambiados: solo los declarados.
- Sigue E1c-2 (panel). Pendientes de WD: la etiqueta "Número de cliente" y cómo cuenta "Se actualizaron".
- **Primitivos en contact.types del panel (Revisor; Arquitecto, 2026-12-15):** opción (a). Los 3 campos de `client/src/types/contact.types.ts` (`ClientNumberLabelInput.clientNumber`, `ContactPhoneInput.waId`, `CreditNumberLabelInput.creditNumber`) se **derivan** en esta ronda de los types de los schemas, con `Pick` o un indexado. El archivo está tocado, así que se corrige completo. Los campos del panel en archivos **no tocados** quedan fuera de alcance (CLAUDE.md, Alcance); van a la barrida propia después de spec-56.

## WD (2026-12-15): "NumeroCliente" y "NumeroCredito" en TODO el panel
- WD: "en todo el panel, obvio … no crees que estaría raro si dejamos en un lado NumeroCredito y en otro Numero de Credito".
- Las etiquetas del panel se llaman **NumeroCredito** y **NumeroCliente** en todos lados: columnas, Cartera, chat, buscadores y comprobantes.
- También cambian los textos que el servidor manda al panel: los motivos del CSV y el 400 del formato. Ejemplos:
  - "NumeroCredito inválido (solo números, de 4 a 10)";
  - "Este archivo no trae la columna NumeroCliente…".
- Lo que el bot le dice al cliente **no** cambia: es de E2.
- El Implementador hace el inventario de todas las apariciones. La lista literal de antes y después va a WD para verla completa antes del PASA, igual que en los cambios anteriores.
- **"Se actualizaron" (Arquitecto):** opción A, decidida para no detener más a WD; WD puede cambiarla. Después de Aplicar cuenta igual que la Vista previa: **por decisiones**, es decir, las filas ACTUALIZAR cuya fila real no salió en `errores` del bulkWrite. Nunca da negativo. Solo en el formato nuevo (corregido el 2026-12-15 según la nota 1 del Revisor; ya no es `matchedCount − migrados`). Sin texto nuevo. "Subir" con el formato viejo no cambia.
- **Notas del Revisor sobre la ampliación (aceptadas, 2026-12-15):**
  1. "Se actualizaron" se cuenta **por decisiones**: filas ACTUALIZAR que no salieron en `errores` del bulkWrite. No se cuenta por resta, para que nunca dé negativo. Lleva tests: una fila migrada cuyo upsert falla, y "Subir" con el formato viejo sin cambio (`modifiedCount`).
  2. Una constante por etiqueta en el panel (`CREDIT_NUMBER_LABEL` junto a `CLIENT_NUMBER_LABEL`). Todos los literales pasan por ella.
  3. Cada texto del servidor se marca "panel", "bot" o "ambos". Si lo usa el bot, no cambia: se separa una constante del panel.
  4. Cada texto cambiado es un esperado declarado contra la lista que apruebe WD.

## WD APRUEBA la lista de textos del panel (2026-12-15): "okay, me parece bien entonces"
- Aprobada **literal** la lista "antes → después" del inventario del Implementador: los puntos 1 a 7, 9 a 15 y el 4 con la propuesta.
- **El punto 8 (comprobantes) cambia:** el comprobante muestra a quién pertenece, " · NumeroCliente 1234", tomado del crédito al que quedó ligado.
  - Si ese crédito todavía no tiene NumeroCliente (datos de antes del primer CSV nuevo), se muestra " · NumeroCredito 5678" del crédito ligado. Esta regla es del Arquitecto y no usa ninguna etiqueta nueva.
  - Si no quedó ligado, sigue "Sin crédito ligado", como hoy.
- **Dirección de E2 (WD de acuerdo):** en el menú "Soy cliente", el bot reconoce al cliente por su WhatsApp, como ya hacen los botones del piloto, y solo pide el NumeroCliente si el WhatsApp no está registrado. Los textos de E2 van a WD.
- **Lista literal aprobada por WD (copiada del inventario del Implementador; "antes → después"):**
  - Panel:
    1. Encabezado de columna en Créditos: "Número de crédito" → "NumeroCredito".
    2. Encabezado de columna en Créditos: "Número de cliente" → "NumeroCliente".
    3. Buscador de Créditos: "Número de crédito" → "NumeroCredito o NumeroCliente".
    4. Buscador de la Cartera (placeholder y aria): "Buscar por nombre o crédito" → "Buscar por nombre, NumeroCredito o NumeroCliente".
    5. Cartera, en la tabla y en las tarjetas: "crédito NNNN" → "NumeroCredito NNNN".
    6. Cartera y chat: "Número de cliente NNNN" → "NumeroCliente NNNN".
    7. Subtítulo del chat: "crédito NNNN" → "NumeroCredito NNNN".
    8. Comprobante: " · NumeroCliente NNNN" del crédito ligado. Si el crédito no tiene NumeroCliente, " · NumeroCredito NNNN". Si no quedó ligado, "Sin crédito ligado".
    9. Diálogos de la Cartera: "Crédito NNNN · pago del …" → "NumeroCredito NNNN · pago del …".
    10. Columna de Citas: "Crédito" → "NumeroCredito".
  - Servidor:
    11. "numeroCredito vacío o inválido" → "NumeroCredito vacío o inválido".
    12. Motivos del CSV:
        - "NumeroCliente vacío o inválido (solo números, de 4 a 10)"
        - "NumeroCredito inválido (solo números, de 4 a 10)"
        - "NumeroCliente repetido en el archivo"
        - "NumeroCredito repetido en el archivo"
        - "El NumeroCredito de esta fila es el NumeroCliente de otra fila"
        - "Ese NumeroCredito ya es de otro cliente"
    13. 400 de la vista previa y FORMATO_ANTERIOR: "la columna Número de cliente" → "la columna NumeroCliente". El resto del texto no cambia.
    14. CRÉDITO_NO_ENCONTRADO del piloto: "El numeroCredito de este cliente del piloto…" → "El NumeroCredito de este cliente del piloto…". El resto no cambia.
    15. 400 de comprobantes: "…de un numeroCredito válido…" → "…de un NumeroCredito válido…". El resto no cambia.
  - Sin cambio: los textos que nombran al crédito como cosa ("Créditos", "Sin crédito ligado", "…CSV de créditos"…) y todo lo que dice el bot.
- **Punto 8, cómo se arma (Arquitecto, 2026-12-15):**
  - Cuenta como "ligado" lo mismo que usa la Cartera: el **primero con cartera**, la opción (b), reusando `firstLinkedPayment` sobre las carteras que ya lee `readDuePayments`. No hay regla de liga nueva (§6).
  - El servidor agrega `linkedCredit: { creditNumber, clientNumber | null } | null` al DTO, con una lectura en lote en paralelo.
  - Con `linkedCredit` null, la línea del dueño **no se muestra**. El "Sin crédito ligado" que ya existe sigue en su lugar de hoy, sin repetirse y sin moverse.
- **Riesgo del punto 8 (Revisor, 2026-12-15):** con linkedCredit null, la sección "Sin crédito ligado" dejaría de mostrar el número que tecleó el cliente, que es el dato que usa el operador para ligarlo a mano. Fue un error del Arquitecto en L445. Propuesta (a): si no quedó ligado, " · NumeroCredito {lo tecleado}", con la etiqueta ya aprobada, o nada si no tecleó. Pendiente de WD.
- **WD APRUEBA (2026-12-15) "apruebo" la opción (a) del punto 8:** si el comprobante quedó ligado, " · NumeroCliente NNNN", o " · NumeroCredito NNNN" del ligado si no tiene NumeroCliente. Si no quedó ligado, " · NumeroCredito {lo que tecleó el cliente}", o nada si no tecleó. Reemplaza "con linkedCredit null no se muestra" (L445).

## PASA E1c-2 (Revisor, 2026-12-15): E1 COMPLETA
- E1a, E1b-1, E1b-2, E1b-3, E1c-1 y E1c-2, todas con PASA. 5523/5523 en 3 corridas. Toolchain en 0 en server y client. Sin instalaciones.
- **Deploy:** servidor y panel juntos.
- **Checklist del deploy:**
  - plan de Render (de pago o gratis);
  - respaldo de Atlas antes del primer "Aplicar";
  - opcional: `db.credits.countDocuments({ numeroCredito: { $not: /^\d+$/ } })` debe dar 0;
  - el CSV con NumeroCliente, NumeroCredito y, para spec-55, "Pagos totales" y "Pagos realizados".
- **Sigue:** E2, que en "Soy cliente" reconoce al cliente por su WhatsApp y pide el NumeroCliente solo si no está registrado; los textos van a WD.

## E2 (WD, 2026-12-15): opción A aprobada, "La opción A me parece bien"
- **Hoy:** los botones del piloto ("Ya pagué" y "Pásame los datos") ya reconocen al cliente por su WhatsApp. En cambio, "Soy cliente" → "Datos para pagar" / "Ya pagué" **siempre** pide el número (`askCreditNumber`, texto "número de crédito"), aunque escriba desde el WhatsApp registrado.
- **E2:**
  - en "Soy cliente", si el WhatsApp tiene un crédito sin liquidar, se reconoce directo, como en el piloto, y se reusa la misma lectura por waId;
  - solo si el WhatsApp no está registrado, o es ambiguo, se pide el **NumeroCliente**, con la verificación de spec-48/E1c y el tope de intentos de spec-52;
  - los textos del bot que piden o mencionan el número pasan a NumeroCliente; van literales a WD;
  - la falta de un crédito ligado se trata igual que hoy.
- Primero el inventario (solo lectura) y la foto del Revisor; después los textos a WD.
- **Bordes de E2 (subidos por Tests; Arquitecto, 2026-12-15):**
  1. Si el WhatsApp solo tiene créditos liquidados, se pide el número, igual que "no registrado". Lo que siga después es como hoy.
  2. Si hay un solo crédito sin liquidar, aunque haya otros liquidados, se reconoce ese. Se usa la **misma** función de "sin liquidar" de E1c.
  3. Reconocido por WhatsApp = verificado, con la misma marca y los mismos slots que un acierto. No toca el contador de intentos.
  4. Cuando se pide el número, se siguen aceptando los dos, en el orden del borde 8 de E1c, aunque el texto pida NumeroCliente.
  5. Si es ambiguo y los dos créditos comparten el NumeroCliente, cuenta como intento fallido. Teclear el NumeroCredito lo resuelve. Se acepta.
  6. La lectura es `Credit` por waId (variantes 52/521), activo y sin liquidar, y comparte la regla con E1c. Si el piloto usa otra lectura, el Implementador lo reporta en su inventario.
- **Inventario de E2 (Implementador), decisiones del Arquitecto (2026-12-15):**
  - Una sola lectura nueva, `findUnsettledCreditForPhone`. "Sin liquidar" se extrae a `readSettledCreditNumbers` + `isUnsettledCredit`, que comparte con E1c, sin copias.
  - **El piloto queda fuera de E2:** sus botones siguen con `findClienteWithCredit`, el perfil. Unificarlo cambiaría lo que ve un cliente del piloto. Va al backlog.
  - `verifiedIdentity` recibe `purpose` en su `*Input`. Las conversaciones a medio flujo siguen igual.
  - **Pendientes de WD:** (1) el cliente que ya pagó (con un solo crédito registrado se reconoce, aunque esté pagado); (2) reconocer por WhatsApp aunque esté bloqueado por intentos; (3) los textos del bot y si dicen "NumeroCliente" o "número de cliente".
  - **Condiciones del Revisor (aceptadas):** la extracción de E1c conserva la regla exacta y los tests de E1c no cambian ningún esperado. `findUnsettledCreditForPhone` devuelve un `*Outcome` discriminado: uno, ninguno o ambiguo. El piloto queda fuera de E2 (backlog), así que no va a WD.
  - **Nota del Revisor:** cuando WD responda (1), su respuesta **reemplaza** el borde 1 (L468) o la propuesta (L480), una de las dos. El borde 5 (ambiguo → intento fallido, puede terminar en bloqueo) también va a WD, con la regla de spec-55 E3b que lo impide: al renovar, el crédito viejo queda liquidado o inactivo.
- **WD responde (2026-12-15):**
  - **Caso 1** (REEMPLAZA el borde 1, L468, y la propuesta de L480): "NumeroCliente identifica el whatsapp, pero revisa con NumeroCredito si tiene crédito activo; si no sale con crédito activo, hay que decirle algo diferente: no tienes un crédito, ¿te gustaría solicitar uno?".
    - Regla: si el WhatsApp está registrado pero **ninguno** de sus créditos está sin liquidar, el bot **no pide el número**. Manda un mensaje nuevo que ofrece solicitar un crédito, con los botones que ya existen: "Quiero un crédito" (`APPLY_MENU_BUTTON`) y "Menú principal".
    - El texto va a WD.
    - Si el WhatsApp no está registrado, se pide el número, como estaba decidido.
  - **Caso 2: "Si".** Desde su WhatsApp registrado se reconoce aunque esté bloqueado por intentos. El bloqueo solo aplica cuando tiene que teclear el número.
  - Pendientes: textos del bot ("número de cliente" o "NumeroCliente") y la regla de E3b (el crédito viejo queda liquidado o cerrado).
  - **Cómo se implementa el caso 1 (Revisor; Arquitecto, 2026-12-15):** `PhoneCreditOutcome` = found / notRegistered / allSettled / ambiguous, con su rama en el switch exhaustivo. "Registrado" = existe **algún** `Credit` con ese WhatsApp, activo o no, así que los créditos dados de baja también reciben la oferta, conforme a la cita de WD. Se reusan los ids y el manejo de `APPLY_MENU_BUTTON` y `MAIN_MENU_BUTTON`.
  - **Para el reporte final a WD (Revisor):** un cliente con todos sus créditos pagados o dados de baja recibe la oferta. Si está bloqueado (spec-35), el flujo de solicitud lo frena como hoy. Lleva test: allSettled → "Quiero un crédito" → contacto bloqueado → bloqueo de siempre.
- **WD APRUEBA los textos de E2 (2026-12-15): "1.- Si. 2.- separado. 3.- tiene que quedar siempre liquidado antes de una renovacion"**
  - `CLIENTE_ALL_SETTLED_TEXT`: "No tienes un crédito activo con nosotros. ¿Te gustaría solicitar uno?", con los botones "Quiero un crédito" y "Menú principal". Sirve para el cliente que ya pagó y para el dado de baja.
  - En el bot se escribe **"número de cliente"**, separado. Es una constante del bot, distinta de la etiqueta del panel. Los literales:
    - `ASK_CREDIT_NUMBER_TEXT`: "Escribe tu número de cliente"
    - base de `buildMaxAttemptsMessage`: "No pudimos encontrar tu número de cliente después de {N} intentos." (lo demás no cambia)
    - `CLIENTE_NO_ACTIVE_CREDIT_TEXT`: "… toca 💳 Datos para pagar o 🧾 Ya pagué y escribe tu número de cliente. …" (lo demás no cambia)
    - `buildNotFoundMessage`: sin cambio.
  - **Regla para spec-55 E3b (borde 5):** el crédito viejo tiene que quedar **siempre liquidado antes** de una renovación. Así nunca hay dos créditos sin liquidar con el mismo NumeroCliente, y el caso ambiguo no le pasa a un cliente legítimo.

## PASA E2 (Revisor, 2026-12-15)
- 5543/5543 en 3 corridas. Toolchain en 0. Sin instalaciones. Solo cambiaron los 3 textos aprobados.
- **Deploy:** E1 y E2 juntas (E2 nunca antes que E1).
- **Backlog:** botones del piloto con la lectura única por WhatsApp; test de punta a punta escalera → cliente → prospecto.
- **Sigue:** E3 (teléfono de todos los créditos del cliente; racha y nivel por cliente) y spec-55 E3b (el crédito viejo siempre liquidado antes de renovar).
- **E3 (WD, 2026-12-15: "dale"):** antes de proponerla, el Arquitecto revisa si de verdad hace falta, ahora que el crédito viejo siempre queda liquidado y el CSV ya no lo trae. Inventario de solo lectura: corrección de teléfono por crédito, racha y nivel por `numeroCredito`, y qué pasa en la convivencia viejo/nuevo.
