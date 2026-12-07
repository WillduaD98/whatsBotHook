# Spec 06 — Tarea 0b: palabras de campaña configurables desde el panel

**Origen:** `flujo-prospectos-v1.md` (tarea 0b) y spec-03 ("Tarea 0b"). **Estado:** ✅ aprobado WD (2026-12-02): solo desactivar (no borrar); 3–20 letras/números, una palabra, sin palabras reservadas; cualquier usuario con sesión, cambios registrados con fecha. **✅ CERRADO (2026-12-03):** PASA único del Revisor (1864) al final de E3, confirmado por Tests (tsc 0, 1574 tests en verde en 64 archivos, panel compila). Prueba manual del panel hecha por WD (2026-12-03: "ya hice los test del panel y todo se ve bien"). Pendiente solo el deploy (servidor y panel juntos).

## Objetivo
Que WD agregue, active y desactive palabras de campaña desde el panel, vea cuántos prospectos trajo cada una, y el bot las use sin desplegar.

## Comportamiento
- **Pantalla "Campañas"** (`/campaigns`): tabla con palabra · activa · prospectos que llegaron por primera vez con ella (conteo de `CampaignTouch.firstKeyword`) · fecha de alta. Formulario para agregar. Botón activar/desactivar. **No hay borrar.**
- **Validación** (servidor, con mensaje claro en el panel): se guarda normalizada (`toCompactText` en MAYÚSCULAS); 3–20 caracteres `[A-Z0-9]`; no duplicada; **no reservada**: `MENU`, `CLIENTE`, `RETOMAR`, `REGRESAR`, `REGRESA`, `0`, `INFORMACION`, `HOLA` (lista en `shared/`, con TSDoc del porqué de cada una).
- **Registro de cambios:** cada palabra guarda `history: [{ action: "CREATED" | "ACTIVATED" | "DEACTIVATED", at }]` (sin datos personales).
- **Bot:** en cada mensaje entrante usa las palabras **activas** de BD (caché en memoria de 60 s; al crear/activar/desactivar se invalida). Mismo flujo para todas (regla WD). Si la BD falla al leer el catálogo, se usa el último catálogo en caché; si no hay, ninguna palabra coincide y el bot sigue (se registra `warn`, sin PII).
- **Datos iniciales:** las 4 actuales (`SURTIR`, `APLICAR`, `ASESOR`, `APLICO`) se siembran activas si la colección está vacía (idempotente). `CAMPAIGN_KEYWORDS` deja de ser el catálogo y queda solo como semilla.

## Diseño
**E1 · Servidor**
| Archivo | Qué |
|---|---|
| `models/CampaignKeyword.ts` (nuevo) | `keyword` (único), `active`, `history[]`, timestamps. TSDoc. |
| `types/campaign.types.ts` | `CampaignKeywordLean` (derivado), `CampaignKeywordDto` (`id`, `keyword`, `active`, `createdAt` ISO, `prospectCount`), `*Input` nuevos, `CampaignKeywordValidation` (unión discriminada §9: `VALID` / `TOO_SHORT` / `TOO_LONG` / `INVALID_CHARS` / `RESERVED` / `DUPLICATE`). Reutilizar `CampaignKeyword`. |
| `shared/campaign.constants.ts` | `CAMPAIGN_KEYWORD_SEED`, `RESERVED_CAMPAIGN_KEYWORDS`, límites 3/20, TTL de caché. |
| `mappers/campaignKeyword.mapper.ts` (nuevo, puro) | normalizar + validar (`validateCampaignKeyword`), `toCampaignKeywordDto`. Regex solo en `utils/`. |
| `services/campaignKeywordPipeline.ts` (nuevo, §15) | aggregate del conteo por `firstKeyword`. |
| `services/campaignKeyword.service.ts` (nuevo) | `listCampaignKeywords`, `createCampaignKeyword`, `setCampaignKeywordActive` (atómico §12, agrega a `history`), `getActiveCampaignKeywords` (caché), `seedCampaignKeywords`. Duplicado de Mongo `11000` → outcome `DUPLICATE` (§9). |
| `controllers/campaignKeywords.controller.ts` + `routes/api/campaignKeywords.routes.ts` (nuevos) | `GET /api/campaign-keywords`, `POST /api/campaign-keywords` `{ keyword }`, `PATCH /api/campaign-keywords/:id` `{ active }`. **`requireAuth` en las 3** (§23), whitelist de campos, handlers delgados (D1), id inválido → 404. Registrar en `routes/api/index.ts`. |
| `mappers/incomingText.mapper.ts` + `services/incomingMessage.service.ts` | `ReadTextSignalsInput` recibe el catálogo; el orquestador lo pide a `getActiveCampaignKeywords` antes de leer las señales. |
| Arranque del servidor | `seedCampaignKeywords` al iniciar (una vez, idempotente). |

**E2 · Panel: pantalla Campañas**
`client/src/types/campaign.types.ts`, `client/src/lib/campaign.ts` (guards + llamadas, como `lib/credit.ts`), `client/src/components/campaigns/*` (tabla, formulario, fila con toggle; cada pieza ≤50 líneas).

**E3 · Panel: navegación** — agregar la ruta y el enlace obliga a tocar `App.tsx` (función `App` de 283 líneas, complejidad 17) y `Sidebar.tsx` (función de 99 líneas). Por la regla de WD se corrigen completos: tabla de rutas (`client/src/lib/routes.ts`) en lugar de la cadena de `path === ...`, `App` partido, `Sidebar` partido. Beneficia a la tarea 1 (quitar `/weekly-tip` será una línea).

## Tests (Tests, 1867)
Servidor: validación (cada caso de la unión, reservadas, normalización con acentos/minúsculas); servicio (crear, duplicado → `DUPLICATE`, activar/desactivar con `history`, conteo, siembra idempotente, caché con invalidación y respaldo si la BD falla); rutas (401 sin sesión en las 3, 400 por validación, 404 id inválido, campos extra ignorados); escalera (una palabra **nueva activa** entra a Engage; una **desactivada** ya no). Panel: sin tests (decisión WD).

## Criterios de PASA (Revisor, 1864) — PASA único al final de E3
Reglas duras (bloqueantes) · rutas nuevas con `requireAuth` y whitelist (§23/§24, sin input crudo en filtros) · `App.tsx` completo (lint 0, §8); `Sidebar.tsx` → deuda (ver "E3 — alcance final") · tsc/typecheck/lint/deps:check 0 · vitest verde · cero esperados cambiados fuera de lo declarado · panel `tsc` 0 y `lint -- <archivos>` 0. **Servidor y panel se despliegan juntos.**

**Desviaciones aprobadas por el Arquitecto (E1, 2026-12-02):**
1. Duplicado detectado con un **insert atómico** (no crea si ya existe → `DUPLICATE`) en lugar de atrapar el `11000`. Condición: si bajo concurrencia la operación aún puede lanzar `11000`, el detector que hoy es privado de `webhookController` se **mueve a `utils/`** y se reutiliza (no se duplica).
2. Siembra = **crear solo las palabras semilla que falten** (`$setOnInsert`), no "solo si la colección está vacía": aguanta dos arranques a la vez y no reactiva una palabra que WD desactivó.

## E1b — `webhookController.ts` completo (✅ WD, 2026-12-02: "sí, dale con ese orden")
**Motivo:** E1 movió el detector de llave duplicada a `utils/mongoErrors.ts`; la copia privada vive en `controllers/webhookController.ts:37`. Borrarla toca `handleWebhookPost`; el archivo (101 líneas, 27 errores de lint: `any`/`as` del payload de Meta, `console`, profundidad 6, función ~60 líneas, `as string` en el GET) **se queda** → se corrige completo. Es el punto de entrada del bot: **pruebas primero**.
1. **Tests:** ampliar la caracterización del webhook (`app.webhook.test.ts`, 19 tests) para fijar el comportamiento actual de GET (verificación) y POST (firma, idempotencia, encolado, respuesta rápida, mensajes/estados, payloads raros). Solo tests; producción sin diff.
2. **Implementador:** `webhookController.ts` completo: payload de Meta parseado con type guards en un mapper (sin dependencia nueva; reutilizar `webhookWorker.readPayload` si aplica, sin duplicar), handlers delgados (D1), logger sin PII, funciones ≤50 líneas, borra su `isDuplicateKeyError` y usa el de `utils/mongoErrors.ts`. Cero esperados cambiados.
El duplicado solo existe entre entregas; el PASA único (al final de E3) lo exige resuelto.

## Orden acordado del plan (WD, 2026-12-02)
spec-06 (con E1b) → **tarea 1** (eliminar suscripción y consejos) → **tareas 3–5** (flujo nuevo; borran cobertura vieja, `detectIntent`/`buildReply`, pre-solicitud, Engage) → lo que se queda se rehace con pruebas primero, justo antes de que una tarea lo necesite. Cada spec nuevo lista desde el inicio las piezas viejas que toca y lo que arrastran.
**Decisiones E1b (Arquitecto, 2026-12-02):**
- **Tests:** (a) `app.webhook.test.ts` conserva firma y GET, suma los casos de GET que faltan, y sus helpers `sign`/`postWebhook` pasan a `*Input`; (b) archivo nuevo `webhookController.test.ts` en el proyecto `app` con el handler real (frontera aislada: `WebhookEvent.create`, `scheduleProcessing`, `updateMessageStatusByWamid`). La caché de `getActiveCampaignKeywords` se aísla con `vi.resetModules` por caso.
- **Implementador:** los lectores tolerantes privados de `mappers/incomingMessage.mapper.ts` (`isRecord`, `readString`, `readField`) se **mueven a `utils/`** (p. ej. `utils/unknownReaders.ts`) y los usan el mapper y el webhook. `incomingMessage.mapper.ts` **se queda** (lee cualquier mensaje entrante; ningún flujo nuevo lo reemplaza) → se corrige **completo** en E1b (`*Input` en sus funciones). `readRecord({ value }): Record<string, unknown> | undefined` en lugar de un type predicate: aprobado (cumple `*Input` sin `as`).
- **Alcance final E1b (Arquitecto, 2026-12-02, propuesto por el Implementador antes de empezar):** `incomingMessage.mapper.ts` completo, incluidas sus funciones exportadas (`readIncomingContent`, `imageExtension`, `documentExtension` (su regex → `NON_ALPHANUMERIC` de `utils/normalize.ts`), `mediaDownloadFor`, `buildMediaFilename`, `toConversationSnapshot`, `isInBotFlow`). Llamadores: `incomingMessage.service.ts`; **`incomingMedia.service.ts` completo** (`downloadIncomingMedia` → `*Input`); steps `keywords` y `menuShortcuts` (solo la llamada); **`intents.step.ts` (código que reemplazarán las tareas 3–5): opción c2**, solo las funciones que llaman a `isInBotFlow` (`replyWithIntent` y la que la contenga) pasan a `*Input` y deben cumplir completas; el resto de `intents.step.ts` no se toca. `webhookWorker.service.ts` no se toca.
- **Contrato de la escalera (WD, 2026-12-02: "la 1"):** `IncomingStep = (context, forcedIntent)` cuenta como contrato con nombre (igual que Express); escrito en CLAUDE.md §2. En E1b: `replyWithIntent` y `answerIntent` pasan a `IntentReplyInput`; en `intentsStep` solo cambia la llamada y la función cumple.
- **Rarezas del webhook fijadas por la caracterización de E1b (decisión WD, 2026-12-02):**
  1. Solo se encola el primer mensaje de cada envío de Meta → **se corrige en spec-07**, después del PASA de spec-06 (en E1b no cambia).
  2. Mensaje sin `from` → 200 sin encolar: **se queda así**.
  3. `statuses` que no es arreglo (se recorre letra por letra) → **se queda fijado** (WD: Meta no manda eso).
- **Red de seguridad del webhook (Arquitecto, 2026-12-02, sobre recomendación del Revisor):** `handleWebhookPost` perdió su try/catch general. En Express 4 un error asíncrono no capturado deja la petición colgada (Meta espera, corta y reintenta). Aunque hoy ningún camino lanza, es el punto de entrada del bot → **obligatorio en E1b**: un envoltorio genérico en `utils/` (p. ej. `asyncHandler({ handler })`) que pase cualquier error al `errorHandler` (500, mensaje seguro, sin PII), usado en las rutas del webhook. Sin cambiar esperados; un test que lo pruebe (error inesperado → 500, no se cuelga).
- **Deuda registrada:** `webhookWorker.readPayload` repite la lógica de los lectores de `utils/`; se corrige cuando se toque el worker.
- **Bordes del payload (decisión WD, 2026-12-02: "apruebo, háganlo"):**
  (a) `statuses` que no es lista ni texto (p. ej. `{length:1}`) → se ignoran y el mensaje del cliente **sí** se encola (antes fallaba y se perdía). Se fija con test.
  (b) `id` del mensaje o `phone_number_id` que llegan como número → **se convierten a texto** (no se descartan), para conservar la idempotencia por `messageId`. Se fija con test.
  (c) `entry`/`changes`/`messages` como objeto con clave `"0"` en vez de lista → se ignoran. Se fija con test.
  **Token de verificación (GET):** comparación en tiempo constante (`crypto.timingSafeEqual`, tolerante a longitudes distintas) en una función de `utils/` con `*Input`.
- **Deuda registrada:** `errorHandler` no revisa `res.headersSent`.
- **Precisiones (Arquitecto, 2026-12-02, a partir del Revisor):** (1) ya existe un `timingSafeEqual` privado en `middleware/verifyMetaSignature.ts:8` → se **mueve a `utils/`** y lo reutilizan la firma HMAC y la verificación del token (no se crea otro); `verifyMetaSignature.ts` entra a E1b (hoy lint 0). (2) `from` numérico: **misma regla que (b)**, se convierte a texto y el mensaje se encola (criterio de WD en (b): no perder mensajes). Un `from` **ausente** sigue sin encolarse (rareza 2).

**Decisiones WD (2026-12-03):**
- **`from` numérico (precisión 2): ✅ aprobado** (mismo criterio que (b)): se convierte a texto y el mensaje se encola. El comentario de `readInboundEnvelope` queda correcto.
- **E2 — type guards del panel:** opción (a), cuentan como contrato del lenguaje con las condiciones escritas en CLAUDE.md §2/§25 (validar frontera, una validación con TSDoc, revisar todos los campos). Aplica también a los de `lib/credit.ts` y `lib/paymentProof.ts`.
- **E2 — mensajes de error del panel:** se muestran limpios (solo el texto del servidor, p. ej. "Esa palabra ya existe en el catálogo", sin `{"message":…}`) en las pantallas que pasan por `lib/` (ver "Alcance de R1" más abajo), usando una sola función de `lib/` (`readApiErrorMessage`).
- **E2 — textos de la pantalla Campañas: ✅ aprobados** como están (título, subtítulo, campo, tabla, aviso vacío y los 5 mensajes de validación + 3 de error general).
- **Alcance de R1 (WD, 2026-12-03: "vamos con A y anotamos como deuda"):** los mensajes de error limpios aplican a todo lo que pasa por `client/src/lib/` (`readApiResponse` → `readApiErrorMessage`): Créditos, Comprobantes y Campañas. **Deuda registrada:** 6 pantallas viejas siguen leyendo el error crudo con `await res.text()` — `StatsPanel.tsx:46`, `BulkBroadcastPanel.tsx:77,101`, `ChatWindow.tsx:186,227,283`, `PilotoPanel.tsx:33`, `PilotoTemplateModal.tsx:41` (y `WeeklyTipAdminPanel.tsx`, que se borra en la tarea 1). Cada una se corrige completa cuando una tarea la toque.

## E3 — alcance final (✅ WD, 2026-12-03: "sí me gusta… mándalo")
- **Corrección del Arquitecto:** `Sidebar.tsx` **no** se toca (solo muestra la lista de chats y cerrar sesión; los accesos a pantallas son botones flotantes en `App.tsx`). Deuda registrada: `Sidebar.tsx` (función de 99 líneas, `interface`, 2 `as`, 3 regex en el componente, formateadores privados).
- **`App.tsx` completo:** tabla de pantallas en `client/src/lib/routes.ts` (types en `client/src/types/routes.types.ts`) de la que salen las pantallas y el menú; hooks `useNavigation`, `useSessionTimeout` (15 min de inactividad / 8 h de sesión, igual que hoy), `useLogin` (guard en lugar del `as` del token); componentes `LoginForm`, `AdminScreen`, menú de pantallas. Mismas rutas, títulos, tiempos y mensajes.
- **Nueva pantalla en el menú:** `/campaigns`, ícono 📢, texto "Campañas".
- **UX nueva del menú (WD):** se quitan los 6 botones flotantes apilados. En su lugar, **un solo botón de menú (☰)** en la misma esquina; al tocarlo se abre una lista con **todas** las pantallas (ícono + nombre), la pantalla actual marcada; al elegir una se navega y el menú se cierra; se cierra también con clic fuera o con Esc. Accesible: `aria-label`, `aria-expanded`, navegable con teclado. Se generan desde la misma tabla de rutas. Se eliminan las clases `.floating-*-button` que ya no se usan.
- **Prueba manual de WD antes del deploy:** abrir el menú ☰ y entrar a cada pantalla, incluida Campañas; cerrar el menú con clic fuera y con Esc; iniciar sesión, cerrar sesión, y que la sesión expire por inactividad.
- **E3 — decisiones WD (2026-12-03: "apruebo la a y los textos"):**
  - **B2, opción (a):** `onNavigate` / `navigate` es contrato con nombre del panel, `(path: PanelPath) => void` (escrito en CLAUDE.md §25). La ruta siempre como `PanelPath` (B1), nunca `string` suelto. Las pantallas viejas no se tocan.
  - **Textos del menú ☰ aprobados:** opción "💬 Chats"; `aria-label` "Abrir menú de pantallas" / "Cerrar menú de pantallas"; `title` "Menú"; `aria-label` de la lista "Pantallas del panel".
  - Nadie probó el menú ☰ en navegador: queda en la prueba manual de WD antes del deploy.
