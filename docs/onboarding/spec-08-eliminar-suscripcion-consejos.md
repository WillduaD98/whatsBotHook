# Spec 08 — Tarea 1: eliminar suscripción, consejos semanales y envío masivo

**Origen:** `flujo-prospectos-v1.md` ("Suscripción y consejos semanales: WD ya no los usa → se eliminan por completo"). **Estado:** decisiones de WD tomadas (2026-12-03); P1 y P2 decididos. **Despachado 2026-12-03.**

## Objetivo
Quitar del bot y del panel todo lo de suscripción, consejos semanales y envío masivo, **sin cambiar nada más** de lo que hoy hace el bot o ve el equipo.

## Decisiones de WD (2026-12-03)
1. **Envío masivo → se elimina** (WD: "El envio masivo no lo uso de momento… quiza para alguna promocion en algun momento"; aprobó la recomendación: "me parece bien lo que recomiendas"). El código queda en el historial de git; una promoción futura será **tarea nueva** (destinatarios desde el módulo de clientes y reglas de Meta para promociones), no este código.
2. **Botón "Recibir Consejo Semanal" de plantillas ya enviadas → opción (a)** (WD: "sin problema, vamos con a"): se borra todo el código que lo atiende. Si un cliente lo toca en un mensaje viejo, el bot responde lo mismo que a cualquier mensaje que no entiende (respuesta genérica + menú). Los mensajes ya entregados no se pueden editar (viven en el WhatsApp del cliente). **WD** desactiva la plantilla `consejo_semanal_v1` en el administrador de Meta (fuera del código).
3. **Prospectos sin cobertura → opción (a)** (WD: "me parece la a"): el texto "te voy a dejar suscrito para enviarte consejos…" de `flows/location.flow.ts` y `flows/preSolicitud.flow.ts` **no se toca**; esos flujos se borran en las tareas 3–5. Mientras tanto siguen escribiendo `subscriptionStatus: "SUSCRITO"`, por eso **el campo se queda en el modelo `Conversation` y en el patch de `updateConversationState`** hasta las tareas 3–5 (`models/Conversation.ts` y `services/context.service.ts` no se tocan).
4. **Partir la tarea** (WD: "1a me parece bien, 2b me parece bien" → servidor + panel). Se despliegan **juntas**, después de la prueba manual de WD (el panel no tiene pruebas automáticas; si se desplegara solo el servidor, los botones viejos del panel fallarían).
5. **Datos guardados → no se borran** (WD: "me parece bien la recomendación"): estado de suscripción de cada chat, colección `WeeklyTip`, imágenes subidas. Los limpia la tarea 7 (borrado automático). Por lo mismo, **`app.ts` sigue sirviendo** las carpetas `broadcast/` y `weekly-tip/` de `uploads/` para que las imágenes de mensajes viejos se sigan viendo en el historial del chat (no se toca `app.ts`).
- **Pendiente de diseño (no de esta tarea):** en `flujo-prospectos-v1.md`, la salida "Voy a empezar → sale amable (suscripción a consejos)" necesita otro texto; se propone a WD en las tareas 3–5.

## Lo que hoy existe y qué pasa con cada pieza (verificado en el código, 2026-12-03)
**Se borra completo (archivos):**
- Servidor: `models/WeeklyTip.ts`, `controllers/weeklyTip.controller.ts`, `routes/api/weeklyTip.routes.ts`, `flows/weeklyTip.flow.ts`, `services/incomingSteps/subscription.step.ts`, `controllers/broadcast.controller.ts`, `routes/api/broadcast.routes.ts`, `services/broadcast.service.ts`, `mappers/broadcastInput.mapper.ts`, `types/broadcast.types.ts`, `errors/BroadcastErrores.ts` (verificar antes que nada más los use).
- Tests: `broadcast.send.test.ts`, `broadcast.send.delivery.test.ts`, `broadcast.weeklyTip.test.ts`, `broadcastInput.mapper.test.ts`, `helpers/broadcastHarness.ts` (y lo que solo usen ellos).
- Panel: `components/WeeklyTipAdminPanel.tsx`, `components/BulkBroadcastPanel.tsx`.

**Se queda y se toca → se corrige completo (regla de WD):**
| Archivo | Qué sale | Estado hoy |
|---|---|---|
| `routes/api/index.ts` | `weeklyTipRouter`, router de broadcast | lint 0 |
| `routes/api/uploads.ts` | middlewares de weekly-tip y broadcast (y lo que quede sin uso) | lint 0, 178 líneas |
| `routes/api/messages.routes.ts` | `POST /chats/:waId/weekly-tip` | lint 0 |
| `controllers/messages.controller.ts` | `sendWeeklyTip` | **12 errores de lint, 348 líneas** → pruebas primero |
| `controllers/conversations.controller.ts` | `subscriptionStatus` sale de la lista de campos que el panel puede escribir | 3 errores, 61 líneas |
| `utils/upload.ts`, `controllers/_shared.ts` | constantes/comentarios de broadcast y weekly-tip sin uso | lint 0 |
| `utils/textPatterns.ts` | `DECLINED_SUBSCRIPTION_PATTERN` y su función | lint 0 |
| `mappers/incomingText.mapper.ts` | señales `wantsSubscribe`, `wantsUnsubscribe`, `declinesSubscription`, `unsubscribeRequested`, `UNSUBSCRIBE_REPLY`, marcadores y bandera | lint 0 |
| `types/incomingMessage.types.ts` | esas señales, `subscriptionOfferPending` del snapshot, `rawMessage` (solo lo usaba el consejo) | lint 0 |
| `mappers/incomingMessage.mapper.ts` | `subscriptionOfferPending` del snapshot | lint 0 |
| `services/incomingMessage.service.ts` | `subscriptionStep` de la escalera, `rawMessage` | lint 0 |
| `services/incomingSteps/specialButtons.step.ts` | regla `receiveWeeklyTip` | lint 0 |
| `services/incomingSteps/asesor.step.ts` + `flows/asesor.flow.ts` | suscribir/dar de baja dentro del modo asesor | 0 y 1 error |
| ~~`flows/mainMenu.flow.ts`~~ | **No se toca** — ver decisión A (WD, 2026-12-03) | — |

**No se toca:** `services/whatsapp.service.ts` (P1), `models/Conversation.ts`, `services/context.service.ts`, `flows/location.flow.ts`, `flows/preSolicitud.flow.ts` (decisión 3), `app.ts` (decisión 5). Los textos de webhook que dicen "suscripción" se refieren a la verificación de Meta, no a esto.

## Comportamiento después del cambio
- "quiero suscribirme" / "suscribir" / "dar de baja" (fuera del modo asesor) → siguen la escalera como cualquier otro texto (lo que hoy haría el bot si la suscripción no existiera).
- En modo asesor, esos textos ya no suscriben ni dan de baja: el bot queda en silencio esperando a la persona (igual que con cualquier otro texto en ese modo).
- Botón viejo "Recibir Consejo Semanal" → respuesta genérica + menú (decisión 2).
- Todo lo demás, igual.

## Pasos
**1a · Servidor** (pruebas primero):
1. **Tests:** caracterizar lo que se queda en los archivos tocados que hoy no tiene pruebas suficientes (en especial `messages.controller.ts` y `conversations.controller.ts`); fijar con pruebas el "después" de la escalera (textos de suscripción → siguen la escalera; botón viejo → respuesta genérica). Solo tests.
2. **Implementador:** borrar los archivos y piezas de la tabla; los archivos que se quedan, completos (§1, §2 `*Input`, §8, §22 logger sin PII, regex en `utils/`).

**1b · Panel: quitar pantallas** — `lib/routes.ts` sin `/broadcast` ni `/weekly-tip`; borrar sus componentes; borrar los types `WeeklyTip*` de `client/src/types.ts` (legado; borrar no agrega nada).

**1c · Panel: pantalla de chat (`ChatWindow.tsx`, 973 líneas) completa** — quitar selector de suscripción y botón "📩 Consejo semanal" con su ventana; el resto **idéntico** a lo que ve hoy el equipo, partido en piezas chicas (§25: componentes ≤50 líneas, types en `client/src/types/<dominio>.types.ts`, funciones en `client/src/lib/`). Los mensajes viejos de la plantilla `consejo_semanal_v1` en el historial se siguen mostrando.

**1d · Panel: lista de chats (`Sidebar.tsx`) completa** — quitar la etiqueta "🔔 Suscrito" (con datos viejos seguiría saliendo). Paga la deuda registrada de `Sidebar.tsx` (función de 99 líneas, `interface`, `as`, regex en el componente).

## Pendiente de WD (antes de despachar)
**P1 · `services/whatsapp.service.ts` → opción (b) (WD, 2026-12-03: "vamos a dejarlo pasar… no corregiremos ahorita toda la logica de la app que es la de los mensajes, seria un refactor… muy enorme"):** `sendTemplateWeeklyTip` se queda **sin uso** y `whatsapp.service.ts` **no se toca** en esta tarea. Deuda registrada; se borra cuando una tarea corrija ese archivo. Aviso del Arquitecto para las tareas 3–5: si el flujo nuevo necesita mandar listas/botones, se diseñará si va en un archivo nuevo o si toca `whatsapp.service.ts` (lo que traería la corrección completa); se decide con WD en ese spec.

**P2 · Alcance del panel → 1b, 1c y 1d entran (WD, 2026-12-03: "la etiqueta suscrito lo quitamos, eso ya no lo usamos. hagamos los cambios entonces si son necesarios").** La pantalla de chat no se puede evitar (sus controles llamarían rutas borradas); la lista de chats entra por decisión de WD.

## Decisiones de WD sobre la cascada del Implementador y las rarezas de Tests (2026-12-03: "1 si, 2 me parece bien" · "sí, apruebo todo")
**A · No se tocan, quedan como deuda** (mismo criterio que P1):
- `flows/mainMenu.flow.ts`: `sendMainMenu` **sigue escribiendo** `subscriptionOfferPending: false` (inofensivo; el campo sigue en el modelo y en el patch de `updateConversationState`). Corregirlo completo obligaría a tocar `engage.flow.ts` y `preSolicitud.flow.ts`. Se limpia en las tareas 3–5. Tests revierte su cambio en `expectMainMenu` y en el caso de `mainMenu.flow.test.ts` (vuelven a fijar el comportamiento actual).
- `whatsapp.service.ts`: además de `sendTemplateWeeklyTip`, quedan sin uso `sendTemplateConsejoSemanal`, `uploadWhatsAppMediaImage` y `sendImage` (confirmado por el Revisor, 2026-12-03).
- `config/paths.ts`: `resolvePublicPath` queda sin uso; `paths.ts` no se toca.
- El snapshot de la escalera **sí** deja de leer `subscriptionOfferPending` (su único lector era `subscription.step`).
**B · Limpieza chica:** `client/src/index.css` pierde `.mini-badge--sub` y su comentario; `client/src/types.ts` pierde `WeeklyTip*` y `Conversation.subscriptionStatus`; `routes/api/uploads.ts` corrige sus funciones privadas a `*Input`; `utils/upload.ts` corrige `makeUploadFilename` a `*Input`, borra `MAX_BROADCAST_IMAGES` y renombra `MAX_BROADCAST_IMAGE_SIZE_BYTES` → `MAX_PANEL_IMAGE_SIZE_BYTES`; `controllers/_shared.ts` se borra (quien lo use importa de `utils/`). `ChatWindow.tsx` se parte completo (≤50 líneas por componente) y el historial de `consejo_semanal_v1` se sigue mostrando. `Sidebar.tsx` completo.
**C1 · Modo asesor:** `flows/asesor.flow.ts` completo (`*Input`, types a su archivo de types, logger sin PII). `enterAsesor({ waId, sendOptions })`: cambia solo la llamada en `renovacion.flow.ts`, `pilotoPago.flow.ts`, `intents.step.ts` y `shared/asesor.constants.ts` (hoy lint 0; la función que contiene cada llamada debe seguir cumpliendo).
**C2 · Conceptos con nombre:** `ConversationStage` y `ConversationIntent` (alias de texto, con TSDoc: valor libre porque así lo guarda `Conversation`; la lista oficial nace con el flujo nuevo) en `types/incomingMessage.types.ts` o `shared/` según §2; los `waId` de ese archivo pasan a `WaId` y `messageId` a `WhatsAppMessageId`.
**Rarezas de `messages.controller.ts`:**
- r1 · se quita el punto de más del texto de la vista previa de `atrasolargo` (solo la copia que ve el panel; lo que recibe el cliente es la plantilla de Meta). Esperado declarado.
- r2 · (regla dura, no decisión) los logs de errores de Meta dejan de registrar `error.response.data` (puede traer teléfono, §22); logger estructurado sin PII.
- r3 · un tipo de recordatorio desconocido → **400**, no se manda nada (antes se mandaba "antes" en silencio). Esperado declarado.
- r4 · `sendMessage` normaliza el `waId` como el resto del bot. Esperado declarado.
- r5 · el PATCH de conversaciones sigue aceptando cualquier `stage`/`verificationStatus` → **deuda** (no hay lista oficial de etapas hasta el flujo nuevo).

## Alto en validación de entrada (WD, 2026-12-03: "mantén el alto y deja terminar al especialista") — **levantado** con la decisión de Zod
El Implementador no escribe ni corrige validación/lectura de datos de entrada (mappers de body, bordes nuevos, `unknownReaders`) hasta que WD decida con el reporte del `library-specialist` (CLAUDE.md §17 manda Zod). Tests no fija bordes de validación. Sigue lo que no es validación.

## Zod para validar lo que entra (WD, 2026-12-03: "2.- me parece bien, 3.- me parece bien" · "hagamoslo")
Reporte del `library-specialist` (2026-12-03) evaluado por el Arquitecto contra CLAUDE.md: Zod 4 cumple §1 (sin `any`/`as`), §2 (types de una sola fuente), §9 (`safeParse` = resultado como valor), §17 (lo que ya mandaba) y §23 (descarta claves no pedidas). Zod 3 descartado (vulnerabilidad alta GHSA-mrhx-c7xc-m3w5 sin parche en 3.x); Valibot/ArkType/TypeBox descartados (meten el valor del usuario en los errores o son demasiado nuevos).
1. **Se instala `zod` `4.6.7` en `server/`, versión fija** (`"zod": "4.6.7"`, sin `^`/`~`; última estable, tag `latest`, 2026-10-12; corrige la vulnerabilidad desde 4.6.6; pide TS ≥5.5 + `strict`: tenemos 5.9.3). Lockfile actualizado; `npm audit` sin avisos nuevos.
2. **Alcance:** se rehacen con Zod las 4 piezas nuevas que leen a mano lo que entra: `mappers/paymentReminder.mapper.ts`, `mappers/panelMessage.mapper.ts`, `mappers/conversationPatch.mapper.ts`, `mappers/whatsappSendResponse.mapper.ts`. `webhookPayload.mapper.ts` e `incomingMessage.mapper.ts` pasan a Zod **solo cuando una tarea los toque**. `utils/unknownReaders.ts` queda **congelado** (no se le agrega nada; incluido `readTrimmedString`, que sale si queda sin uso) y se borra cuando nadie lo use.
3. **Panel:** sus type guards de `client/src/lib/` pasan a Zod solo cuando se toque cada uno (no se instala en `client/` en esta tarea).
4. **Reglas de uso (obligatorias, el Revisor las audita):**
   - Schemas en `server/src/schemas/<tema>.schema.ts`; sus types se derivan con `z.output<typeof schema>` y se exportan desde el `*.types.ts` del dominio (§2). Funciones de transformación sin regex literal (§4).
   - Se usa `safeParse` (nunca `parse` que lanza) en fronteras del panel.
   - **Nunca** llega al cliente ni a un log `error.message`, `error.issues`, `z.prettifyError`/`z.treeifyError` ni el valor recibido; nada de `reportInput`. Al cliente, nuestros mensajes 400 fijos de siempre. En logs, solo `code` y el nombre del campo.
   - `z.object` (descarta claves no pedidas); **no** `z.strictObject` en fronteras con usuario (su mensaje repite las claves del cliente). Topes `.max()` en textos y listas.
   - Si `exactOptionalPropertyTypes` choca con `.optional()`, se resuelve con lo que ofrezca Zod 4.6.7 (p. ej. `.exactOptional()`), confirmado con tsc; nunca con `as`.
5. **Bordes de validación (punto 4; WD: "hagamoslo" sobre la recomendación del Arquitecto):**
   - PATCH de conversación: `stage`/`verificationStatus` que no son texto ni número se ignoran; número → texto.
   - `/messages/send`: `waId`/`text` numéricos → texto; objeto/lista → 400 ("waId and text are required").
   - Recordatorio: `tipo` **ausente**, vacío o desconocido → **400 "Unknown reminder type"**, no se manda nada (cambia el esperado "sin tipo → antes"). Un dato que llega como objeto/lista cuenta como faltante ("Missing fields: …").
   - Body que no es objeto (texto suelto, lista) → 400 con el mensaje de faltantes de cada ruta.
   - Nombre de archivo guardado: se quitan los espacios de las orillas.
   El panel siempre manda datos válidos: para el equipo no cambia nada.

## Decisiones de WD sobre la ronda 2 del servidor (2026-12-03: "1.- faltan datos … 3.- corregimos, 4.- zod otra vez")
1. **Recordatorio con body que no es objeto (p. ej. una lista) → 400 de datos faltantes** ("Missing fields: …"), no "Unknown reminder type". **Texto exacto: `Missing fields: tipo`** (WD, 2026-12-03: "sí, apruebo las 4").
2. **`controllers/piloto.controller.ts` completo:** `listCitasRenovacion` responde un DTO de cita (§23) y el filtro `status` del query se lee con Zod (§17). **La pantalla de citas del panel entra a la tarea** para consumir ese DTO (sus types en `client/src/types/<dominio>.types.ts`); lo que ve el equipo queda idéntico. **DTO de cita (WD, 2026-12-03: "sí, apruebo las 4"):** `id`, `fechaCita`, `nombre`, `waId`, `numeroCredito`, `monto`, `plazoSemanas`, `cuotaSemanal`, `status`, `createdAt` (ISO). No salen: `_id`, `__v`, `tasaSemanal`, `updatedAt`. Opcionales ausentes no salen. `PilotoPanel.tsx` se rehace completo (238 líneas, 1 error de lint) con lo que ve el equipo idéntico.
3. **Zod en el panel:** se instala `zod` `4.6.7` fijo en `client/` (misma versión que el servidor), **solo** para las revisiones nuevas o tocadas (las de `ConversationDto`/`MessageDto` en 1c/1d y las de la pantalla de citas). Las revisiones viejas de `client/src/lib/` se pasan a Zod cuando se toque cada una. Mismas reglas de uso que en el servidor (`safeParse`, nada de errores de Zod en pantalla).

## Decisiones de WD sobre piezas genéricas de 1a/1c/1d (2026-12-03: "a, de acuerdo, b.- de acuerdo. b3.- moverlas")
- **A · Registro de fallas de schema sin datos:** una función en `server/src/utils/` (con TSDoc y test) que reduce los errores de Zod a una lista `{ code, path }` (path unido con "."), **nunca** `message` ni el valor. `readSentMessageId` devuelve un outcome (`{ ok: true, messageId } | { ok: false, issues }`) y el service hace `log.warn` con esa lista; conserva el id de respaldo. Recomendada en el reporte del especialista (Zod no la trae sin mensajes).
- **B2 · Funciones de fechas del panel** (`sidebarTime`, `sameDay`, `dayLabel`, hora del mensaje): se **mueven tal cual** a `client/src/lib/` con `*Input`; sin lógica nueva ni librería (usan `Intl`/`Date` del navegador; lo ya hecho no se reemplaza, §13).
- **B3 · Regex de `Sidebar.tsx`** (`/\D/g`, `/\n/g`): se mueven a `client/src/lib/` como constantes con nombre + función con TSDoc (§4/§25).
- **Alcance 1c/1d confirmado por la cascada del Implementador:** `ChatWindow.tsx`, `Sidebar.tsx`, `App.tsx`, `PilotoTemplateModal.tsx`, `components/chat/messageUtils.ts`, `AdminScreen.tsx` (todos completos).

## Decisiones de WD (2026-12-03: "sí, apruebo las 4")
- `metadata` de cada mensaje (campo `Mixed` de Mongo) se lee **con Zod** en `messageDto.mapper.ts`, no con `readRecord` de `unknownReaders` (congelado).
- **Zod en el panel:** schemas en `client/src/schemas/<tema>.schema.ts`; types con `z.output` en `client/src/types/<dominio>.types.ts`; la lectura de respuestas en `client/src/lib/` **recibe el schema y devuelve los datos ya validados** (outcome con `safeParse`), sin type predicate improvisado ni `as`.
- (Texto del 400 y DTO de cita: ver "Decisiones de WD sobre la ronda 2 del servidor".)

## Decisiones de WD sobre citas y panel (2026-12-03: "apruebo")
1. **Cascada del DTO de cita:** entran completos `mappers/renovacionCita.mapper.ts`, `services/renovacionCita.service.ts` y `types/renovacion.types.ts` (TSDoc, `*Input`, `WaId`, `ConversationStage`, `BusinessPhoneNumberId`, `RenovacionFlowResult` derivado de `FlowStepResult`). El filtro `status` se lee con Zod (vacío/ausente → todas; fuera de la lista → `PilotoError STATUS_CITA_INVALIDO`, igual que hoy). **`ButtonId` también en `renovacion.types.ts`** (alias; no arrastra).
2. **Cita sin `nombre` o sin `fechaCita` (hoy `null`) → esos campos no salen**; la pantalla de citas muestra lo mismo que hoy ("solo WhatsApp" / "Otro día") cuando no vienen. Esperado declarado.
3. **`metadata` que no es objeto (texto, lista, número) → no sale** en el `MessageDto`. Esperado declarado.
4. **Diferencias visibles del panel (1c/1d), aprobadas:** (a) errores del servidor limpios (solo el texto) en las ventanas de video de comprobante, recordatorio y plantilla del piloto — paga la deuda de mensajes crudos en `ChatWindow`/`PilotoTemplateModal`; (b) respuesta inesperada del servidor al enviar → aviso en vez de romperse en silencio; (c) respuesta inesperada en lista de chats o historial → se ignora y se queda como estaba (igual que un error de red). Todo lo demás idéntico.

## Límite de listas en el panel (WD, 2026-12-03: "sí, quítalo")
Hallazgo del Revisor: `client/src/schemas/conversation.schema.ts` y `message.schema.ts` ponían `.max(10000)` a la lista de chats y al historial; con más de 10,000 elementos, la lista dejaría de cargar sin aviso. **Se quita ese `.max()` de las dos listas del panel.** Los topes `.max()` aplican solo a lo que entra al servidor desde fuera, no a lo que el servidor manda al panel. Deuda: `GET /api/conversations` manda todos los chats sin paginar.
**También se quita `.max(MAX_CITAS)` (1000) de la lista de citas** en `client/src/schemas/piloto.schema.ts`, con su constante (WD, 2026-12-03: "si pero quiero dejar esos limites en un solo file organizado… quitemoslo"). **Límites en un solo archivo (WD, 2026-12-03: "me parece bien lo que propones"):** regla nueva en CLAUDE.md §4; se aplica en **spec-09**, justo después de este PASA. Los límites que spec-08 dejó en sus archivos (`schemas/*.schema.ts`, `uploads.ts`, `utils/upload.ts`, etc.) se mueven en spec-09; **no** son hallazgo de este PASA.

## Lectura del body a mano (WD, 2026-12-03: "no puede volver a pasar eso… que invente la rueda. Dejemos que acabe y metemos la propuesta ya que termine")
`mappers/paymentReminder.mapper.ts` (nuevo) valida el body campo por campo con los lectores de `utils/unknownReaders.ts`: es una pieza genérica construida a mano después de la regla de librerías (§13, 2026-12-03), sin pasar por el especialista. **Se acepta en spec-08 tal cual** (no es hallazgo del Revisor). Al cerrar spec-08, el Arquitecto consulta al `library-specialist` sobre "validar datos que entran al servidor (body del panel, payload de Meta)" y lleva la propuesta a WD. Desde ya, **toda pieza genérica nueva** (validar/leer datos de entrada, fechas, reintentos, etc.) se detiene y se avisa antes de escribirla, aunque sea dentro de una tarea en curso.

## Decisiones de WD sobre 1a/1b (2026-12-03: "1, lo dejamos asi, 2, me parece bien, 3, borramos, 4, me parece bien. c.- me parece bien dejarlos sin uso.")
1. **Cambios hechos sin diff en el IDE** (`types/incomingMessage.types.ts` editado con script; 12 archivos borrados con `rm`, declarado por el Implementador): **se quedan**; WD los revisa en el control de cambios de VS Code.
2. **D10 · DTO en lecturas (§23):** `GET /api/conversations` y `GET /api/messages` dejan de devolver el documento de Mongo tal cual: responden un DTO (`id` string, fechas ISO, sin `_id`/`__v` ni campos internos). Se hace en esta tarea; 1c (`ChatWindow`) y 1d (`Sidebar`) consumen el DTO con sus types nuevos en `client/src/types/<dominio>.types.ts`. Servidor y panel se despliegan juntos (ya era condición).
3. **D11:** `MAX_PANEL_IMAGE_SIZE_BYTES` (sin uso real) **se borra**.
4. **D12:** el id del botón tocado tiene type con nombre (`ButtonId`, alias de texto con TSDoc) **solo en `types/incomingMessage.types.ts`** (como `WaId`; no arrastra a otros archivos).
5. **`client/src/types.ts` (opción c):** **se revierte** a como estaba en la base: `WeeklyTip*` y `Conversation.subscriptionStatus` quedan **sin uso** ahí, como deuda, hasta la tarea propia del monolito. No se corrige el `catch {}` vacío (no se toca el archivo). `ChatWindow` y `Sidebar` dejan de importar de `types.ts` lo que reciban del DTO nuevo.
- **Campos de los DTO (D10) — ✅ aprobados por WD (2026-12-03: "apruebo la lista"); los propuso el Arquitecto sin consultar primero, a partir de lo que hoy lee el panel en `ChatWindow`/`Sidebar`:**
  - `ConversationDto`: `id`, `waId`, `stage`, `verificationStatus`, `clienteVerificado`, `lastMessageText`, `lastMessageType`, `lastMessageDirection`, `lastMessageAt` (ISO), `updatedAt` (ISO). No salen: `_id`, `__v`, `lastIntent` (el panel no lo usa), `slots`, `subscriptionStatus`, `subscriptionOfferPending`, `noCoverageLocation`, `lastUserInteractionAt`, `createdAt`, `_sortAt`.
  - `MessageDto`: `id`, `waId`, `direction`, `text`, `type`, `mediaUrl`, `mimeType`, `caption`, `metadata`, `status`, `createdAt` (ISO). No salen: `_id`, `__v`, `updatedAt`, `messageId` (id de Meta; el panel no lo usa).
  - Un campo opcional que no viene en el documento **no sale** (no se manda `null`), igual que hoy.
  - **Toda respuesta** que hoy devuelve una conversación o un mensaje usa el mismo DTO: los 2 GET, el `PATCH /conversations/:waId` y los `POST` de `/messages/send`, `payment-reminder`, `payment-proof-example` **y `/chats/:waId/piloto-template`** (WD, 2026-12-03: "1 sí"; `controllers/piloto.controller.ts` entra al alcance, completo; hoy lint 0, 57 líneas).
  - **`metadata` en `null` o ausente → no sale** (WD, 2026-12-03: "2 no mandarlo"), igual que cualquier opcional que no viene.
  - **Bordes de validación de entrada y recordatorio sin tipo → esperan el reporte del especialista** (WD, 2026-12-03: "3 y 4 esperamos al especialista").
- **Para el especialista en librerías (al cerrar spec-08):** además de `paymentReminder.mapper.ts`, el Implementador declaró como piezas genéricas hechas a mano en 1a: `readTrimmedString` (`utils/unknownReaders.ts`), `mappers/whatsappSendResponse.mapper.ts`, `mappers/panelMessage.mapper.ts`, `mappers/conversationPatch.mapper.ts`. Se aceptan en spec-08 tal cual.

## Tests (Tests, 1867)
- Caracterización primero (1a paso 1). Esperados que cambian (se declaran en la entrega): los casos de suscripción de la escalera (`incomingMessage.text.test.ts`, `incomingMessage.buttons.test.ts`, `incomingText.mapper.test.ts`, `textPatterns.test.ts`), el botón del consejo, y los de modo asesor con suscribir/dar de baja. Los tests de broadcast y weekly-tip se borran con su código. Cualquier otro esperado cambiado es regresión.
- `asyncHandler.test.ts` y `app.uploads.test.ts`/`uploads.content.test.ts` mencionan weekly-tip/broadcast: ajustar solo lo que dependa de piezas borradas, declarado.

## Criterios de PASA (Revisor, 1864) — PASA único al final de 1d (o 1e)
Reglas duras (bloqueantes) · ninguna ruta nueva; las borradas ya no responden (404) y las que quedan siguen con `requireAuth` (§23) · `models/Conversation.ts`, `context.service.ts`, `location.flow.ts`, `preSolicitud.flow.ts`, `app.ts` sin diff · ninguna librería nueva (§13) · tsc/typecheck/lint/deps 0 · vitest verde · cero esperados cambiados fuera de lo declarado · panel `tsc` 0 y `lint -- <archivos>` 0.

## Prueba manual de WD antes del deploy (servidor y panel juntos)
- Panel: el menú ☰ ya no muestra "Envío masivo" ni "Consejo activo"; la pantalla de chat funciona igual (enviar texto, imagen, plantillas que se quedan, cambiar etapa, ver historial con imágenes viejas) sin selector de suscripción ni botón de consejo; la lista de chats sin "🔔 Suscrito".
- WhatsApp: escribir "quiero suscribirme" → respuesta normal del bot; tocar el botón de un consejo viejo (si hay) → respuesta genérica + menú.
- Meta: desactivar la plantilla `consejo_semanal_v1` (WD).
