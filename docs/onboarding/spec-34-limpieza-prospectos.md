# spec-34 — Limpieza de prospectos inactivos, con un registro anónimo para análisis

**Estado:** aprobado por WD y despachado (2026-12-09), después del PASA de spec-33.

## Por qué

WD (2026-12-09): "los chats que se vayan abandonando o que duren cierto tiempo inactivos y que no fueron nunca clientes, se van borrando? para no saturar al largo plazo la DB?"

Hoy no se borra nada: no hay ningún proceso de limpieza ni índice de caducidad.

## Aprobado por WD (2026-12-09)

- "me gusta lo de los chats de prospectos que nunca fueron clientes"
- "1.- 30 dias para los que no son clientes. 2.- este no es en sistema de originacion, entonces no importa esa ley. 3.- si me parece bien [aviso antes de borrar]. 4.- si [eventos del webhook a 30 días]. 5.- necesito que se guarden para la data analisis los datos de los prospectos que nunca terminaron el embudo, pero no quiero guardar una card vacia por que se me queda en las cards y me estorba para analizar o ver a cual responder"
- Respuestas a las tres preguntas del Arquitecto: "1.- guardarlo [la descripción del negocio]. 2.- tambien van en el registro [los que terminaron el embudo y nunca fueron clientes]. 3.- si [también los que ya llevan más de 30 días: el primer día se borran de golpe]".

## Regla

**Quién se borra:** una persona (`waId`) que lleva **30 días sin escribir**, contados desde su último mensaje entrante. Si vuelve a escribir, el plazo empieza de nuevo. **No** se borra a nadie que tenga:

- crédito: aparece en `ClienteCredito` o `Credit`, o en una conversación marcada como cliente;
- una solicitud por confirmar (`POR_CONFIRMAR`) o una cita agendada;
- atención personalizada con un asesor activa.

El inventario confirma la lista con los campos reales. Ante la duda, **no se borra**.

**Qué se borra:**

- su conversación y todos sus mensajes;
- su solicitud (`Prospect`), con sus fotos y su comprobante en disco;
- su tarjeta del embudo (`FunnelLead`) y su historial de etapas;
- sus toques de campaña y referencias de anuncio, si lo identifican.

Los eventos de Meta ya enviados no se tocan: el inventario dice si guardan algo que identifique a la persona.

**Antes de borrar se guarda un registro de análisis** en una colección nueva. **No** es una tarjeta, **no** sale en el embudo y **no** guarda nombre, teléfono, `waId`, fotos, conversación ni ubicación exacta. Guarda:

| Dato | Detalle |
|---|---|
| Cuándo llegó y cuándo dejó de escribir | Fechas |
| Campaña o anuncio | Palabra de campaña y origen |
| Hasta dónde llegó | Etapa del embudo, la pregunta en que iba y si estaba en Perdido y por qué |
| Lo que pidió | Monto y plazo |
| Dónde | Estado, ciudad, zona y tipo de cobertura (nombres, no coordenadas) |
| Marcas | Las de la solicitud, por ejemplo fuera de la ciudad elegida |
| Descripción del negocio | La que escribió, con un tope de largo en `limits.constants.ts` |
| Fecha de borrado | Cuándo se pasó al registro |

Entran **todos** los que se borran, terminaran o no el embudo.

**Aviso:** el panel muestra cuántos prospectos se van a borrar en los próximos **7 días**. Dónde va el aviso (embudo o menú) lo propone el inventario.

**Primera corrida:** también entran los que **ya** llevan más de 30 días. Pasan al registro de análisis y se borran de golpe el primer día.

**Eventos del webhook** (`WebhookEvent`): un índice de caducidad (TTL) de MongoDB los borra solos a los **30 días**. Hay que revisar que el plazo no rompa la idempotencia: Meta no reintenta un mensaje después de días.

## Qué hace

- **Proceso diario**, en hora de México, con el patrón de intervalo de los workers existentes y seguro con varias instancias. El inventario lo ubica.
- Por cada persona: primero escribe su registro de análisis (idempotente, para que no se duplique si se repite) y **después** borra. Si algo falla a medias, la siguiente corrida lo termina.
- **Mapper puro:** convierte los datos de la persona en el registro anónimo.
- **Ruta del aviso:** solo lectura (cuántos se van a borrar), con `requireAuth`.
- **Logs:** solo cuántos se borraron y los ids internos, nunca el teléfono, el nombre ni la descripción (§22).

## Librerías evaluadas (Arquitecto, 2026-12-09)

- Caducidad: el índice TTL nativo de MongoDB (`expireAfterSeconds`), sin librería.
- Proceso diario: el patrón de intervalo que ya existe, sin cron. `node-cron` 4.6.0 sigue instalado y lo usan 4 procesos (corrección del inventario: no se quitó en spec-26); se reusa su patrón.
- Borrado de archivos en disco: `fs` de Node.
- Si el inventario cree que hace falta una librería, se detiene y avisa (§13).
- Conclusión: ninguna librería nueva.

## Reglas (recordatorio)

- Types solo en `types/`.
- `*Input` en toda función nueva o tocada; TSDoc; sin `any`, `as` ni `interface`.
- Los 30 días, los 7 días del aviso y el tope de la descripción van en `limits.constants.ts`.
- Archivo tocado = corregido completo.
- Nada de PII en logs ni en el registro de análisis, salvo la descripción del negocio, aprobada por WD.
- Tests con esperados literales:
  - a los 29 días no se borra y a los 30 sí;
  - no se borra a quien tiene crédito, solicitud por confirmar, cita o asesor;
  - el registro no lleva nombre, teléfono, `waId` ni coordenadas;
  - si se corre dos veces, no se duplica;
  - se borran los archivos;
  - el aviso cuenta bien;
  - el índice TTL existe con 30 días.

## Prueba manual de WD

1. El panel muestra cuántos se van a borrar en 7 días.
2. Al día siguiente del deploy, los inactivos de más de 30 días ya no salen en el embudo ni en los chats.
3. Atlas: en la colección de análisis están sus registros, sin nombre ni teléfono.

## Decisiones técnicas (Arquitecto, 2026-12-09, a los riesgos de la foto del Revisor)

- **(3) No debe quedar PII después de borrar.**
  - `MetaConversionEvent` se queda (es historial de lo que se mandó a Meta), pero se le **quita el `waId`** y quedan `leadId`/`dedupeKey`. El inventario revisa si guarda otro dato que identifique a la persona (`ctwaClid`, etc.) y también lo quita.
  - La media del **chat** (fotos y documentos recibidos por WhatsApp en `storage/private-media`) se borra con el chat: es parte de "su conversación".
  - El inventario confirma que `RenovacionCita` y `PaymentProof` solo existen para clientes, que están excluidos. Si hay de un no cliente, se borran.
- **(4) Clave de idempotencia del registro de análisis:** un id interno (el `_id` del FunnelLead, o el de la conversación si no hay lead). **Nunca** un hash del `waId`.
- **(5) TTL:** va sobre `createdAt` de `WebhookEvent`, a los 30 días. `webhookWorker.service.ts` (legado) no se toca.
- **Pendiente de WD:**
  - exclusiones de las etapas posteriores a la cita;
  - contar los mensajes del equipo como actividad;
  - una primera corrida en seco.

**Bordes (Arquitecto, 2026-12-09, a pregunta de Tests):**
- **(a) Los 30 días son 30×24 h exactas** desde la última actividad, no días de calendario. Si el último mensaje fue el 01/11 a las 23:00 MX, la persona se borra a partir del 01/12 a las 23:00 (la siguiente pasada del barrido).
- **(b) Si nunca mandó un mensaje entrante:** los 30 días cuentan desde que se creó la conversación (o el lead, si no hay conversación). Si WD aprueba contar los mensajes del equipo, también cuenta el último de esos.
- **(c) Cita:** basta **cualquiera** de las dos señales: la etapa `CITA_AGENDADA` del embudo o el outcome `CITA_CONFIRMADA` de la solicitud. Las etapas posteriores las decide WD (la recomendación es excluirlas).
- **(d) El aviso de 7 días** cuenta a todos los que se borrarían en los próximos 7 días, **incluidos** los que ya pasaron de 30 y todavía no se borran. Entran en el aviso quienes tienen la última actividad ≤ ahora − 23×24 h.

## Decisiones del inventario (Arquitecto, 2026-12-09)

- **Diseño aprobado:**
  - el universo sale de `Conversation.lastUserInteractionAt`, con índice nuevo;
  - las exclusiones (a)–(g), con las variantes 52/521 del `waId` (ante la duda, no se borra);
  - el borrado por `waId`, con `Conversation` al final;
  - los archivos se borran con `deleteMediaFiles` en `media.service`, reusando `resolveMediaFilePath`;
  - `ProspectArchive` con `conversationId` único y `$setOnInsert`;
  - el barrido diario con reclamo y lease;
  - el aviso en `GET /api/funnel-purge/preview`, con `requireAuth`;
  - el TTL sobre `createdAt`.
- **D2:** los `MetaConversionEvent` terminados (SENT, FAILED, EXPIRED) **se borran**, porque guardan el teléfono y el `ctwaClid`. Esto **reemplaza** "quitarle el `waId`". Si la persona tiene un evento PENDING, **no se borra en esa corrida**.
- **D3:** sí entran `hasBusiness`, `businessAge`, `isMainActivity` y `openDays`. No son PII.
- **D4:** el aviso va en el Embudo, bajo el encabezado. Sus types van en `types/funnelPurge.types.ts`.
- **D5:** el TTL aplica a todos los eventos.
- **D6:** la descripción se corta en 500 caracteres.
- **D7:** se excluye a quien tenga `PaymentProof` o `RenovacionCita`.
- **La carrera entre los pasos 2 y 6 se acepta:** la ventana es de milisegundos y el bot trata a la persona como nueva.
- **`WebhookEvent.ts` es legado:** se corrige completo al tocarlo.
- **Pendientes de WD:**
  - D1: los Perdidos que ya habían llegado a cita o más;
  - contar los mensajes del equipo como actividad;
  - subirlo apagado.

## Decisiones de WD (2026-12-09)

WD: "me parece bien. 1.- si, 2.- lo que recomiendes, 3.- si".

1. **No se borra a nadie desde `CITA_AGENDADA` en adelante:** EN_ANALISIS, APROBADO y CREDITO_COLOCADO. WD no respondió explícitamente por los **Perdidos que habían llegado a cita o más**. Ante la duda se **conservan** (D1 = se quedan, como recomendó el inventario). Se le informó a WD; si quiere, se cambia después.
2. **Los mensajes salientes del equipo** (asesor o panel, no el bot) cuentan como actividad: la última actividad es el más reciente entre el último entrante y el último saliente del equipo. El inventario dice cómo distinguir al equipo del bot en `Message`. Si no se puede distinguir con certeza, se detiene y avisa.
3. **Se sube apagado:** bandera en env, `PROSPECT_PURGE_ENABLED`, que por defecto **no borra**. Con la bandera apagada, el barrido no borra nada y el aviso del Embudo muestra cuántos se borrarían, separados por etapa. La variable se declara para que WD la agregue en Render; ningún agente lee ni edita `.env`.

**Actividad del equipo (Arquitecto, 2026-12-09, A + B del Implementador).** `Message` no distingue al equipo del bot, así que se usan dos señales:
- **A.** Un campo nuevo, `Conversation.lastTeamMessageAt`. Lo ponen todos los envíos del panel: texto libre, plantillas del piloto, recordatorio de la Cartera, ejemplo de comprobante e imagen.
- **B.** Además, cualquier mensaje saliente con `metadata.template` cuenta como actividad. Si alguna plantilla la manda un proceso automático, contaría de más, pero ese es el lado seguro porque no borra.

La última actividad es el valor más reciente de las tres señales: el último mensaje de la persona, `lastTeamMessageAt` y el último saliente con plantilla.

**Limitación:** los textos libres del equipo de antes del deploy no se pueden reconstruir. Se mitiga porque la bandera sale apagada y WD ve el conteo antes de encender el borrado.
