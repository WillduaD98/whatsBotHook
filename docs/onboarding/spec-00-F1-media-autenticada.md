# Spec 00 · F1 — Media de clientes detrás de autenticación

**Estado:** ✅ aprobado (WD, 2026-11-05). Decisiones: **D1 = Opción 1** (fetch + blob) · **D2 = B** (C como tarea aparte posterior) · **D3 = D3.1** (criterio "403 a usuario ajeno" pasa a Fase 4) · **layout plano** · **F6 agregado a spec-00**. Pendiente: quién implementa T2 (client).
**Avance (2026-11-09):** T1, T1b, T2, T2b, T3, T7, T4, T8 y T9 → ✅ PASA del Revisor. **Secuencia T7 → T4 → T8 → T9 cerrada.** Quedan: criterio 3 (prueba manual de WD), T5 (WD, con backup), T6 (índice `mediaUrl`), los 2 puntos del contrato de T8a (WD). R10 → F6. Detalle en "Cierre F1 (2026-11-09)", al final.
**Padre:** `spec-00-seguridad-inicial.md` → F1 (decisión WD: **A + B**). Este spec aterriza la parte **A** (lo que ya está en disco). La **B** (S3 cifrado + URLs firmadas) se aterriza en Fase 0 del onboarding.
**Rúbrica:** `CLAUDE.md` §7, §9, §14, §18, §22, §23, §24.

---

## Objetivo
Que ninguna imagen/documento que manda un cliente por WhatsApp se pueda bajar sin sesión válida del panel, sin romper la media de marketing ni la vista del panel.

## Por qué (lo que encontré en el código, y es peor de lo que decía spec-00)
1. **No son solo comprobantes: es TODA la media entrante.** `services/media.service.ts → downloadMedia` guarda cualquier imagen/documento que manda un cliente en la **raíz** de `public/uploads/` (`<waId>-<timestamp>-<mediaId>.<ext>`). Eso incluye las fotos de **INE** que llegan en el stage `PRE_SOLICITUD:ine` (ver `__tests__/pilotoBoton.mapper.test.ts`). **Hoy hay INE servibles sin auth.**
2. **El panel pinta la media con `<img src>` / `<a href>`** (`client/src/components/ChatWindow.tsx`, `PaymentProofsPanel.tsx`, vía `buildApiUrl`). El navegador **no manda el header `Authorization`** en un `<img src>`. Si solo pongo `requireAuth` en el endpoint, **el panel deja de mostrar imágenes**. Esto es lo que obliga a decidir D1.
3. **No hay noción de "pertenencia" por usuario.** El JWT solo trae `{ sub: username }` (`controllers/authController.ts`), no hay roles ni asignación de conversaciones: cualquier usuario del panel ve todas. El test de spec-00 *"token de otro usuario a recurso ajeno → 403"* **no se puede cumplir hoy** sin inventar un modelo de permisos. Ver D3.
4. `express.static("/uploads")` sirve también subcarpetas de marketing (`broadcast/`, `template/`, `weekly-tip/`, `piloto/`) que WD decidió dejar **públicas**. Hay que separar sin romperlas.

Si no se hace: cualquiera que adivine/obtenga una URL (`waId` = teléfono, timestamp, mediaId; las URLs aparecen en logs, historial del navegador, Referer) baja INE y comprobantes. Viola §18 y §23 hoy, en producción.

---

## D1 — ¿Cómo pide el panel la media protegida? (la decisión grande)

### Opción 1 — Fetch con `Authorization` → blob URL (endpoint autenticado puro)
- Server: `GET /api/media/:filename` con `requireAuth`, responde el binario.
- Client: un componente/hook (`AuthedMedia` / `useAuthedMediaUrl`) hace `fetch` con el token (ya existe el helper que pone `Authorization` en `client/src/types.ts:168`), convierte a `blob:` URL y la pasa a `<img>/<video>/<a>`. Revoca el blob al desmontar.
- ✅ Es exactamente la opción **A** que aprobaste. Cero cripto nueva, cero secreto nuevo. El token nunca va en la URL.
- ✅ Superficie server mínima: una ruta con `requireAuth`, deny-by-default trivial de auditar.
- ❌ Refactor en el client: ~8 lugares en `ChatWindow.tsx` + `PaymentProofsPanel.tsx`. "Abrir en pestaña nueva" deja de ser un `href` directo (se abre el blob o se descarga).
- ❌ Sin caché del navegador entre recargas (se re-baja cada vez). Para el volumen del panel hoy, irrelevante.

### Opción 2 — URL firmada local con expiración (HMAC en query)
- Server: el DTO de mensajes/comprobantes devuelve `mediaUrl` como `/api/media/:filename?exp=…&sig=…` (HMAC con un secreto nuevo, TTL corto p.ej. 10 min). El endpoint valida firma + expiración, no el header.
- ✅ El client casi no cambia: `<img src>` y `<a href>` siguen funcionando.
- ✅ Es el **mismo patrón** que las presigned URLs de S3 (opción B): cuando la media migre a S3, el client ni se entera.
- ❌ Cripto propia (firma, comparación en tiempo constante, rotación de secreto) = más superficie y más que auditar. Nuevo secreto en env.
- ❌ La URL **es** la credencial mientras viva: se filtra en logs de proxy, historial, Referer, screenshots compartidos.
- ❌ Toca los mappers/DTO de cada listado que devuelve `mediaUrl` (mensajes, comprobantes): diff más grande y más repartido.

### Opción 3 — Cookie httpOnly de sesión para media
- Login además setea una cookie; `<img src>` la manda sola.
- ❌ Cambia el modelo de auth (hoy JWT en header) → **obliga a CSRF** (§23), dos mecanismos de sesión en paralelo. No la recomiendo; la pongo porque es lo que mucha gente hace por defecto y quiero que quede descartada con razón.

### Recomendación: **Opción 1**
Es la A que ya aprobaste, sin inventar cripto, y el token nunca viaja en URL. El costo es un componente en el client, acotado y testeable. Cuando llegue S3 (B), el mismo componente puede pedir la presigned URL a un endpoint autenticado — no se tira nada.
**Me haría cambiar a la 2:** si el panel muestra muchas imágenes por pantalla y la re-descarga se nota, o si prefieres no tocar el client ahora.

---

## D2 — ¿Cómo separamos media privada de la pública?

### Opción A — Allowlist de static + endpoint para lo demás (los archivos no se mueven)
- `app.ts`: en vez de `app.use("/uploads", express.static(uploadsPath))`, montar static **solo** para `/uploads/broadcast`, `/uploads/template`, `/uploads/weekly-tip`, `/uploads/piloto`. La raíz de `/uploads/*` → 404.
- ✅ Diff chico, no toca disco ni BD (los `mediaUrl` guardados siguen siendo `/uploads/<file>`).
- ❌ La PII sigue viviendo dentro de `public/`. Un error futuro (otro `express.static`, un nginx mal configurado) la vuelve a exponer.

### Opción B — A + las descargas nuevas van a un directorio privado fuera de `public/`
- Igual que A, y además `downloadMedia` escribe en `server/storage/inbound/` (fuera de `public/`). El endpoint busca en el dir privado y, como **legado**, en la raíz de `public/uploads/`.
- ✅ A partir del deploy, la PII nueva **no puede** servirse como estático aunque alguien se equivoque.
- ❌ Un paso más (T3) y dos ubicaciones mientras viva el legado.

### Opción C — B + migrar los archivos existentes
- Script one-off que mueve lo de la raíz de `public/uploads/` al dir privado (los `mediaUrl` no cambian si el endpoint resuelve por nombre de archivo).
- ✅ Cero PII en `public/` al terminar.
- ❌ Script que toca archivos de producción: requiere backup y que tú lo corras. Más riesgo operativo.

### Recomendación: **B**, y C como tarea aparte cuando B esté estable
Cierra la exposición ya (A) y evita que la PII nueva vuelva a caer en `public/`. La migración (C) es operación sobre producción: la quiero separada y con tu supervisión.

---

## D3 — ¿Qué significa "pertenencia" hoy?
Hoy no hay roles ni dueños de conversaciones (JWT = `{ sub: username }`). Opciones:

- **D3.1 (recomendada) — "autenticado + el archivo existe como media registrada".** El endpoint solo sirve un archivo si hay un `Message` o `PaymentProof` cuyo `mediaUrl` apunta a él. Así no se puede usar el endpoint para leer cualquier archivo del disco. El test "otro usuario → 403" se **reemplaza** por "archivo no registrado → 404" y se deja anotado que **la restricción por rol es Fase 4** (§18 regla 5).
- **D3.2 — Solo autenticado + validación de nombre/ruta.** Más simple (sin query a BD), pero cualquier archivo con nombre válido en el directorio es servible.
- **D3.3 — Introducir roles ya.** Fuera de alcance de F1: es diseño de autorización completo. No lo recomiendo aquí.

**Recomendación: D3.1.** Necesito tu OK explícito para **cambiar el criterio de aceptación de spec-00** (quitar el 403 por usuario ajeno hasta Fase 4).

---

## Tareas (una = un diff chico; orden importa)
| # | Pieza | Archivos | Notas |
|---|---|---|---|
| T1 | Endpoint `GET /api/media/:filename` | `routes/api/media.routes.ts` (nuevo), `controllers/media.controller.ts` (nuevo, delgado §7), función pura de resolución de ruta segura (nuevo, p.ej. `utils/mediaPath.ts`), registro en `routes/api/index.ts` | `requireAuth`. Ver "Reglas del endpoint". |
| T2 | Client: componente de media autenticada | `client/src/components/AuthedMedia.tsx` (nuevo), `ChatWindow.tsx`, `PaymentProofsPanel.tsx` | Solo si D1 = Opción 1. Media de `/uploads/<raíz>` → vía endpoint; marketing sigue directo. |
| T3 | Cerrar static de la raíz | `app.ts` | Allowlist de subcarpetas de marketing. **Va después de T2**, si no, el panel se queda sin imágenes. Quitar también el `altUploadsPath` duplicado o aplicarle la misma allowlist. |
| T4 | Descargas nuevas a dir privado | `services/media.service.ts`, `config/paths.ts` | Solo si D2 = B. `mediaUrl` guardado sigue siendo resolvible por T1. |
| (T5) | Migración de archivos existentes | script en `scripts/` | Solo si D2 = C. Lo corre WD con backup. |

**Types (§1/§2/§4, obligatorio en toda tarea):** todo `type` exportado va en `server/src/types/media.types.ts` (con TSDoc), nunca dentro del service/controller/mapper/util. Los `*Lean` se derivan del modelo (`Pick<InferSchemaType<…>>`). **T1b (corrección, WD 2026-11-05):** T1 dejó `RegisteredMediaLean` en `services/mediaAccess.service.ts` (escrito a mano) y `MediaContentHeaders` en `mappers/mediaContent.mapper.ts` → se mueven a `types/media.types.ts`, el Lean derivado del modelo.

**Ubicación:** el repo hoy no tiene `modules/`; el código existente es plano (`routes/`, `controllers/`, `services/`). Propongo **seguir el layout plano** en F1 por consistencia y dejar la migración a `modules/` para cuando se haga en bloque. Si prefieres que lo nuevo ya nazca en `modules/media/`, dilo.

**Quién implementa:** T1, T3, T4 → `onboarding-infra` (fuera de `modules/onboarding/`, autorizado por spec-00). T2 es client: ningún agente onboarding tiene ese scope — **tú decides quién** (otra sesión o un agente general). Revisión de todo → `onboarding-reviewer`.

## Reglas del endpoint (T1)
- `requireAuth` (deny-by-default, §23). Sin token → 401.
- `:filename` validado contra patrón estricto (`^[A-Za-z0-9._-]+$`, sin `..`, sin `/`); la ruta resuelta se verifica **dentro** del directorio permitido (anti path traversal). Inválido → 404 (no revelar por qué).
- Pertenencia según D3. No registrado → 404.
- Headers: `Content-Type` del `mimeType` guardado (no inferido del nombre), `Content-Disposition: inline`, `Cache-Control: private, no-store`. `nosniff` ya lo pone `app.ts`.
- Errores: 401/404 los produce la ruta/`DomainError`; falla de disco/BD sube como 500 (§9). Nada de `if (err instanceof Error)`.
- Logs: id/filename truncado y resultado; **nunca** el contenido, ni el `waId` completo (es teléfono = PII, §22).

## Tests esperados
- Función pura de resolución de ruta: nombres válidos, `../`, `%2e%2e`, rutas absolutas, nombres vacíos → esperado sale de la regla "solo dentro del dir permitido".
- Endpoint (supertest): sin token → 401; token inválido/expirado → 401; token válido + archivo registrado → 200 con `Content-Type` correcto; token válido + archivo no registrado → 404; traversal → 404.
- `app.ts` (tras T3): `GET /uploads/<archivo-raíz>` → 404; `GET /uploads/broadcast/<x>` → 200.
- Sin mockear la pieza bajo prueba (§13).

## Criterios de aceptación (lo que checa el Revisor)
1. Ningún archivo de la raíz de `uploads/` (comprobantes, INE, cualquier media de cliente) responde sin token.
2. Marketing (`broadcast/`, `template/`, `weekly-tip/`, `piloto/`) sigue accesible sin token.
3. El panel sigue mostrando imágenes de chat y comprobantes (prueba manual de WD).
4. Path traversal imposible (tests).
5. Chequeo de superficie §23: la única ruta nueva (`/api/media/:filename`) nace con `requireAuth`.
6. `tsc --noEmit` limpio; sin `any`/`as` nuevos en lo tocado.

## Hallazgo lateral (NO se arregla en F1, lo anoto para no perderlo)
`media.service.ts` hace `console.error("…", error)` con el error de axios completo. Un error de axios incluye `config.headers.Authorization` → **el `WHATSAPP_TOKEN` puede terminar en logs** (§22, §24). Propongo agregarlo a spec-00 como **F6** después de F1–F4.

---

## Decisiones de WD (2026-11-05)
1. **D1:** ✅ Opción 1 (fetch con `Authorization` → blob URL).
2. **D2:** ✅ B. C (migrar archivos existentes) queda como tarea aparte, con backup, la corre WD.
3. **D3:** ✅ D3.1. Criterio de spec-00 "403 a usuario ajeno" → movido a Fase 4 (roles, §18 regla 5).
4. **Layout:** ✅ plano (`routes/`, `controllers/`, `utils/`).
5. **T2 (client):** ✅ lo implementa el Implementador (`whatsbothook-29`), autorizado por WD fuera de su scope habitual.
6. **F6 (token en logs):** ✅ agregado a spec-00.

## Pendientes post-T1 (WD, 2026-11-05)
- **R2** (`errorHandler.ts:11` loguea `req.path` con `waId` completo en 500) → ✅ dentro de **F6**.
- **Índice en `Message.mediaUrl` / `PaymentProof.mediaUrl`** → ✅ tarea chica aparte (T6), después de F1.
- **Cobertura medida** (`@vitest/coverage-v8`) → ✅ va en **Tarea 0**.
- **Test de `findRegisteredMedia`** (requiere `mongodb-memory-server`, dependencia nueva) → ⏳ sin decidir; por ahora sin test.

## T2 — ajustes post-implementación (WD, 2026-11-05)
- **T2b-types (§25):** `toPrivateMediaPath` → `client/src/lib/media.ts`; `AuthedMediaState`/`AuthedMediaProps` → `client/src/types/media.types.ts`. Nada de T2 queda en `client/src/types.ts`. (El archivo de la tabla de abajo que dice `types.ts` queda **superado** por esto.)
- **a)** 401 del endpoint de media → dispara el mismo `onUnauthorized` del resto del panel (vuelve al login).
- **c)** "Descargar" usa el nombre original del archivo (atributo `download` con el nombre), no el UUID del blob.
- **b)** Partir `ChatWindow.tsx` (~960 líneas) → tarea aparte después de F1.
- **d)** T2 va al Revisor; no a Tests (el client no tiene runner; se decide en Tarea 0).
- **Tarea aparte:** partir el `client/src/types.ts` legado por dominio (§25), después de F1.
- **R2 (Revisor T2):** `toPrivateMediaPath` aplica la misma regla de nombre que el server (`utils/mediaPath.ts`): rechaza `..` y nombres fuera del patrón.
- **R3 (Revisor T2, §18):** la descarga de media privada usa nombre genérico sin PII (`imagen-<fecha>.<ext>` / `comprobante-<fecha>.<ext>`), nunca el `<waId>-…` original. Documentos: se conserva el caption.

## Precondición de T3 (R1 del Revisor de T2)
`buildApiUrl` convierte `file://…/<archivo>` en `/uploads/<archivo>`, pero `toPrivateMediaPath` no lo clasifica como privado. Ningún código actual del server genera `file://` (verificado por grep), así que solo afectaría a **datos viejos**. **Antes de T3**, WD (o quien designe) corre en la BD un conteo de `Message`/`PaymentProof` con `mediaUrl` que empiece con `file://`. Si hay 0 → T3 procede y la rama `file://` se elimina en la partición de `types.ts`. Si hay >0 → `toPrivateMediaPath` los clasifica como privados antes de T3.
**✅ Resuelto (WD, 2026-11-05):** 0 registros con `file://`, y WD acepta perderlos si apareciera alguno. T3 queda desbloqueada por este lado; la rama `file://` de `buildApiUrl` se elimina al partir `types.ts`.

## T2 — detalle (client)
**Regla de clasificación (una sola función pura):** un `mediaUrl` es **privado** si es exactamente `/uploads/<archivo>` (raíz, sin subcarpeta). Se pide a `/api/media/<archivo>` con token. Todo lo demás (`/uploads/broadcast|template|weekly-tip|piloto/...`, `http(s)`, `blob:`, `data:`) sigue con `buildApiUrl` directo.
**Archivos:**
- `client/src/types.ts` → función pura `toPrivateMediaPath(mediaUrl): string | null` (o en archivo propio si el implementador lo justifica) + cualquier `type` nuevo (usar `type`, no `interface`).
- `client/src/components/AuthedMedia.tsx` (nuevo) → hook `useAuthedMediaUrl(mediaUrl, authToken)`: si es privado, `apiFetch` con token → `blob:` URL (revocada al desmontar/cambiar); si no, `buildApiUrl`. Estados de carga/error visibles (no imagen rota silenciosa).
- `client/src/components/ChatWindow.tsx` (bloques ~L806-890: image, template video/image, document) y `PaymentProofsPanel.tsx` (~L156-162) → usan el hook en `src`/`href` y en `window.open`.
**Fuera de alcance:** `PilotoPanel.tsx` y `WeeklyTipAdminPanel.tsx` (media de marketing, pública). No tocar server ni `app.ts`.
**Ojo `apiFetch`:** pone `Accept: application/json` por defecto; para media hay que mandar otro `Accept` (p.ej. `*/*`) y leer `res.blob()`.
**Criterios:** con server corriendo y T1 aplicado, el panel muestra imágenes de chat y comprobantes vía `/api/media` (red: 200 con `Authorization`); marketing sigue cargando directo; "abrir en pestaña"/"descargar" funcionan con el blob; sin token → no se muestra la media (no crash). `npm run build` del client limpio. Test de la función pura de clasificación si el client tiene runner; si no, se reporta.

---

## Cierre F1 (2026-11-09)

### PASA del Revisor
- **T1 / T1b / T2 / T2b / R2 / R3** → ✅ PASA. Desviaciones aceptadas: partir `ChatWindow.tsx` va en tarea aparte (b); la regla de nombre queda duplicada en client y server (no hay paquete shared; está documentada en ambos lados); el test de ruta mockea `findRegisteredMedia` (es una dependencia, no la pieza bajo prueba).
- **T3** → ✅ PASA. Archivos: `server/src/app.ts`, `server/src/__tests__/app.uploads.test.ts`. Desviación aceptada: `altUploadsPath` se **conserva** con la misma allowlist (lo usa el `cwd` de `broadcast.controller.ts:97`); se elimina en T8. `createApp` se partió en `securityHeaders`/`mountClientSpa` (§8, función tocada = función completa).
- **Criterio 3** (prueba manual del panel) → lo hace WD.

### Decisión WD (2026-11-09): se aceptan las recomendaciones R4–R9 del Revisor
Orden de implementación: **T7 → T4 → T8 → T9**. Una tarea a la vez; cada una pasa por Revisor.

| # | Origen | Pieza | Archivos | Implementa → revisa |
|---|---|---|---|---|
| **T7** | R5 | `.gitignore`: ignorar solo la **raíz** de `public/uploads/` (media de cliente = PII); las subcarpetas de marketing siguen versionables | `server/.gitignore` | Implementador → Revisor (sin Tests) |
| **T4** | spec | Descargas nuevas de cliente a dir privado fuera de `public/` (ya definido arriba) | `services/media.service.ts`, `config/paths.ts` (+ `.gitignore` del dir privado) | Implementador → Tests → Revisor |
| **T8** | R7 | `broadcast.controller.ts:97` → `resolveUploadsPath("broadcast")`; luego eliminar `altUploadsPath` de `app.ts` | `controllers/broadcast.controller.ts`, `app.ts` | Implementador → Tests → Revisor |
| **T9** | R9 | `index.ts:23`: quitar el `console.log` que dice que se sirve la raíz como estático (ya es falso); si se conserva, por logger y con texto correcto | `server/src/index.ts` | Implementador → Revisor |
| — | R8 | `Request.rawBody` por *declaration merging* (§1) + quitar `(req as any).rawBody` de `verifyMetaSignature.ts:20` | — | **Se mueve a F6** |
| — | R6 | `msg.mediaUrl \|\| ''` redundante + `interface` legado en `PaymentProofsPanel` | — | **Se mueve a la tarea de partir `ChatWindow.tsx` / `types.ts`** |
| — | R4 | Media de cliente ya trackeada en git (2 jpeg + `test.txt` en la raíz de `public/uploads/`) | — | **Lo maneja WD** (índice e historial). Fuera del alcance de los agentes. |

### T7 — detalle
**Objetivo:** que ninguna media de cliente que caiga en la raíz de `server/public/uploads/` pueda entrar a git, sin dejar de versionar el marketing.
**Por qué:** el `.gitignore` actual (`public/uploads/` + `!public/uploads/.gitkeep`) ignora toda la carpeta, también el marketing nuevo, y la negación no funciona porque el directorio padre ya está excluido.
**Regla:** `public/uploads/*` (ignora el contenido de la raíz) + negación explícita de `broadcast/`, `template/`, `weekly-tip/`, `piloto/` (la misma allowlist de T3). Sin negación de `.gitkeep`: `media.service.ts:35` ya crea el directorio con `mkdirSync({ recursive: true })`.
**Fuera de alcance:** los archivos ya trackeados (R4, los maneja WD); cualquier archivo de código.
**Types:** no aplica (no hay código).
**Criterios (Revisor):**
1. `git check-ignore -v server/public/uploads/<archivo-nuevo-en-raíz>.jpeg` → ignorado.
2. `git check-ignore -v server/public/uploads/broadcast/<x>.png` (y `template/`, `weekly-tip/`, `piloto/`) → **no** ignorado.
3. La allowlist del `.gitignore` coincide con la de `app.ts` (T3).
4. Ninguna otra regla del `.gitignore` cambia.

**Resultado:** ✅ PASA (Revisor, 2026-11-09). Recomendación menor: el comentario de `.gitignore` L59 dice "No versionar" de todo, pero ahora el marketing sí se versiona → se corrige en T4.

### T4 — detalle (aprobado WD, 2026-11-09)
**Objetivo:** que la media de cliente que llega por WhatsApp **a partir del deploy** se guarde fuera de `public/`, de modo que no pueda servirse como estático aunque alguien se equivoque en `app.ts`.
**Por qué:** T3 cierra la raíz de `/uploads` por configuración; si mañana alguien vuelve a montar `express.static` sobre `public/uploads`, la PII queda expuesta otra vez. Fuera de `public/` no hay estático que la alcance (defensa en profundidad, §18/§23).

**D4 — formato del `mediaUrl` guardado en BD → ✅ Opción 1 (WD, 2026-11-09).**
- Se sigue guardando `/uploads/<archivo>` en `Message.mediaUrl` / `PaymentProof.mediaUrl`. Es una **llave lógica** (la que usa la pertenencia D3.1 y la que el client clasifica como privada), no la ubicación física. Se documenta así en TSDoc.
- El archivo físico va a `server/storage/private-media/<archivo>`.
- Descartada la Opción 2 (prefijo nuevo `/private-media/`): obliga a cambiar client + server y a convivir con dos formatos, y el formato cambiará otra vez con S3 (parte B de F1). Grep 2026-11-09: nadie lee `mediaUrl` como ruta de disco salvo el endpoint de T1.

**Archivos:**
| Archivo | Cambio |
|---|---|
| `server/src/config/paths.ts` | `privateMediaPath` (`server/storage/private-media`) con TSDoc. |
| `server/src/services/media.service.ts` | `downloadMedia` crea (si falta) y escribe en `privateMediaPath`. Sigue devolviendo `/uploads/<archivo>` (llave lógica). |
| `server/src/controllers/media.controller.ts` | Resuelve el archivo **primero** en `privateMediaPath` y, si no existe ahí, en `uploadsPath` (legado, hasta T5). Ambas resoluciones con `resolveMediaFilePath` (anti traversal). El controller sigue delgado (§7): si la lógica de "privado → legado" crece, se extrae a una función pura/util con nombre, no inline. |
| `server/.gitignore` | Ignorar `storage/`; corregir el comentario de L59 ("raíz = media de clientes (PII), no versionar; las subcarpetas de marketing sí"). |
| **Types** | Si nace algún `type` exportado → `server/src/types/media.types.ts` (con TSDoc). Ninguno en service/controller/util. |

**Fuera de alcance:** mover los archivos existentes (T5); S3 (parte B); `webhookController.ts` (no cambia: sigue guardando lo que devuelve `downloadMedia`); client (no cambia).
**Desviación declarada:** `downloadMedia` conserva el `console.error` con el error completo de axios (puede llevar el token de Meta). Es **F6**, no se arregla aquí; T4 no lo empeora ni hace crecer la función más allá de los límites de §8.
**Nota operativa (no es tarea):** si Render no tiene disco persistente, `storage/private-media/` se pierde en cada deploy, igual que hoy `public/uploads/`. T4 no cambia eso.

**Tests (Tests → `server/src/__tests__/`, dirs temporales reales, sin mockear la pieza bajo prueba):**
1. Archivo registrado que vive en `privateMediaPath` → `GET /api/media/<archivo>` con token = 200 con el `Content-Type` guardado.
2. Archivo registrado que vive solo en la raíz legada (`uploadsPath`) → 200 (sigue funcionando).
3. Archivo en `privateMediaPath` → `GET /uploads/<archivo>` sin token = 404 (no hay estático que lo sirva).
4. Traversal (`..`, `%2e%2e`) → 404 en ambas ubicaciones.
5. Sin token → 401; no registrado → 404 (regresión de T1).
6. `downloadMedia` escribe en `privateMediaPath` y devuelve `/uploads/<archivo>` (si se puede probar sin mockear la pieza; la descarga HTTP de Meta sí puede aislarse).

**Criterios (Revisor):**
1. Ninguna media nueva de cliente se escribe bajo `public/`.
2. La media legada de la raíz sigue visible en el panel con sesión.
3. `mediaUrl` guardado no cambia de formato; el client no se toca.
4. Chequeo de superficie §23: no se abre ninguna ruta ni estático nuevo.
5. `tsc --noEmit` limpio; sin `any`/`as`/`interface`/`console` nuevos; 0 `export type` fuera de `*.types.ts`.
6. `git check-ignore` confirma que `server/storage/private-media/<x>` está ignorado.

**Resultado:** ✅ PASA (Revisor, 2026-11-09). tsc 0 errores · vitest 22 archivos / 357 tests OK. Archivos: `config/paths.ts`, `services/media.service.ts`, `controllers/media.controller.ts` (`locateMediaFile` privado → legado), `server/.gitignore`; tests `media.routes.test.ts` (M), `app.uploads.test.ts` (M), `media.service.test.ts` (nuevo).
Desviaciones aceptadas: `console.error` de `downloadMedia` → F6; `findRegisteredMedia` mockeado (colaborador de BD, igual que T1).
Pendientes que deja el Revisor:
- **R10 (§24 SSRF):** `downloadMedia` no valida que la URL sea de un host de Meta, aunque §24 lo da por hecho. Es previo a T4. **Propuesta: F6** (misma función, mismo tema de llamadas salientes a Meta). Decide WD.
- **R11 (tests, menor):** en `media.service.test.ts` los casos 2 y 3 dependen del 1 → mover la descarga a `beforeAll`. Propuesta: lo hace Tests junto con los tests de T8.
- **R12 (menor):** `locateMediaFile` usa `fs.existsSync` en el request → se reconsidera con S3 (parte B).

**Decisiones WD (2026-11-09):** R10 → ✅ **F6**. R11 → lo hace Tests junto con T8. R12 → parte B.

### T8 — detalle (aprobado WD, 2026-11-09)
**Objetivo:** que las imágenes de broadcast se guarden con la misma ruta que el resto (`resolveUploadsPath("broadcast")`), borrar `altUploadsPath` de `app.ts` y, como esa línea vive en `sendBroadcast` (128 líneas, §8 = 50), **partir la función** para que cumpla las reglas.

**D5 — ¿cambio mínimo o partir `sendBroadcast`? → ✅ B (WD, 2026-11-09): se parte en T8.**
**Render / `altUploadsPath`:** WD confirma que el Root Directory no cambia nada → se borra `altUploadsPath` sin migrar archivos.

**Riesgo principal:** `sendBroadcast` manda mensajes masivos a clientes y **hoy no tiene tests**. Por eso T8 va en un orden distinto al normal: **primero Tests** fija el comportamiento actual y **después** el Implementador parte la función.

**Orden (no se salta):**
1. **T8a — Tests (antes de tocar código):** tests de caracterización de `POST /api/broadcast/send` contra el código ACTUAL, en verde. Avisa a Implementador y Revisor.
2. **T8b — Implementador:** el refactor de abajo. Los tests de T8a tienen que seguir en verde sin cambiarles el esperado, salvo los 2 cambios de contrato declarados.
3. **T8c — Tests:** agrega el test de disco (la imagen cae en `resolveUploadsPath("broadcast")`, dir temporal) + R11. Avisa al Revisor.
4. **Revisor** audita T8a+T8b+T8c.

**Comportamiento que NO cambia (contrato que fija T8a; el esperado sale de esta lista, no de correr el código):**
- 400 con el mismo `message` para: `confirm` ausente/falso (`confirm must be true`; acepta `true`, `"true"`, `"1"`), audiencia distinta de `SUSCRITO`/`NO_SUSCRITO`, sin texto ni imágenes, texto >1500, más de `MAX_BROADCAST_IMAGES` imágenes, MIME que no es `image/*`, buffer inválido, imagen > `MAX_BROADCAST_IMAGE_SIZE_BYTES`, más de 5000 destinatarios.
- Audiencia `SUSCRITO` → `subscriptionStatus: 'SUSCRITO'`; `NO_SUSCRITO` → `subscriptionStatus != 'SUSCRITO'`.
- Las validaciones y el tope de destinatarios ocurren **antes** de subir imágenes o mandar nada.
- Cada imagen se sube a WhatsApp **una sola vez** (no por destinatario). Si una subida falla → 500 y **no se manda ningún mensaje**.
- A cada destinatario: primero el texto (si hay), luego cada imagen en orden; cada envío se registra con `saveOutgoingMessage` (texto: `type "text"`; imagen: `type "image"` + `mediaUrl` `/uploads/broadcast/<archivo>` + `mimeType`).
- Si falla un destinatario, los demás siguen; `failed` +1 y su `waId` entra en `failures` (tope 50). Destinatario sin `waId` → se salta (no cuenta como sent ni failed).
- 200 con `{ audience, recipients, sent, failed, failures }`. Concurrencia de 5 envíos (se conserva; no hace falta testearla).

**Cambios de contrato declarados (los únicos permitidos):**
1. Los 400 salen por `BroadcastError` → `errorHandler` → `{ message, code }` (el `message` es el mismo; se agrega `code`).
2. Los 500 salen por `errorHandler` con su mensaje genérico (`Error interno del servidor`) en vez de `Error sending broadcast` / `failed to upload image to WhatsApp`. Tests de 500 checan **status** y que no se filtren internals, no el texto exacto.

**Archivos (T8b):**
| Archivo | Qué va |
|---|---|
| `server/src/types/broadcast.types.ts` (nuevo) | `BroadcastAudience` (derivado de una lista `as const`), `BroadcastResult`, `BroadcastImage`, `SendBroadcastInput`, el type de archivo subido (derivado de `Express.Multer.File` con `Pick`, no escrito a mano), el Lean de destinatario (`Pick<InferSchemaType<…>, "waId">`). TSDoc en todos. |
| `server/src/errors/BroadcastErrores.ts` (nuevo) | `BroadcastError extends DomainError` (status 400) con un `code` por cada 400 de arriba y los mismos mensajes. |
| `server/src/mappers/broadcastInput.mapper.ts` (nuevo) | Función pura `parseBroadcastInput(body, files)` → `SendBroadcastInput` o lanza `BroadcastError`. Sin I/O. Sin `as`: narrowing real. Reusar `parseBoolean` de `_shared.ts` **solo si** acepta exactamente `true`/`"true"`/`"1"`; si no, no se cambia la semántica. Pura `buildAudienceFilter(audience)` → `FilterQuery` tipado. |
| `server/src/services/broadcast.service.ts` (nuevo) | `findBroadcastRecipients(audience)` (`.lean<…>()` tipado, tope 5000 → `BroadcastError`), `saveBroadcastImages(files)` (escribe en `resolveUploadsPath("broadcast")` + sube a WhatsApp; falla de subida = falla nuestra → `throw`, sale 500), `deliverBroadcast(...)` (pool de 5, envío por destinatario en su propia función). Funciones ≤50 líneas, ≤4 params (más → objeto tipado). |
| `server/src/controllers/broadcast.controller.ts` | `sendBroadcast` delgado (§7): parse → service → `res.json`; errores → `next(err)`. Sin `as any`, sin `console.*`, sin types locales de broadcast. **`broadcastWeeklyTip` no se toca** (y sus types tampoco). |
| `server/src/app.ts` | Borrar `altUploadsPath`, su comentario y los imports que queden muertos. |
| `server/src/utils/upload.ts` (nuevo) | `makeUploadFilename`, `MAX_BROADCAST_IMAGES`, `MAX_BROADCAST_IMAGE_SIZE_BYTES`, movidos desde `controllers/_shared.ts` con TSDoc. Motivo: el mapper y el service nuevos los necesitan, y §5 prohíbe module → controllers. **Decisión WD (2026-11-09, la tomó directo con el Implementador):** todo a `utils/upload.ts`, incluidas las constantes (se descartó separarlas a `shared/`). |
| `server/src/controllers/_shared.ts` | Reexporta los 3 desde `utils/upload.ts` (mismo patrón que `sleep`), para que `weeklyTip`/`messages` no cambien. |

**Nota (no se reusa):** `parseBoolean` (`controllers/_shared.ts`) acepta también `yes`/`si`/`sí` → no es la misma semántica que `confirm` (`true`/`"true"`/`"1"`). `confirm` conserva su chequeo propio.
**Para la barrida (fuera de T8):** `routes/api/uploads.ts:6` tiene su propia copia de `MAX_BROADCAST_IMAGE_SIZE_BYTES` → que importe la de `utils/upload.ts`.

**Fuera de alcance:** `broadcastWeeklyTip` y sus types (duplicado semántico de `BroadcastResult` → se anota para la barrida); la ruta `broadcast.routes.ts` (ya tiene `requireAuth` + rate limit); el client.
**Tests (Tests):** T8a = cada punto del contrato de arriba (supertest; se aíslan `whatsapp.service` porque es Meta, y `Conversation`/`saveOutgoingMessage` como colaboradores de BD, igual que en T1; los archivos se aíslan sin escribir nunca en dirs reales del repo). T8c = imagen en `resolveUploadsPath("broadcast")` con dir temporal + tests puros de `parseBroadcastInput`/`buildAudienceFilter` + R11.
**Criterios (Revisor):**
1. Los tests de T8a pasan sin cambiarles el esperado, salvo los 2 cambios declarados.
2. Ninguna función tocada/nueva pasa §8 (50 líneas, complejidad 10, prof. 4, 4 params).
3. Cero `any`/`as` (salvo `as const`)/`interface`/`console` en lo tocado; 0 `export type` fuera de `*.types.ts`; el Lean derivado.
4. `altUploadsPath` ya no existe; `grep "process.cwd()" src` no devuelve rutas de uploads.
5. Superficie §23: la ruta sigue con `requireAuth` + rate limit; no se abre nada.
6. `tsc --noEmit` limpio, suite completa verde.

**Resultado:** ✅ PASA (Revisor, 2026-11-09) para T8a + T8b + T8c. tsc 0 errores · vitest 24 archivos / 424 OK. El Revisor tomó un hash de `broadcast.send.test.ts` al cerrar T8a y comprobó que T8b no lo tocó; de T8a a T8c solo cambió el setup y se agregó el bloque de disco (0 `expect` de T8a cambiados). `sendBroadcast` quedó en 6 líneas de cuerpo; la función nueva más larga es `deliverBroadcast` (~21).
Desviaciones aceptadas: constantes en `utils/upload.ts` (decisión WD); `BROADCAST_AUDIENCES` (`as const`) en `broadcast.types.ts`; `broadcastWeeklyTip` fuera de alcance.
**Comportamiento congelado por T8a que se conserva (pendiente de confirmar por WD):**
- `saveOutgoingMessage` recibe el `messageId` que devuelve Meta (texto e imagen). Es lo que permite ligar después los estados de entrega al mensaje.
- `recipients` cuenta también los destinatarios sin `waId` (que se saltan) → `recipients` puede ser mayor que `sent + failed`. En la práctica no pasa: `Conversation.waId` es `required` en el modelo.
Pendientes que deja el Revisor (para la barrida):
- **R13:** `scripts/debug-path.js` (usa `process.cwd()/public/uploads` + `console.log`; origen probable del `test.txt` de R4) → borrarlo.
- **R14:** `routes/api/uploads.ts:6` duplica `MAX_BROADCAST_IMAGE_SIZE_BYTES` (ya anotado arriba).
- **R15:** `saveBroadcastImage` escribe a disco antes de subir a Meta; si la subida falla queda un archivo huérfano en `broadcast/` (ya pasaba antes del refactor).

### T9 — detalle (aprobado WD, 2026-11-09, como R9)
**Objetivo:** quitar el log de arranque que dice que la raíz de uploads se sirve como estático (desde T3 es falso).
**Archivo:** `server/src/index.ts` → borrar `console.log(\`📂 Static files served from: ${uploadsPath}\`)` (L23) y el import de `uploadsPath`, que queda muerto. No hay logger estructurado en el repo todavía (§22), así que **no** se reemplaza por otro log; los demás `console.*` de `index.ts` son legado y quedan fuera de alcance.
**Tests:** no aplica (no hay lógica). **Flujo:** Implementador → Revisor.
**Criterios:** el log ya no existe; `tsc --noEmit` limpio (sin import muerto); nada más cambia en `index.ts`.
**Resultado:** ✅ PASA (Revisor, 2026-11-09). 0 líneas agregadas / 2 borradas; tsc limpio; vitest 424 OK. Sin desviaciones.

## T6 — índice en `mediaUrl` (✅ aprobado WD, 2026-11-11: "sigamos metiendo features")
**Objetivo:** que `findRegisteredMedia` (`services/mediaAccess.service.ts:12`), que corre en **cada** `GET /api/media/:filename` del panel, no recorra las colecciones `messages` y `paymentproofs` completas buscando el `mediaUrl`.
**Cambio:**
- `server/src/models/Message.ts`: `MessageSchema.index({ mediaUrl: 1 }, { partialFilterExpression: { mediaUrl: { $type: "string" } } })` — parcial porque la mayoría de los mensajes son texto sin `mediaUrl` (el índice queda chico). Comentario `//` de por qué.
- `server/src/models/PaymentProof.ts`: `index: true` en `mediaUrl` (es `required`, todos lo tienen).
- **No** unique (un mismo archivo podría estar en un mensaje y en su comprobante).
**Efecto en prod:** Mongoose crea los índices solos al arrancar (`autoIndex` por default). En MongoDB ≥4.2 la construcción no bloquea la colección salvo un instante al inicio y al final. No se borra ni cambia ningún dato.
**Fuera de alcance:** cambiar la query de `findRegisteredMedia`; el resto del schema; `WeeklyTip.mediaUrl` (no se consulta por ese campo).
**Tests:** `Message.schema.indexes()` y `PaymentProof.schema.indexes()` contienen `{ mediaUrl: 1 }` (el de Message con el filtro parcial) + suite completa + tsc con tests. Sin BD real (no hay `mongodb-memory-server`).
**Flujo:** Implementador → Tests → Revisor.
**Criterios (Revisor):** solo esos 2 modelos cambian; ningún índice existente se toca; no unique; tsc limpio; suite verde.
**Resultado T6:** ✅ PASA (Revisor, 2026-11-11). `models/Message.ts` (índice parcial `{ mediaUrl: 1 }`, `$type: "string"`, + comentario), `models/PaymentProof.ts` (`index: true` + comentario); ninguno unique. Test nuevo `mediaUrl.indexes.test.ts` (6, lee `schema.indexes()` de los modelos reales). Índices previos intactos (verificado contra HEAD); `findRegisteredMedia` sin tocar. tsc 0 · tsc src+tests 0 · vitest 34 archivos / 578 OK. Sin hallazgos ni desviaciones. El índice lo crea Mongoose al arrancar → entra en el deploy (checklist de spec-00).
