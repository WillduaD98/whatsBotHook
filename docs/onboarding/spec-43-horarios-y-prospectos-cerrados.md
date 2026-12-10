# spec-43 — Texto de horarios sin huecos y respuesta a prospectos cerrados que vuelven a escribir

**Estado:** aprobado por WD (2026-12-10). Va después de spec-40 en la cola del Implementador.

## Por qué

WD (2026-12-10): "esta parte del AI no la entiendo, ¿por qué la pone? Nosotros no tenemos sucursales… debería de identificar que si un prospecto empieza a mandar datos sin haber pasado por el aviso de privacidad o fue bloqueado, que le diga gracias por tu interés pero por el momento no podemos ofrecerte el crédito (o la razón que haya sido…)". Sobre la propuesta: "1.- Horario de atención ya lo tienes en el código… 2.- me parece bien".

## Parte A: textos

1. **`SCHEDULE_REPLY_TEXT`** (`shared/intentReplies.constants.ts:31`) tiene huecos ("[horario]") y pregunta por sucursales. Se reemplaza reusando **`CLIENTE_CONTACT_HOURS`** (`shared/cliente.constants.ts:83`, "de lunes a viernes de 8:30 a.m. a 5:30 p.m.", aprobado por WD en spec-05), sin copiarlo:
   > "🕒 Te atendemos por WhatsApp de lunes a viernes de 8:30 a.m. a 5:30 p.m. Somos 100% digitales y vamos a domicilio, así que no tenemos sucursales."
2. **`BRANCH_REPLY_TEXT`:** se corrige "ertura" → "cobertura".
3. **El encabezado del archivo** dice "mismos textos, mismas faltas incluidas"; se actualiza. El snapshot de `buildReply` cambia a propósito en estos dos textos.

## Parte B: prospecto cerrado por el bot que vuelve a escribir

1. **Hoy:** un prospecto que el bot cerró (`SIN_COBERTURA_*`, `SIN_NEGOCIO`, `ABRE_POCOS_DIAS`, `NO_ACEPTO_AVISO`) y vuelve a escribir cae en la conversación normal (intenciones e IA).
2. **Ahora:** si escribe cualquier cosa que **no** reinicie la solicitud, el bot contesta **el mismo texto con el que se cerró**, según el `outcome`:
   - `NO_COVERAGE_TEXT` o `NO_COVERAGE_ZONE_TEXT`;
   - `FEW_OPEN_DAYS_TEXT`;
   - `PRIVACY_REJECTED_TEXT`;
   - el de `SIN_NEGOCIO` que ya exista.

   No se avanza nada.
   - **Como mucho una vez cada 24 h**, con el reclamo atómico del mismo patrón de spec-35 (`claimableSince` y el mismo límite), sin duplicar.
   - **Reiniciar sigue igual:** la palabra de campaña o "Solicitud" reinicia la solicitud como hoy (los motivos del bot vuelven a CALIFICANDO).
   - **Bloqueados:** se quedan con su mensaje neutro (spec-35); esta regla no los toca.
3. **Sin aviso aceptado no se guardan datos:** si el `outcome` es `NO_ACEPTO_AVISO` (o el prospecto todavía no aceptó el aviso) y manda fotos, documentos o ubicación, **no se guarda el medio** ni se asocia al prospecto. Solo recibe el texto de arriba.
   - El inventario dice dónde se guarda hoy el medio de un prospecto, y si se descarga antes de saber el estado.
4. **Clientes con crédito:** esta regla no los toca. Siguen con la cobranza y los comprobantes.

## Reglas

- Las de siempre. Sin PII en los logs.
- **Tests:**
  - cada `outcome` → su texto;
  - un segundo mensaje dentro de las 24 h → nada; a las 24 h exactas → otra vez;
  - la palabra de campaña → reinicia;
  - un bloqueado → el neutro;
  - `NO_ACEPTO_AVISO` + foto → no se guarda el medio.

## Librerías evaluadas

Ninguna.

## Precisión de WD (2026-12-10)

WD: "datos no se guardan y se le envía al cliente que no mande fotos, que no podemos hacer su proceso".

- **Sin aviso aceptado + fotos, documentos o ubicación:** no se guarda el medio, y el bot contesta un texto propio en lugar de `PRIVACY_REJECTED_TEXT`:
  > "Por favor no nos mandes fotos ni documentos 🙏. Sin tu autorización del aviso de privacidad no podemos hacer tu proceso, por eso no los guardamos. Si cambias de opinión, escribe *Solicitud*."

  Si manda solo texto, se le contesta `PRIVACY_REJECTED_TEXT`, como arriba. Los dos comparten el tope de 24 h.
- **Los demás cerrados por el bot** (sin cobertura, sin negocio, pocos días) que mandan medios: **tampoco se guardan**, porque su proceso ya terminó (minimización, §18). Reciben el texto de su motivo.

## Caso real que pasó WD (2026-12-10)

Un prospecto cerrado por `ABRE_POCOS_DIAS`:
1. escribió "Abro jueves, viernes y sábado…" → el bot le mandó el texto de horarios con huecos;
2. entró a Preguntas → Requisitos;
3. mandó 5 fotos (documentos) → el bot contestó **el menú de Preguntas frecuentes una vez por cada foto**;
4. "Ya los mandé…" → otro menú;
5. pidió Atención personal.

**Lo que cambia con este spec (Arquitecto):**
- **Texto libre y medios** de un prospecto cerrado → el texto de su motivo, **una sola vez** aunque mande una ráfaga de fotos (lo cuida el reclamo de 24 h). No se guardan los medios. Nunca se le contesta con intenciones, IA o menús.
- **Los botones que él toca sí siguen funcionando:** menú, Preguntas frecuentes y **Atención personal**. Son una elección explícita, y una persona del equipo lo puede atender.
- **Tests:** una ráfaga de 5 fotos de un cerrado → **un** solo mensaje y nada guardado; texto libre de un cerrado → su motivo, nunca horarios ni el menú; el botón de Atención personal → funciona igual.

**Aparte (no es de este spec):** el "No se pudo cargar el archivo" del panel puede venir de que el disco de Render se borra en cada deploy (pendiente de WD desde el 2026-12-10), o de que ese medio no se descargó. El inventario de spec-43 dice cuál de los dos es.

## Precisiones previas al inventario (Arquitecto, 2026-12-10, a partir de las notas del Revisor)

1. **"No se guarda el medio" cubre las tres partes:**
   - la descarga a disco (`downloadIncomingMedia`);
   - el `mediaUrl`/`mimeType` del `Message`;
   - la asociación al prospecto.

   El estado del prospecto **se lee antes de descargar**. El `Message` del historial queda solo con el tipo ("imagen"), sin medio, para que el panel vea que mandó algo.
2. **El lugar en la escalera:** después de la guarda de bloqueados (spec-35) y de la detección de cliente con crédito, y **antes** de intenciones e IA. Los botones (menú, FAQ y Atención personal) y el reinicio (campaña o "Solicitud") pasan antes. **El inventario nombra el paso E-n exacto.**
3. **Reclamo de 24 h:** un campo propio del prospecto (en `Prospect` o `Conversation`, según el inventario). La regla del filtro de `claimableSince` se mueve a una pieza compartida (utils o un filtro/Pipeline) que usan `contactBlock.service` y esta regla, sin copia.
4. **Prospecto todavía en el flujo, sin aceptar el aviso, que manda una foto:** sigue en su flujo activo y recibe su pregunta pendiente, como hoy. **El medio tampoco se guarda** (minimización, §18), con la misma lectura de estado del punto 1. La regla de "cerrados" no aplica.
5. **Textos:**
   - el de horarios lo armó el Arquitecto con `CLIENTE_CONTACT_HOURS`. Se le mostró a WD ("Si quieres otras palabras, dime") y no lo objetó;
   - el de medios sin aviso, igual: se le mostró y no lo objetó;
   - los dos van en la tabla de pruebas manuales de WD, donde los puede cambiar.
6. **El texto de `SIN_NEGOCIO`:** lo nombra el inventario.
7. **El snapshot de `buildReply`** cambia a propósito en esos dos textos (`SCHEDULE` y `BRANCH`). Se declara en el TESTS LISTOS.

## Decisiones con el inventario de Tests (Arquitecto, 2026-12-10)

1. **El texto de `SIN_NEGOCIO`:** lo nombra el inventario del Implementador.
2. **Medio de un cerrado:** el `Message` entrante **sí** se guarda, pero **sin** `mediaUrl`, solo con su tipo, para que el panel vea que mandó algo. **Ubicación:** se guarda el tipo, **sin coordenadas**.
3. **"Cerrado"** = el prospecto **actual** del waId tiene uno de esos `outcome`, sin importar cuándo cerró, hasta que reinicia.
   - "Cliente con crédito" usa **la misma detección que ya tiene la escalera**, sin una regla nueva.
4. **Un cerrado en Atención personal** (la atención abierta): su **texto** va al flujo de atención como hoy, para que la persona del equipo lo atienda. Sus **medios tampoco se guardan** (la regla 2 aplica a todo cerrado).
5. **"Botones que él toca"** = lo que la escalera ya atiende antes de intenciones: respuestas de botón y de lista, y las palabras de comando que ya reconoce (como "MENÚ"). El texto libre restante recibe su motivo.
6. **El tope de 24 h:** un campo nuevo (`Prospect` o `Conversation`, según el inventario). **Al reiniciar se pone en null**: un nuevo cierre arranca de cero.

## Decisiones con el inventario del Implementador (Arquitecto, 2026-12-10)

- **El paso: E11b `closedProspectStep`, entre G3 y G4**, con las condiciones del inventario:
  - no es interactivo;
  - no es reinicio: reusa los detectores de E27 y de la intención SOLICITUD, sin copia;
  - no es cliente: `clienteVerificado` y los stages `CLIENTE:*`/`RENOVACION:*`;
  - el `outcome` es de cierre del bot.

  Así arregla el caso real (`FAQ_MENU` + fotos), y no se toca `handleFaqFlow`.
- **(b) Textos de comando de un cerrado:** pasan "menú" y "regresar"; "cliente" y "retomar" reciben el motivo.
- **(c) El tope** es `CLOSED_PROSPECT_REPLY_INTERVAL_MS` (24 h) en limits.constants, con nombre propio.
  - El filtro va a `utils/claimWindow.ts` (`claimableSinceFilter`, con su `*Input` en `types/claim.types.ts`) y `contactBlock.service` lo usa sin cambiar su comportamiento.
  - El campo es `Prospect.closedReplyAt`, que `restartProspect` limpia.
- **(d) Sin Prospect y sin cliente verificado:** el medio se guarda como hoy.
- **Medios:**
  - se lee el estado antes de descargar;
  - `mediaStorageAllowed` es pura: no se guarda si el prospecto está cerrado por el bot, o si está EN_CURSO sin `privacyAcceptedAt`;
  - el `Message` queda sin `mediaUrl` ni `mimeType`.
- **Mapa de textos** (en `closedProspect.mapper`):
  - `SIN_COBERTURA_ESTADO` y `SIN_COBERTURA_CIUDAD` → `NO_COVERAGE_TEXT`;
  - `SIN_COBERTURA_ZONA` → `NO_COVERAGE_ZONE_TEXT`;
  - `ABRE_POCOS_DIAS` → `FEW_OPEN_DAYS_TEXT`;
  - `NO_ACEPTO_AVISO` → `PRIVACY_REJECTED_TEXT`, o el texto de medios si manda un medio;
  - `SALIO_VOY_A_EMPEZAR` → `NOT_YET_IN_BUSINESS_TEXT` (el texto de hoy, sin cambio).
- **`NO_CUMPLE_CONDICIONES` es de spec-44:** aquí el mapa queda listo para que spec-44 solo agregue su entrada.
- **Si `incomingMessage.types` pasa de 300 líneas,** el contexto nuevo va a su propio archivo de types.
- **"No se pudo cargar el archivo"** es el disco de Render que se borra, no una descarga fallida. Queda anotado para WD.

**OK DE EDICIÓN** tras la foto del Revisor, sobre el árbol actual (d50e49f + specs 40–42 sin commit).
- **OK DE EDICIÓN spec-43 (2026-12-10)**, con la foto base-spec43.

## Revisión del IMPL LISTO (Arquitecto, 2026-12-10)

- **Aceptados:**
  1. un medio = cualquier cosa que no sea texto;
  2. dentro de las 24 h, E11b da el mensaje por atendido sin mandar nada;
  3. `clienteVerificado` en la foto de la escalera.
- **No se acepta acotar el test del embudo** ("cliente que también fue prospecto → ni se busca su prospecto"). Ese test cuida justo lo que E11b no debe romper: un cliente con perfil de crédito (`existsClienteCredito`) cuya conversación aún no está verificada.
  - **E11b excluye a todo cliente con la detección que ya existe:** `clienteVerificado` **o** `existsClienteCredito` (la del embudo) **o** un `Credit` del teléfono (52/521, la exclusión que ya usa la purga de prospectos).
  - Se reusan esas funciones, sin copia, y el cliente se revisa **antes** de leer el prospecto.
  - El test del embudo se queda como está.
  - **La misma exclusión aplica en `mediaStorageAllowed`:** el comprobante de un cliente que fue prospecto cerrado se guarda.
- **`isKnownClient`** es la única regla de cliente para la descarga y E11b. `existsCreditForWaId` (uno, booleano) y la consulta en lote de la purga comparten solo el filtro trivial, así que **no** se consideran duplicación (§6), según el criterio del Revisor, aceptado. Su encabezado dice que es "la misma señal" de la purga.

## ✅ PASA FINAL (Revisor, 2026-12-10)

- **Rondas:** R1 B1 (el comprobante de un cliente que fue prospecto cerrado se perdía) y el doble punto; R2 `isKnownClient`.
- **Resultados:** 4432/4432 en dos corridas, el toolchain en 0 y `npm audit` en 0.
- **Deploy:** solo el servidor, sin migración. Se sube junto con spec-40, 41 y 42.
