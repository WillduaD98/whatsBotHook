# Spec 02 · Fase 1a — Inventario de comportamientos de `processIncomingMessage`

**Autor:** Tests (2026-11-11). **Fuente:** `server/src/controllers/webhookController.ts` (líneas tal como están hoy en el working tree) y lo que llama directamente. Sin código todavía.
**Para qué:** que la Fase 1b fije con tests **qué hace hoy** cada rama antes de moverla (Fase 2). Lo que aquí se marca como "rareza" se **caracteriza tal cual** (el test fija el comportamiento actual); arreglarlo es decisión de WD aparte.

---

## 1. Cómo decide (resumen en simple)

Cada WhatsApp que llega pasa por una **escalera de preguntas en orden**; la **primera** que contesta "sí" atiende el mensaje y las demás ya no se revisan. Por eso el **orden** es parte del comportamiento y los tests tienen que fijarlo (p.ej. un botón de plantilla del piloto se atiende aunque la conversación esté con un asesor).

Antes de la escalera, la función **prepara** el mensaje (texto, botón tocado, foto/documento descargado), **asegura la conversación** en BD y **guarda el mensaje entrante**.

---

## 2. Preparación (siempre corre, salvo ubicación)

| # | Condición | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| P0 | `msg.type === "location"` con `msg.location` | Llama `handleLocationFlow({ waId, lat, lon, messageId, senderPhoneNumberId })` con lat/lon como `Number`. **No** hace upsert de conversación ni guarda el mensaje entrante (lo hace el flujo, si acaso). Termina. | 151–156 | ❌ |
| P1 | Texto | `text = msg.text.body` con trim; `type = msg.type` o `"text"` si falta. | 159–163 | ❌ |
| P2 | `type === "button"` sin texto (botón de **plantilla**) | `text` = `button.payload` o `button.text`; `interactiveBtnId` = ese texto; `interactiveBtnTitle` = `button.text`. | 167–171 | ❌ |
| P3 | `type === "interactive"` sin texto (botón/lista del **bot**) | `interactiveBtnId` = `button_reply.id` o `list_reply.id`; `interactiveBtnTitle` = su `title`; `text` = el **título** (o el id si no hay título). | 172–177 | ❌ |
| P4 | `type === "image"` con `msg.image` | `caption` → pasa a ser `text`. Pide URL a Meta (`getMediaUrl(image.id)`); si hay URL, descarga con `downloadMedia(url, "<waId>-<Date.now()>-<imageId>.<ext>")`, `ext` = parte del MIME después de `/` o `jpg`. Si descarga, `mediaUrl` = `/uploads/<archivo>`. Sin URL, o si falla, **sigue sin mediaUrl** (no truena). | 179–205 | ❌ |
| P5 | `type === "document"` con `msg.document` | `caption` = nombre original; si no hay texto, `text` = nombre original. Si hay `document.id`: URL + descarga como P4; `ext` = extensión del nombre, si no la del MIME, si no `bin`, en minúsculas y solo `[a-z0-9]`. Falla → sigue sin mediaUrl. | 207–241 | ❌ |
| P6 | Siempre (tras P1–P5) | `upsertConversation(waId)` → `conv` (de ahí salen `stage` [default `"start"`], `lastIntent`, `slots`, `subscriptionOfferPending`). | 247, 269–270 | ❌ |
| P7 | Siempre | `saveIncomingMessage({ waId, text, type, messageId?, mediaUrl?, mimeType?, caption? })`. Si fue botón (`button`/`interactive`) con id, el texto guardado es `"Botón: <título>"` y, si el título ≠ id, `"Botón: <título> (<id>)"`. **Si guardar falla (p.ej. messageId duplicado), sigue** con el resto del flujo. | 250–266 | ❌ |
| P8 | Siempre | Derivados del texto: `menuCandidate` (minúsculas, sin acentos); `exitCandidate` (solo `[a-z0-9]`, `z→s`, `v→b`, letras repetidas a 1); `wantsUnsubscribe` (`exitCandidate` contiene `baja`, `nosuscrib/p`, `desuscrib/p` o `sinsuscrib/p`); `wantsSubscribe` (no baja y contiene `suscrib`, `suscrip` o `subscrib`); `acceptedPrivacy` = interactive con id `PV_ACEPTO`. | 271, 312–331 | ❌ |

**Menú principal (`sendMainMenu`, se usa en muchas ramas, 278–296):** `updateConversationState(waId, { stage: "start", lastIntent: "SALUDO", slots: {}, subscriptionOfferPending: false })` → `sendButtons` con "Hola 👋 Soy el asistente de *TandaYa*…" y botones `[MENU_PRE "Pre-solicitud ✅"]` (**solo si** `PRE_SOLICITUD_ENABLED`), `MENU_FAQ "Tengo dudas 📌"`, `CLIENTE_SOY` → `saveOutgoingMessage` tipo `interactive` con el texto `"<cuerpo>\n\nOpciones: a | b | c"` y el `messageId` que devolvió Meta. ❌ sin test.

---

## 3. La escalera (orden real; la primera que aplica termina)

| # | Condición de entrada | Efecto observable | Líneas | ¿Test? |
|---|---|---|---|---|
| E1 | interactive `PV_REGRESAR` | `sendText` "Has salido de Pre-Solicitud. Volvemos al menú principal." + `saveOutgoingMessage` + **menú principal**. | 298–304 | ❌ |
| E2 | Botón "recibir consejo" (`weeklyTipActionFromMessage`: button payload/texto o interactive id/título que, normalizado, contenga `recibir consejo`) | `sendActiveWeeklyTipImages(waId, phoneNumberId)`. | 306–310 | ❌ (ni el mapper `weeklyTipActionFromMessage` tiene test) |
| E3 | Botón de pago del piloto (`pilotoPagoBotonFromMessage`: botón de plantilla por su texto, o interactive `🧾 Mandar comprobante`) — **aunque esté con asesor o a medio flujo** | `handlePilotoPagoBoton({ waId, boton, slots, senderPhoneNumberId })`. | 343–347 | 🟡 el mapper sí (`pilotoBoton.mapper.test.ts`); la rama no |
| E4 | Botón de plantilla "¿Para qué sirve mi racha?" (`esBotonRacha`) | `explicarRacha(waId, { senderPhoneNumberId })`. | 348–351 | 🟡 mapper sí; rama no |
| E5 | Foto/PDF **descargado** (`mediaUrl`) y `esComprobanteAutomatico` (no en `PRE_SOLICITUD*` ni en `CLIENTE_STAGE_COMPROBANTE_PENDIENTE`) | `recibirComprobanteLigado({ waId, type, mediaUrl, mimeType, slots, senderPhoneNumberId })`. **Solo termina si devuelve `true`** (cliente ligado); si devuelve `false`, **sigue bajando** la escalera. | 353–358 | 🟡 mapper sí; rama no |
| E6 | Botón del gancho de renovación (plantilla) | `enterRenovacion(waId, { entrada: "PLANTILLA", slots, senderPhoneNumberId })`. | 359–363 | 🟡 mapper sí; rama no |
| E7 | `stage === "ASESOR"` | `handleAsesorFlow({ waId, text, interactiveBtnId, wantsUnsubscribe, wantsSubscribe, unsubscribeReply, exitCandidate, senderPhoneNumberId })` → `goToMainMenu` → **menú principal**; `goToFaqMenu` → `sendFaqMenu(waId, 1, …)`; `handled` → termina; si nada, **sigue bajando**. | 369–391 | ❌ |
| E8 | interactive `NAV_MENU` | **Menú principal**. | 393–396 | ❌ |
| E9 | interactive `NAV_FAQ` | `sendFaqMenu(waId, 1, …)`. | 397–400 | ❌ |
| E10 | interactive `CLIENTE_SOY` | `enterClienteMenu(waId, …)`. | 403–406 | ❌ |
| E11 | Texto (type `text`) que compactado es exactamente `renovar` | `enterRenovacion(waId, { entrada: "TEXTO", … })`. Va **después** de ASESOR: con asesor, escribir "renovar" lo ve el asesor. | 409–412 | 🟡 mapper sí; rama no |
| E12 | `stage` empieza con `RENOVACION:` | `handleRenovacionFlow({ waId, stage, type, text, interactiveBtnId, slots, senderPhoneNumberId })` → `goToMainMenu` / `handled` / sigue. | 413–430 | ❌ |
| E13 | `stage` empieza con `CLIENTE:` | `handleClienteFlow({ …, mediaUrl, mimeType })` → `goToMainMenu` / `handled` / sigue. | 432–451 | ❌ |
| E14 | `stage` empieza con `FAQ_MENU` | `handleFaqFlow({ waId, stage, type, interactiveBtnId, senderPhoneNumberId })` → `handled` / sigue. | 453–464 | ❌ |
| E15 | Fuera de `ENGAGE*`/`PRE_SOLICITUD*`, **no** interactive y `isClienteText(text)` (contiene la palabra `cliente`) | `enterClienteMenu`. | 466–470 | 🟡 `isClienteText` sí (`router.service.test.ts`); rama no |
| E16 | Igual fuera de esos flujos y `exitCandidate` contiene `retomar` | `sendText` "🙌 ¡Claro! Vamos a retomarlo.…" + guardar; `sendButtons` "Selecciona:" con `[NAV_MENU "Menú", (MENU_PRE si la bandera)]` + guardar como `interactive`. | 471–491 | ❌ |
| E17 | Igual fuera, y `exitCandidate === "0"` o contiene `regres` | **Menú principal**. | 492–495 | ❌ |
| E18 | Igual fuera, y `menuCandidate === "menu"` ("Menú", "MENU") | **Menú principal**. | 496–499 | ❌ |
| E19 | `wantsUnsubscribe` (en cualquier stage que haya llegado hasta aquí) | `updateConversationState({ subscriptionStatus: "NO_SUSCRITO", subscriptionOfferPending: false })` + `sendText` "✅ *Listo*… *NO SUSCRITO*…" + guardar. | 502–507 | ❌ |
| E20 | `conv.subscriptionOfferPending` y `wantsSubscribe` | estado `SUSCRITO`, oferta apagada, `stage: "start"`, `lastIntent: "SALUDO"` + `sendText` "…suscrito… te avisaremos cuando tengamos cobertura." + guardar + **menú principal**. | 508–516 | ❌ |
| E21 | `conv.subscriptionOfferPending` y el texto compacto es `no` | oferta apagada, `stage: "start"`, `lastIntent: "SALUDO"` + **menú principal** (sin texto extra). Con oferta pendiente y **otro** texto: sigue bajando. | 518–522 | ❌ |
| E22 | **Sin** oferta pendiente y `wantsSubscribe` | estado `SUSCRITO`, oferta apagada + `sendText` "✅ Listo. Quedaste suscrito para recibir consejos semanales por WhatsApp." + guardar (sin menú, sin cambiar stage). | 523–529 | ❌ |
| E23 | interactive `MENU_FAQ` | `sendFaqMenu(waId, 1, …)`. | 532–535 | ❌ |
| E24 | interactive `MENU_PRE` | Fuerza la intención `PRE_SOLICITUD` (ver E31). No termina aquí. | 536–538 | ❌ |
| E25 | Fuera de `ENGAGE*`/`PRE_SOLICITUD*`, no interactive, texto compacto **solo dígitos** ("1", "8000") | `sendText` "Para avanzar, usa los botones del menú." + guardar + **menú principal**. (Por eso los atajos "1".."6" de `detectIntent` **no** se usan desde aquí.) | 540–547 | ❌ |
| E26 | Fuera de esos flujos, texto que empieza con la palabra `solo` y largo > 4 | Igual que E25. | 548–554 | ❌ |
| E27 | Texto en mayúsculas igual a `APLICO`, o que contiene `INFORMACIÓN`/`INFORMACION`, y no está en `ENGAGE*` | `enterEngageFlow(waId, { slots, … })`. | 558–562 | ❌ |
| E28 | `stage` empieza con `ENGAGE` | `handleEngageFlow({ waId, stage, text, interactiveBtnId, slots, … })` → `goToMainMenu` / `handled` / sigue. | 565–581 | ❌ |
| E29 | `intent` (= forzada de E24, si no `detectIntent(text)`) es `ASESOR` y no está en `PRE_SOLICITUD*` | `enterAsesor(waId, …)`. | 586–592 | 🟡 `detectIntent` sí; rama no |
| E30 | `stage` empieza con `PRE_SOLICITUD`, **o** `lastIntent === "PRE_SOLICITUD"` | Si el stage **no** es `PRE_SOLICITUD*` → `enterPreSolicitud(waId, { slots, … })` y termina. Si sí → `handlePreSolicitudFlow({ waId, stage, text, interactiveBtnId, acceptedPrivacy, type, documentMimeType, slots, … })` → `goToMainMenu` / `handled` / sigue. | 583, 595–618 | ❌ |
| E31 | `intent === "PRE_SOLICITUD"` y no está en `PRE_SOLICITUD*` | `enterPreSolicitud`. | 624–627 | ❌ |
| E32 | `intent === "SALUDO"` | **Menú principal**. | 629–632 | ❌ |
| E33 | `intent === "FAQ_MENU"` | `sendFaqMenu(waId, 1, …)`. | 633–636 | ❌ |
| E34 | `intent === "UNKNOWN"` fuera de `ENGAGE*`/`PRE_SOLICITUD*` | `sendText` "Ups, no te entendí del todo…" + guardar + **menú principal**. | 638–644 | ❌ |
| E35 | Cualquier otra intención (REQUISITOS, MONTOS_PLAZOS, …; o UNKNOWN dentro de ENGAGE/PRE_SOLICITUD que no atendió su flujo) | `sendText(buildReply(intent))` + guardar + `updateConversationState({ lastIntent: intent })` (**no** cambia el stage). Fuera de `ENGAGE*`/`PRE_SOLICITUD*`, además `sendButtons` "¿Qué quieres hacer ahora?" con `[(MENU_PRE si la bandera), MENU_FAQ "Preguntas 📌", NAV_MENU "Menú"]` + guardar como `interactive`. | 646–673 | 🟡 `buildReply` sí; rama no |

**Fallos:** si un colaborador lanza (Meta, BD, un flujo), la excepción **sube** fuera de `processIncomingMessage` (salvo P4/P5 y P7, que la tragan). Quien la atrapa es el worker (`webhookWorker.service.ts:44`): suma un intento y reintenta. Test sugerido: la promesa se rechaza (no se traga). ❌

---

## 4. Lo que ya tiene test hoy

| Archivo | Qué cubre | Qué **no** cubre |
|---|---|---|
| `app.webhook.test.ts` | Firma HMAC y challenge GET de `/webhook` (con `handleWebhookPost` aislado). | Nada de `processIncomingMessage` ni del encolado. |
| `router.service.test.ts` | `normalizeText`, `isClienteText`, `detectIntent`, `buildReply` (puros). | El uso que hace la escalera (orden, E25 que tapa los atajos numéricos). |
| `pilotoBoton.mapper.test.ts` | `pilotoPagoBotonFromMessage`, `renovacionEntradaFromMessage`, `esBotonRacha`, `esComprobanteAutomatico`. | Que la escalera los consulte **antes** de ASESOR y en ese orden. |
| — | — | `weeklyTipActionFromMessage`, `sendMainMenu`, P0–P8, todas las ramas E1–E35, ningún flujo (`flows/*`) tiene test. |

**Conclusión:** `processIncomingMessage` hoy tiene **0 tests directos**; solo sus piezas puras están probadas.

---

## 5. Rarezas que el test va a fijar tal cual (para que WD decida si se corrigen después)

1. **"trabaja"/"trabajar" da de baja (E19).** `exitCandidate` busca `baja` como **pedazo** de la palabra: "Mi esposo trabaja aquí" o "quiero trabajar" contiene `baja` → el cliente queda **NO SUSCRITO**. Igual "Navaja" (`v→b`). Probable error real.
2. **"no soy cliente" abre el menú de cliente (E15)**: `isClienteText` solo busca la palabra `cliente`.
3. **Cualquier texto con `regres` manda al menú (E17)**: "me regresaron el pago" → menú principal.
4. **Un número escrito ("1", "8000") fuera de ENGAGE/PRE_SOLICITUD siempre recibe "usa los botones"** (E25). *Corrección (Tests, Fase 1b):* `detectIntent` tampoco tiene atajos "1".."6" (su test fija que caen en `UNKNOWN`), así que no se pierde ningún atajo; solo se fija la respuesta de E25.
7. **E33 (intención `FAQ_MENU`) es inalcanzable** *(agregado en Fase 1b)*: `detectIntent` nunca devuelve `FAQ_MENU` y la intención forzada solo puede ser `PRE_SOLICITUD`. No lleva test; se puede borrar en la Fase 2.
5. **Ubicación (P0) no guarda el mensaje entrante ni hace upsert** aquí (depende de `handleLocationFlow`).
6. **El texto del botón interactivo es su título** (P3): títulos con palabras como "suscrib"/"cliente" pasan por las reglas de texto (hoy ningún botón propio las contiene; si se agrega uno, cambia el ruteo).

---

## 6. Propuesta de colaboradores a aislar (Fase 1b)

**Pieza bajo prueba (real, sin mock):** `processIncomingMessage` completa, con su `sendMainMenu`, `formatInteractive` y derivados de texto (P8). **Puros reales:** `normalizeTo`, `detectIntent`, `isClienteText`, `buildReply`, `weeklyTipActionFromMessage`, los 4 del `pilotoBoton.mapper` (ya probados; dejarlos reales es lo que fija el orden real).

**Se aíslan (frontera, se observa con qué se les llama):**
| Colaborador | Por qué | Cómo |
|---|---|---|
| `services/whatsapp.service.js` (`sendText`, `sendButtons`) | Meta (red, token). | `vi.mock` + `importOriginal`, como en broadcast; `sendButtons` responde `{ messages: [{ id }] }` para fijar el `messageId` guardado. `CLIENTE_SOY_BUTTON` se deja real. |
| `services/media.service.js` (`getMediaUrl`, `downloadMedia`) | Meta + disco (ya probados aparte en F6). | `vi.mock`; casos: URL ok + descarga ok, sin URL, descarga `null`, que lance. `Date.now` con `vi.setSystemTime` para fijar el nombre del archivo. |
| `services/context.service.js` (`upsertConversation`, `saveIncomingMessage`, `saveOutgoingMessage`, `updateConversationState`) | BD (no hay `mongodb-memory-server`). | `vi.mock`; `upsertConversation` devuelve la conversación del caso (`stage`, `lastIntent`, `slots`, `subscriptionOfferPending`); `saveIncomingMessage` puede lanzar para P7. |
| `flows/*` (location, weeklyTip `sendActiveWeeklyTipImages`, pilotoPago, pilotoRacha, renovacion, asesor, cliente, faq, engage, preSolicitud) | Cada flujo es su **propia pieza** (con BD y Meta dentro); aquí lo observable es **cuál se invoca, con qué argumentos, y qué hace la escalera con su resultado** (`handled` / `goToMainMenu` / `goToFaqMenu` / `false` en E5). | `vi.mock` de cada módulo **conservando** los exports puros (`weeklyTipActionFromMessage`, `CLIENTE_STAGE_COMPROBANTE_PENDIENTE`) vía `importOriginal`. Probar los flujos por dentro = tareas aparte. |
| `config/env` `PRE_SOLICITUD_ENABLED` | Cambia los botones de 3 menús. | `vi.stubEnv` + `vi.resetModules()` + import dinámico (se evalúa al importar), como en `app.webhook.test.ts`; casos con `"0"` y sin variable. dotenv neutralizado. |

**Llamada directa:** se llama `processIncomingMessage({ waId, messageId, msg, inboundPhoneNumberId })` con `msg` armado como lo manda Meta (fixtures por tipo: text, button, interactive button_reply/list_reply, image, document, location). Sin HTTP: la entrada real es el worker, no una ruta.

**Tamaño estimado:** ~45–55 tests (P0–P8 + E1–E35 + fallos + bandera), en 2–3 archivos ≤300 líneas por tema (preparación/media · escalera de botones y stages · texto libre e intenciones).

**Decisión que necesito del Arquitecto/WD antes de 1b:** ¿se aprueba aislar los `flows/*` (recomendado: la Fase 2 mueve la escalera, no los flujos) o se quiere que algún flujo corra real?
