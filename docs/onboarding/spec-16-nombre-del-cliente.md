# spec-16: ligar el nombre del cliente a su WhatsApp

**Pedido de WD (2026-12-08):** "cuando subimos la base de datos de recordatorios de pago para los clientes, el csv trae una columna de nombre, hay forma de ligar el nombre al numero de los que ya son clientes para saber exactamente quien es el que habla / manda mensaje o comprobantes?"

**Aprobado (2026-12-08):** "si, me parece bien en todos esos lugares, mandalo", sobre la propuesta del Arquitecto. Antes WD precisó las columnas del CSV: "tengo 2, uno es NumeroWhatsapp, que viene 52XXXXXXXXXX, y el otro es waId, que trae el numero con 521XXXXXXXXXX".

## Hoy (diagnóstico, solo lectura)
- El CSV de créditos guarda en `Credit` el `numeroCredito`, el `nombre`, la `clabe` y la `referencia`. El nombre ya está en la base.
- El teléfono solo se lee si el encabezado es exactamente `waId`, y solo para el perfil del piloto (`ClienteCredito`, que además exige límite y plazos). Un encabezado `NumeroWhatsapp` se ignora.
- El panel no muestra el nombre del cliente en ningún lado. La deuda de spec-14 decía: "los clientes cargados salen sin nombre".

## Regla del teléfono en el CSV (aprobada)
1. Se usa **`NumeroWhatsapp`** (ya viene como 52 + 10 dígitos).
2. Si viene vacío, se usa **`waId`** normalizado (se quita el "1" de `521…`), reutilizando el parser que ya existe (`parseWaId` / `normalizeTo`, §6).
3. Si vienen los dos y, ya normalizados, **no coinciden**, la fila se rechaza en el reporte de carga con el motivo "NumeroWhatsapp y waId no coinciden". La fila no se guarda a medias.
4. Una fila sin ningún teléfono se guarda como hoy, sin teléfono. No es un error.
4b. **Teléfono inválido** (decisión del Arquitecto, a pregunta de Tests). Si el teléfono que se va a usar no da 52 + 10 dígitos después de normalizar (letras, dígitos de menos o de más), **la fila se rechaza** en el reporte y no se guarda.
   - Motivos: "NumeroWhatsapp inválido (usa 52 + 10 dígitos)", o el que ya existe para `waId` ("waId inválido (usa 52 + 10 dígitos)") si el teléfono vino de `waId`.
   - Va igual que el patrón de rechazo que ya existe: es mejor que WD lo corrija que guardar un crédito sin poder ligarlo.
5. Los encabezados se reconocen con `toCsvHeaderKey`, como los demás: `numerowhatsapp`, más los que ya existen.

## Dónde se guarda
- El teléfono del cliente queda ligado a su crédito, en formato `WaId` (52 + 10 dígitos) e indexado para buscar por teléfono.
- **Una sola fuente de verdad:** el Implementador propone en el inventario si va como `Credit.waId` o de otra forma. Si `ClienteCredito.waId` (el piloto) y el teléfono del crédito pueden diferir, el inventario dice cuál manda y cómo se evita que diverjan.
- **Varios créditos con el mismo teléfono** (renovaciones): para mostrar, se usa el crédito **activo** más reciente; si no hay activo, el más reciente.
  - **"Activo"** es el campo que ya existe en `Credit.activo === true`; no se inventa un estado nuevo. **"Más reciente"** es `createdAt` descendente. Si hay empate, gana el `numeroCredito` mayor, para que el orden sea determinista.

## Dónde se muestra (aprobado)
Orden del nombre en todo el panel (una sola función por lado, §6):
1. el nombre que dio al pedir atención (`attention.name`);
2. el nombre del CSV (`Credit.nombre`);
3. el nombre del prospecto (`displayName`);
4. el número `+52…`.

Lugares:
1. **la lista de chats**: el nombre en lugar del número, con el número en chico;
2. **el encabezado del chat**: el nombre y "crédito NNNNNN";
3. **las tarjetas de Clientes y de Atención personalizada** del Embudo (`cardTitle`). Resuelve la deuda "los clientes cargados salen sin nombre";
4. **los comprobantes de pago**: el nombre y el número de crédito.

La lectura del nombre por teléfono va en **una sola consulta por lista** (`$in` de waIds), nunca una por fila. Lo mismo para la lista de chats, el tablero y los comprobantes.

## Textos
- "crédito {numero}": el formato del número de crédito ya existe en el panel; se reutiliza.
- El motivo de rechazo: "NumeroWhatsapp y waId no coinciden".

## Seguridad y datos personales (§18, §22, §23)
- El nombre ya está en la base; solo se muestra en el panel, detrás de `requireAuth`. No se agregan rutas públicas.
- Los DTO solo suman `name` y `creditNumber`. Nada de CLABE ni referencia en la lista de chats ni en las tarjetas.
- Sin nombres ni teléfonos en logs. El reporte de carga dice fila y motivo, no datos.

## Fuera de alcance
- Cambiar cómo se mandan los recordatorios de pago.
- Editar nombres a mano desde el panel.
- Los 4 archivos legados de spec-15 (tarea siguiente).

## Orden
1. Tests fija lo actual: la carga del CSV (encabezados, `waId` del piloto, reporte), el DTO de la lista de chats, el del encabezado, `cardTitle` / las tarjetas de clientes y los comprobantes.
2. El Revisor manda "foto lista".
3. El Implementador manda su inventario: dónde se guarda el teléfono, las consultas `$in`, los archivos y cómo se migran los créditos ya cargados (¿basta con volver a subir el CSV?).
4. El Arquitecto da el OK.
5. IMPL LISTO → TESTS LISTOS → veredicto. Verificación en el navegador obligatoria.

## Inventario: decisiones del Arquitecto (2026-12-08)
1. **Fuente del teléfono: opción (b).** `Credit.waId` es nuevo, indexado y **no único** (las renovaciones repiten el teléfono). `ClienteCredito.waId` queda igual; el bot y el piloto no se tocan.
   - **Regla que evita que difieran:** el teléfono de la fila se resuelve **una sola vez** (`resolveRowWaId`) y ese mismo valor va a los dos upserts de la misma carga.
   - Solo la carga del CSV escribe esos campos. Si en otra tarea algo más escribiera alguno de los dos, esa tarea tendría que respetar esta regla.
   - Una fila sin teléfono no borra uno ya guardado (el campo no se manda en el `$set`).
   - `parseWaId` se exporta con TSDoc desde el mapper que comparten las dos cargas (§6).
2. **Piloto:** el teléfono por sí solo ya no convierte una fila en fila del piloto. `hasPilotData` cuenta solo limite, plazos, nivel, racha y renovaciones.
   - Arregla un bug latente: llenar `waId` en todas las filas haría fallar como piloto las filas que no lo son.
   - El piloto toma el teléfono de `resolveRowWaId`; si viene vacío, sigue fallando con "waId inválido".
   - El teléfono presente pero inválido rechaza la fila completa (regla 4b).
3. **Nombre del campo:** `Conversation` ya tiene un campo `name` (el del perfil de WhatsApp, que no sale al panel). Para no confundirlos, el nombre del CSV se llama **`creditName`** en todos los DTO (chats, tarjeta, comprobantes), y el número, `creditNumber`.
4. **Dónde va `creditNumber`:**
   - Va en el DTO de la lista de chats, porque el encabezado muestra "crédito NNNNNN".
   - **No va** en la tarjeta del Embudo: ahí solo `creditName`, por minimización.
   - En comprobantes se muestra el `numeroCredito` que mandó el cliente y, si es null, el `creditNumber` del CSV.
5. **Lectura:** la del inventario. `services/creditNamePipeline.ts` es puro (§15): `$match $in` → `$sort { activo: -1, createdAt: -1, numeroCredito: -1 }` → `$group` con `$first`. `readCreditNamesByWaId` vive en credit.service.
   - Es una sola consulta por lista: en los chats después del aggregate, en el tablero dentro del mismo `Promise.all` y en comprobantes por página. El PATCH usa `[waId]`.
   - Índice nuevo `{ waId: 1 }` en Credit; se avisa a WD para el deploy.
6. **Panel:** una sola función, `contactName`, en `lib/contactName.ts`, con el orden aprobado; `cardTitle` la usa sin duplicar el orden. El texto "crédito {numero}" va como constante o función en lib; el número sale tal cual, sin formato inventado. Se suman los schemas y guards de conversation, paymentProof y funnel.
7. **Créditos ya cargados:** WD vuelve a subir el CSV después del deploy. No hace falta script.

## IMPL LISTO: desviaciones
- **(2) Aprobada por el Arquitecto:** el PATCH de un comprobante lee su crédito con `[waId]`, porque el panel valida la respuesta con el mismo guard. Es una sola lectura.
- **(3) Aprobada por el Arquitecto:** el subtítulo del encabezado del chat dice "+52… · crédito N · Modo asesor". El número aparece solo si arriba va el nombre.
- **(1) Pendiente de WD:** en Comprobantes, la columna "WhatsApp" pasa a llamarse "Cliente". Es un texto visible, así que lo decide WD.

## Hallazgo del Revisor: el orden del nombre (decisión del Arquitecto)
- **Manda el orden en todo el panel**, porque es lo que WD aprobó. La propuesta que aprobó decía: "Si la persona dio su nombre al pedir atención, se usaría ese; si no, el del CSV; y si no hay ninguno, el número", para los cuatro lugares.
- "Los DTO solo suman…" era una regla de minimización contra CLABE y referencia; no limita los nombres.
- **Cambio:**
  - los DTO de la lista de chats (y de su encabezado) y de comprobantes suman `attentionName: string | null` y `prospectName: string | null`;
  - el panel llama `contactName` con los cuatro datos, sin `null` fijos.
- **Lectura:**
  - `attentionName` sale de la conversación que ya se lee; si en comprobantes no está a mano, va en la misma lectura `$in` por página;
  - `prospectName` va en **una sola** consulta `$in` por lista al prospecto, en el mismo `Promise.all` que `readCreditNamesByWaId` cuando no dependan;
  - del prospecto solo se proyecta el nombre.
- **Nota del Revisor, aplicada de una vez:** el patrón "si hay nombre, el teléfono en chico" ya se repite 3 veces, así que se extrae a `lib/contactName.ts` (§6).

## Corrección de WD (2026-12-08): solo el CSV es nombre; lo demás va en el resumen
- **Lo que dijo WD:**
  - "no me gusta que los que digan, que no son clientes, ponerles nombre, no sabemos si realmente es 'ana', puede ser 'pedro' o 'juan'… para esos, no";
  - "si la persona no esta en el CSV, sale su nombre pero no por el numero, si no que sale como parte del resumen del chat";
  - "gana el CSV, esa es la fuente de verdad".
- **Se anula** la sección "Hallazgo del Revisor: el orden del nombre": los DTO **no** suman `attentionName` ni `prospectName`.
- **Nueva regla del título (en todo el panel):**
  1. el nombre del CSV (`creditName`);
  2. si no hay, el número `+52…`.
  - `contactName` queda con solo esos dos pasos.
  - `cardTitle` deja de usar `attention.name` y `displayName` como título.
- **El nombre que escribió la persona** (`attention.name` o el nombre del prospecto) solo aparece **como dato del resumen**, con etiqueta, y nunca como título:
  - en la tarjeta del Embudo, una línea en muted debajo del título, solo si no hay `creditName`;
  - en la ficha, dentro del recuadro de atención o en "Datos del prospecto", donde ya se muestra.
  - **Texto propuesto:** "Dijo llamarse: Ana" (pendiente de WD).
- Lista de chats y Comprobantes: solo el título (CSV o número). No muestran el nombre que dio la persona.
- La extracción del patrón del teléfono en chico a `lib/contactName.ts` sigue en pie.
- **Textos aprobados por WD (2026-12-08):** "1.- dijo llamarse esta bien 2.- si, cliente".
  - Queda "Dijo llamarse: {nombre}".
  - La columna de Comprobantes se llama "Cliente" (era el desvío (1)).

## Bordes fijados por Tests (aprobados por el Arquitecto)
1. Un NumeroWhatsapp válido con un waId que no es teléfono ("abc") da "NumeroWhatsapp y waId no coinciden". Vale así: los dos vienen y no son el mismo número, y el motivo le dice a WD qué revisar.
2. Una fila a la que le falta una columna obligatoria y además trae teléfonos distintos da el motivo de la columna faltante, porque las obligatorias se validan primero. Un solo motivo por fila, como hoy.
3. El PATCH de una conversación que no existe responde 200 con `null` y no lee créditos. Es comportamiento previo, fuera de alcance.
- **Piloto:** una fila sin datos del piloto ya no se procesa como piloto. Por la regla 4b, su teléfono inválido **sí** rechaza la fila en el catálogo ("waId inválido (usa 52 + 10 dígitos)").

## ✅ PASA FINAL del Revisor (2026-12-08)
- **Servidor:** 3162/3162 ×3; typecheck, deps, types y build en 0.
- **Panel:** tsc, lint y build OK.
- **Falta:** que WD lo confirme en el panel real y haga el deploy (se crea el índice `{waId:1}` en Credit). Después, WD vuelve a subir el CSV de créditos con NumeroWhatsapp.
