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

**Bordes de Tests (Arquitecto, 2026-12-09):**
- **El corte a 500:** se reusa `truncateText`. Un texto más largo queda en los primeros 500 caracteres más "…", 501 en total. Es el mismo criterio que `META_ERROR_DETAIL_MAX_LENGTH` (spec-29).
- **`PROSPECT_PURGE_ENABLED`:** solo el valor exacto `"true"` enciende el borrado. Cualquier otro valor (`"TRUE"`, `"1"`, vacío) lo deja apagado, que es el lado seguro.

**B2, alcance (Arquitecto, 2026-12-09):** opción **A**. `normalizeTo({ waId })` recibe `*Input` (regla dura §2, sin excepción) y se actualizan sus 48 llamadas, en 18 archivos de producción y 2 de tests. Es un cambio mecánico sin cambio de conducta. Además, `waIdVariants` se mueve a `utils/normalize.ts` y comparte constantes con `normalizeTo`.

**B2, archivos heredados (WD, 2026-12-09): "B, corregirlos".** `services/context.service.ts`, `services/waid.service.ts` y `services/whatsapp.service.ts` se corrigen **completos** dentro de spec-34.
- **Reglas que se aplican:**
  - `*Input` en todas sus funciones;
  - sin `any` ni `as`; types en `types/`;
  - complejidad ≤ 10;
  - `whatsapp.service.ts` queda en ≤ 300 líneas, partido por responsabilidad (por ejemplo, el envío base y las plantillas de cobranza en archivos separados), sin duplicar.
- Los llamadores de las funciones cuya firma cambia se actualizan, y esas funciones también se evalúan completas.
- **Sin cambio de conducta:** el mismo payload a Meta, los mismos mensajes y el mismo guardado. El Implementador revisa cada envío antes y después.
- **Riesgo:** es la capa que manda mensajes a los clientes. Tests caracteriza los payloads **antes** del refactor (esperados que no cambian), y el Revisor compara los payloads contra la foto.
- **Si aparece una cadena de llamadores fuera de estos 3 archivos** que obligue a reescribir otra capa grande, el Implementador se detiene y avisa antes.

**Inventario de los 3 heredados (Arquitecto, 2026-12-09):**
- **Código muerto que se borra:** no tiene llamadores, lo verificó el Arquitecto con grep.
  - funciones: `getRecentMessages`, `waIdFromBody` (y con ella `waid.service.ts` si queda vacío), `sendImage` y `sendTemplateWeeklyTip`;
  - se recupera con git si algún día hace falta.
- **`whatsapp.service.ts` se parte por responsabilidad**, cada archivo en ≤ 300 líneas, sin duplicar:
  - texto e interactivos;
  - plantillas;
  - media/multipart;
  - plantillas de cobranza.
- **Llamadores:** se actualizan por el cambio de firma (unos 15 archivos con lint 0). Unos 29 tests que revisan argumentos posicionales los ajusta Tests después.
- **Caracterización previa:** se fija lo que recibe axios (el payload a Meta) y lo que se guarda en `Message`/`Conversation`, no la forma de llamar.
- **Código muerto, adicional (Arquitecto, 2026-12-09):** `sendTemplateConsejoSemanal` también se borra. Su único llamador es `sendTemplateWeeklyTip` (grep). Se van con ella sus 2 casos en `whatsappTemplates.service.test.ts`.
- **Código muerto, adicional (Arquitecto, 2026-12-09):** `uploadWhatsAppMediaImage` se borra. No tiene llamadores en producción (grep) y además baja cualquier URL sin allowlist (riesgo SSRF, §24). Se van con ella sus 3 casos en `whatsappTemplates.service.test.ts` (:150, :155, :162). La subida que sí se usa (`uploadImageMedia`) no cambia.

**Partición de `whatsapp.service.ts` (Arquitecto, 2026-12-09, propuesta del Implementador):**
- **Se reusa `whatsappMessage.service.ts`** (spec-11) como el lugar común: `postWhatsAppMessage`, con el mismo timeout de 10 s.
  - Ahí van `sendText`, `sendButtons` y `sendList`.
  - `whatsappTemplates.service.ts` lleva `sendTemplate` y la plantilla del ejemplo de comprobante.
  - `whatsappMediaUpload.service.ts` lleva `uploadImageMedia` (su regex va a `utils/` y la respuesta se lee con Zod).
- **Las 5 plantillas de cobranza** dejan de ser copias: `paymentReminder` llama a `sendTemplate` con el nombre de la plantilla.
- **`whatsapp.service.ts` se borra**, con lo que se paga la deuda de spec-11. `CLIENTE_SOY_BUTTON` pasa a `shared/navigation.constants.ts`.
- **Condición:** lo que recibe axios (URL, headers, body y timeout) y lo que se guarda quedan **idénticos** a la caracterización.
  - Un error de Graph sube igual que hoy, sin envolverlo.
  - Si `postWhatsAppMessage` cambia algo de esto, se ajusta para conservar la conducta de hoy, o se avisa antes.
- **Cambio declarado:** los envíos devuelven el id del mensaje ya leído con Zod, no la respuesta cruda. Solo cambian los esperados de retorno de la caracterización, y Tests los declara al Revisor.

**Partición, riesgos de payload (Arquitecto, 2026-12-09, a pregunta de Tests):**
1. **El `trim` de las variables de cobranza se conserva.** Va en una función **pura** del lado de los recordatorios: la que arma los `bodyParams` de cada plantilla, en su orden y recortados. Vive en el mapper de recordatorios que ya existe o en uno nuevo; se hace grep antes.
   - `toTemplateComponents` **no** cambia, porque la usan otras plantillas (piloto) y cambiarla alteraría sus payloads.
2. **Dónde se fijan los 5 payloads:**
   - la pura, con sus esperados literales (nombre de la plantilla y variables recortadas, en orden);
   - `sendTemplate` con esa salida, revisando lo que recibe axios (URL, headers, `es_MX`, body y 10 s), plantilla por plantilla, igual que hoy.
3. **El ejemplo de comprobante** conserva `mediaId.trim()` y la normalización del destino en `whatsappTemplates.service`.
- **Cambio declarado, ronda 2 (Arquitecto, 2026-12-09):** si Meta no devuelve el id, `uploadImageMedia` ahora falla con el schema (§17), en vez de seguir con id `undefined`. Se acepta: antes el envío posterior fallaba en Meta de todas formas, sin una causa clara.

## ✅ PASA FINAL (Revisor, 2026-12-09)

- **Rondas:**
  - 1: NO PASA (B1 a B3 y N1);
  - 2: NO PASA (B4, B5);
  - 3: PASA.
- **Pruebas y toolchain:** 4027 tests (antes 3932). Servidor y panel en 0.
- **Deploy:**
  - servidor y panel juntos;
  - el borrado está apagado hasta que WD agregue `PROSPECT_PURGE_ENABLED=true` en Render;
  - el TTL borra de golpe los WebhookEvent de más de 30 días;
  - `whatsapp.service.ts` y `waid.service.ts` se borraron con `rm` (salen en git status).
