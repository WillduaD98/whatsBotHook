# spec-09 — Todos los límites numéricos en un solo archivo por lado

**Estado:** EN PAUSA → deuda (WD, 2026-12-03: "dejemos de mamadas y sigamos con la tarea principal por favor, esto lo dejamos como deuda de momento"). Login fuera (deuda). WD detuvo al Implementador ("vamos a seguir con el flujo, esto… lo dejamos como deuda"). Revisor confirmó: **cero cambios de producción**; solo quedan los tests de caracterización de Tests (1602/1602 verdes, revisados sin hallazgos), que se quedan como están.
**Origen:** WD, 2026-12-03: "quiero dejar esos limites en un solo file organizado y sea la regla universal, una sola fuente de verdad" y "me parece bien lo que propones". Regla dura ya escrita en CLAUDE.md §4 (incluida la aclaración de tests: esperado literal; el archivo de límites solo arma la entrada de los bordes).

## Objetivo
Mover cada límite numérico del código a:
- **Servidor:** `server/src/shared/limits.constants.ts`
- **Panel:** `client/src/lib/limits.ts`

Cada límite es una constante `export const` con nombre en inglés (`MAX_…`, `…_TIMEOUT_MS`, `…_BYTES`), **TSDoc** de para qué sirve y el **mismo valor de hoy**. **Cero cambios de comportamiento:** ningún número cambia.

## Qué cuenta como límite (propuesta, decide WD)
**Sí:** tamaño de texto, de archivo o de body; cantidad de elementos o archivos; tamaño de página; intentos; redirecciones; tiempos de espera (timeouts), expiración de sesión y token; ventanas y topes de rate-limit; intervalos de consulta del panel.
**No (no son límites, son parámetros de un cálculo):** `geo.service.ts` `MIN_LAT_SPAN`/`MIN_LON_SPAN`; `coverage.service.ts` ventana de palabras (`6`); `logger.ts` `MIN_PHONE_LIKE_NUMBER` (regla para tapar teléfonos en logs); listas de valores (`PAYMENT_REMINDER_KINDS`, etc.).

## Inventario del servidor (grep del Arquitecto, 2026-12-03)
| Archivo | Límite(s) | Estado del archivo |
|---|---|---|
| `shared/pagination.constants.ts` | `LIST_DEFAULT_PAGE`, `LIST_DEFAULT_PAGE_SIZE`, `LIST_MAX_PAGE_SIZE` | se vacía de límites; importadores: `utils/pagination.ts` + los que use |
| `shared/cliente.constants.ts` | `CLIENTE_ATTEMPTS_BEFORE_CONTACT`, `CLIENTE_MAX_ATTEMPTS` | importadores: `flows/cliente.flow.ts`, `mappers/clienteMessages.mapper.ts` |
| `shared/pilotoTemplates.constants.ts` | `BENEFICIO_MAX_CARACTERES`, `GANCHO_IMAGEN_MAX_BYTES` | importadores: `mappers/pilotoTemplate.mapper.ts`, `routes/api/uploads.ts` |
| `shared/campaign.constants.ts` | `CAMPAIGN_KEYWORD_MIN_LENGTH`, `CAMPAIGN_KEYWORD_MAX_LENGTH`, `CAMPAIGN_KEYWORD_CACHE_TTL_MS` | importador: `mappers/campaignKeyword.mapper.ts` |
| `schemas/common.schema.ts` | `MAX_WAID_LENGTH` | lint 0 |
| `schemas/panelMessage.schema.ts`, `conversationPatch.schema.ts`, `paymentReminder.schema.ts`, `renovacionCita.schema.ts`, `whatsappSendResponse.schema.ts` (incl. `.max(10)` suelto) | topes de Zod | nuevos de spec-08 |
| `routes/api/uploads.ts` | video 16 MB, CSV 5 MB, `files: 1` | tocado en spec-08 |
| `utils/upload.ts`, `utils/mediaPath.ts`, `utils/fileSignature.ts` | largo de nombre de archivo (80, 200), bytes a revisar (8 KB) | lint 0 |
| `services/renovacionCita.service.ts` | 200 citas | tocado en spec-08 |
| `services/media.service.ts` | 5 redirecciones | lint 0 |
| `app.ts` | body `"1mb"` | lint 0; intocable en spec-08 |
| `middleware/rateLimit.ts` | 10 000 / 8 000 llaves en memoria | lint 0 (firma con objeto inline → falta `*Input`) |
| `routes/api/auth.routes.ts`, `messages.routes.ts`, `credits.routes.ts` | ventanas 60 s y topes 5 / 15 / 5 | lint 0 |
| `controllers/authController.ts` | token `"12h"` | 1 error de lint |
| `services/scheduler.service.ts` | cada 5 minutos | **se borra** (decisión 3) |
| `services/whatsapp.service.ts` | 14 timeouts (10 s y 20 s) | **fuera** (decisión 2) |
| `scripts/debug-messages.ts` | `.limit(5)` | script de desarrollo |

## Inventario del panel
| Archivo | Límite(s) |
|---|---|
| `lib/session.ts` | inactividad 15 min, sesión 8 h, revisión cada 10 s, escritura de actividad 5 s |
| `components/sidebar/useConversations.ts`, `components/chat/useChatMessages.ts` | consulta cada 5 s / 3 s (`CONVERSATIONS_POLL_MS`, `MESSAGES_POLL_MS`) |
| `lib/pilotoTemplates.ts` | `BENEFICIO_MAX` 60 |
| `lib/media.ts` | nombre de archivo 200 |

## Decisiones que necesita WD
1. **Qué cuenta como límite:** la lista de "sí / no" de arriba. *Recomendación:* aprobarla.
2. **`whatsapp.service.ts`** (657 líneas, 38 errores): tocarlo obliga a corregirlo completo (ya está en la deuda como archivo a rehacer). *Recomendación:* **no entra en spec-09**; sus 14 timeouts se mueven cuando su tarea propia lo rehaga. Lo mismo para `scripts/debug-messages.ts` (no es código de la app).
3. **`scheduler.service.ts` (5 errores) y `authController.ts` (1 error):** entran completos (son chicos). *Recomendación:* sí.
4. **Constantes que ya viven en `shared/*.constants.ts`:** se mueven a `limits.constants.ts` y sus importadores cambian el import. *Recomendación:* sí (una sola fuente).
5. **Orden:** servidor primero con tests, después panel. Sin cambios visibles; el panel no tiene tests automáticos → prueba manual corta de WD (login, chats, citas, subir archivo).

## Decisiones de WD (2026-12-03: "1.- correcto, tal cual lo dijiste. 2.- dejarlo fuera. 3.- … el de inicio de sesion entra. 4.- los movemos tambien, 5.- de acuerdo")
1. Qué cuenta como límite: **la lista "sí / no" tal cual**.
2. `whatsapp.service.ts` y `scripts/debug-messages.ts`: **fuera** de spec-09 (deuda).
3. `authController.ts`: **entra completo**. `scheduler.service.ts`: **se borra** (WD, 2026-12-03: "la pre-solicitud es lo que estamos cambiando… no me importa borrarlo ya"). El Arquitecto le avisó que estaba activo (`index.ts:20`, recordatorio a los 5 min en `PRE_SOLICITUD`/`ENGAGE` + waId en logs); WD acepta que el recordatorio deja de mandarse.
   - Se borra `services/scheduler.service.ts` y se quita su import y llamada en `src/index.ts` (37 líneas; entra completo).
   - **No se toca:** el campo `followUpLevel` de `Conversation` ni su reinicio en `context.service.ts` (los datos no se borran, igual que spec-08 decisión 5; deuda: campo sin uso). `node-cron` **se queda** (lo usa `webhookWorker.service.ts`).
   - Cambio de comportamiento declarado: ya no sale el recordatorio automático de pre-solicitud ni el de primer contacto.
4. Constantes de `shared/*.constants.ts`: **se mueven** a `limits.constants.ts`.
5. Orden: **servidor con tests → panel → prueba manual corta de WD**.

## Decisiones de WD sobre la cascada (2026-12-03: "opcion c.-, c, zod.")
- **Fuera de spec-09 (opción c), como `whatsapp.service`:** los números de (1) `shared/pilotoTemplates.constants.ts` (`BENEFICIO_MAX_CARACTERES`, `GANCHO_IMAGEN_MAX_BYTES`) y su cascada (`pilotoTemplate.mapper`, `pilotoBoton.mapper`, `ganchoImagen.service`, `pilotoRequest.mapper`, `pilotoTemplates.service`, `piloto.controller`, `piloto.types`); (2) `mappers/pilotoTemplate.mapper.ts`; (3) `services/media.service.ts` (5 redirecciones) y su cascada (`incomingMedia.service`); (4) `utils/mediaPath.ts` (200) y `utils/fileSignature.ts` (8 KB) y su cascada (`media.controller`). **Sin diff** en todos ellos. Se mueven cuando su tarea propia toque esos archivos (deuda en estado-actual). Sin excepción a la regla de archivo completo: simplemente no se tocan.
- **Grupo A (sin cascada; lista exacta del Implementador, 2026-12-03):** `shared/pagination.constants.ts`, `utils/pagination.ts`, `shared/cliente.constants.ts`, `mappers/clienteMessages.mapper.ts`, `flows/cliente.flow.ts`, `shared/campaign.constants.ts`, `mappers/campaignKeyword.mapper.ts`, `schemas/common.schema.ts`, `schemas/panelMessage.schema.ts`, `schemas/conversationPatch.schema.ts`, `schemas/paymentReminder.schema.ts`, `schemas/renovacionCita.schema.ts`, `schemas/whatsappSendResponse.schema.ts`, `routes/api/uploads.ts`, `utils/upload.ts`, `services/renovacionCita.service.ts`, `routes/api/auth.routes.ts`, `routes/api/messages.routes.ts`, `routes/api/credits.routes.ts`. **Nuevos:** `shared/limits.constants.ts`, `schemas/auth.schema.ts`. **Borrado:** `services/scheduler.service.ts`. **Panel:** `client/src/lib/limits.ts` (nuevo), `lib/session.ts`, `components/sidebar/useConversations.ts`, `components/chat/useChatMessages.ts`, `lib/pilotoTemplates.ts`, `lib/media.ts` (cascada del panel: el Implementador la reporta antes de editar). Cualquier archivo fuera de esta lista + los de "Entran completos" + tests → hallazgo, salvo que se traiga a WD.
- **Entran completos:** `index.ts` (sin el scheduler), `app.ts` (body `"1mb"`), `middleware/rateLimit.ts` (`*Input` con nombre en `types/`, `Bucket` fuera del middleware, topes 10 000/8 000 al archivo de límites) y `controllers/authController.ts`.
- **Login con Zod:** el body del login (`username`, `password`, largo 1–256) se lee con un schema en `server/src/schemas/auth.schema.ts` (reglas de uso de Zod de spec-08: `safeParse`, sin exponer errores ni valores, type `z.output` en `types/`). El 256 va a `limits.constants.ts`. **Mismas respuestas que hoy** (código y texto) en cada caso; Tests las caracteriza **antes**. Handler delgado (§7); el `console.error` pasa al logger sin datos del usuario (§22). Cualquier borde que cambie se trae a WD antes de fijarlo.

## Decisiones de WD sobre el panel y rarezas (2026-12-03: "sí, va así. pero no hagamos estos cambios todavia")
- **Panel:** entra `components/app/useSessionTimeout.ts` (solo cambia el import). **Fuera, sin diff:** `lib/media.ts` (su 200 se mueve junto con `utils/mediaPath.ts`) y `lib/pilotoTemplates.ts` + `PilotoTemplateParts.tsx` (`BENEFICIO_MAX` se mueve junto con `BENEFICIO_MAX_CARACTERES` del servidor).
- **Rarezas de Tests — fijadas tal cual, NO se cambian todavía (deuda):** (a) messages y credits comparten el contador de rate-limit (llave = solo IP); (b) body > 1 MB o texto suelto → 500 en vez de 413/400 (`errorHandler` no reconoce el error del lector de JSON); (c) login con espacios en el usuario → el token lleva el usuario sin recortar. La migración del login a Zod **mantiene (c) tal cual hoy**.

## Reglas de ejecución
- Archivo tocado = archivo completo (`*Input`, TSDoc, types con nombre, regex en `utils/`). Si un archivo arrastra más de lo listado, el Implementador **se detiene y avisa** antes de seguir.
- Tests (CLAUDE.md §4): esperado **literal**; el archivo de límites se importa solo para armar la entrada de los bordes. Antes del cambio, tests de caracterización de los límites que hoy no tienen test (los tope de rate-limit, body 1 MB, redirecciones, tamaños de upload) — fijados con el valor literal de hoy.
- **Librerías evaluadas:** ninguna; son constantes, no hay pieza genérica que construir.
- Superficie (§23): no se abre ni cambia ninguna ruta; las protecciones quedan iguales.
- Cierre: PASA único del Revisor; WD revisa en VS Code.
