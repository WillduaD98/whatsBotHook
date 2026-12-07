# Spec 00 — Saneamiento de seguridad inicial

**Estado:** ✅ aprobado (WD, 2026-11-05). Listo para implementar tarea por tarea; cada diff lo aprueba WD en el IDE.
**Alcance:** backend `server/` existente (panel + webhook). Es **previo** a la Fase 0 del onboarding: no construimos feature nuevo sobre huecos abiertos.
**Rúbrica:** `CLAUDE.md` §9, §14, §17, §18, §22, §23, §24.

## Regla transversal que este spec instaura
En **cada** cambio, de aquí en adelante: si se **toca o abre** un endpoint / puerto / ruta, se verifica que quede **protegido** (deny-by-default + `requireAuth`, o el carve-out documentado) **antes** de cerrar la tarea. Ya quedó como regla dura en `CLAUDE.md` §23 y como check bloqueante del Revisor. Carve-outs públicos permitidos (y solo estos): login, webhook de Meta (HMAC+VERIFY_TOKEN), health mínimo, assets estáticos del front.

---

## F1 — 🔴 ALTO: PII servida como estático público
**Problema:** `app.ts` → `app.use("/uploads", express.static(uploadsPath))`. Los comprobantes de pago de clientes (`public/uploads/<waId>-*.jpeg`) se descargan por URL **sin autenticación**. Mañana, si INE/selfies caen ahí, es fuga de biometría.
**Riesgo:** exposición de PII de clientes (viola §18 y §23). Hoy, en producción.

**Opciones:**
- **A — Endpoint autenticado de media.** `GET /api/media/:id` con `requireAuth` + check de pertenencia; lee del disco/store y responde el binario. Se quita `express.static` para la media sensible. Marketing (`broadcast/`, `template/`, `weekly-tip/`) puede seguir público si se confirma que no es PII.
- **B — URLs firmadas (presigned).** La media vive en el store cifrado (S3, §18); el panel pide a un endpoint autenticado una URL firmada con expiración corta. Es el modelo correcto para el onboarding (INE/selfie ya van a S3 cifrado).

**Recomendación:** **B** para toda la media nueva (onboarding) desde el día uno. **A** como parche inmediato para los comprobantes que hoy ya están en disco público. Separar marketing de PII para no romper el panel.
**✅ Decisión WD (2026-11-04): A + B.** A (endpoint autenticado) para los comprobantes ya en disco; B (S3 cifrado + URLs firmadas) para toda la media nueva del onboarding (INE/selfie/comprobantes).
**Archivos:** `app.ts` (quitar static de PII), nuevo `modules/media/` o ruta en `routes/api/`, `config/paths.ts`.
**Criterios de aceptación:** `/uploads/<comprobante>` responde 401/404 sin sesión; con sesión válida y pertenencia, 200; marketing sigue accesible solo si se decidió dejarlo público; ningún comprobante/INE/selfie servible sin auth.
**Tests:** request sin token → 401; con token correcto + archivo registrado → 200; archivo no registrado → 404.
**Ajuste (WD, 2026-11-05):** el test "token de otro usuario a recurso ajeno → 403 (BOLA)" se mueve a **Fase 4**: hoy no existen roles ni dueños de conversación (JWT = `{ sub }`). Detalle en `spec-00-F1-media-autenticada.md` (D3.1).
**Spec de tarea:** `spec-00-F1-media-autenticada.md` (aprobado).

## F2 — 🔴 ALTO: CORS fail-open
**Problema:** en `app.ts`, si `CORS_ORIGINS` no está seteado, `origin` cae a `true` (refleja cualquier origen).
**Riesgo:** en prod, orígenes no confiables aceptados si alguien olvidó la variable.
**Fix (sin opciones reales):** en prod, allowlist **obligatoria**; si falta `CORS_ORIGINS`, **fallar cerrado** (no levantar el server, o denegar cross-site), nunca `origin: true`. En dev se permite el fallback laxo.
**Archivos:** `app.ts`, `config/env.ts` (exigir `CORS_ORIGINS` en prod).
**Criterios de aceptación:** ~~en `NODE_ENV=production` sin `CORS_ORIGINS` → el arranque falla con mensaje claro~~ (superado por D-F2, abajo); con allowlist, solo esos orígenes; nunca reflejo de origen arbitrario en prod.

### F2 — detalle de tarea (aprobado WD, 2026-11-09)
**D-F2 — ¿qué hace prod si falta `CORS_ORIGINS`? → ✅ B: arranca y rechaza todo origen cruzado (`origin: false`).**
- Motivo: WD confirma que el panel lo sirve **el mismo server de Render** (`client/dist` vía `mountClientSpa`) → es mismo origen y **no necesita CORS**. El webhook de Meta tampoco usa CORS. Fallar cerrado así no tumba el bot si alguien olvida la variable.
- Descartada A (no arrancar): un olvido de variable dejaría el bot caído en el siguiente deploy, sin ganancia de seguridad sobre B.
- Me haría cambiar: si el panel se sirviera desde otro dominio, A sería la correcta.

**Comportamiento:**
| Ambiente | `CORS_ORIGINS` (o el legado `CORS_ORIGIN`) | `origin` de `cors()` |
|---|---|---|
| `production` | definida | solo esa allowlist (split por coma, trim, sin vacíos) |
| `production` | ausente / vacía | `false` (sin headers CORS → el navegador bloquea cualquier origen cruzado) |
| otro (dev) | definida | esa allowlist |
| otro (dev) | ausente | `true` (como hoy: el client de Vite en `localhost:3000` llama al API cross-origin) |

**Archivos:**
| Archivo | Cambio |
|---|---|
| `server/src/utils/corsOrigin.ts` (nuevo) | Función pura `resolveCorsOrigin(rawOrigins, nodeEnv)` → `string[] \| boolean` con la tabla de arriba. TSDoc. Sin `process.env` adentro (se le pasa). |
| `server/src/app.ts` | `createApp` usa `resolveCorsOrigin(...)`; se quita el armado inline actual. |
| **Types** | Si nace algún `type` exportado → `server/src/types/cors.types.ts` (o el de dominio que corresponda). Ninguno en util/app. |

**Fuera de alcance:** `config/env.ts` (con B ya no hace falta exigir la variable); helmet; F3. **No** se agrega log de aviso (no hay logger, §22; y con mismo origen no hay síntoma que diagnosticar).
**Operación (WD):** no hay que configurar nada nuevo en Render. Si algún día el panel se sirve desde otro dominio, WD pone ese dominio en `CORS_ORIGINS`.
**Tests (Tests):** puros de `resolveCorsOrigin` (las 4 filas + split/trim/vacíos + `CORS_ORIGIN` legado) y supertest sobre `createApp`: en prod sin variable, una petición con `Origin: https://evil.example` **no** recibe `Access-Control-Allow-Origin`; con allowlist, el origen permitido sí lo recibe y uno ajeno no. El esperado sale de la tabla.
**Flujo:** Implementador → Tests → Revisor.
**Criterios (Revisor):** la tabla se cumple (tests); nunca `origin: true` en `production`; sin `any`/`as`/`interface`/`console` nuevos; `createApp` sigue ≤50 líneas; superficie §23 sin cambios; tsc limpio, suite verde.

**Resultado F2:** ✅ PASA (Revisor, 2026-11-09). Archivos: `utils/corsOrigin.ts` (nuevo), `app.ts`; tests `corsOrigin.test.ts` (20 puros), `app.cors.test.ts` (10 por HTTP). tsc 0 errores · vitest 26 archivos / 454 OK. `createApp` 38 líneas.
Desviación aceptada: una variable con solo comas (`" , "`) ahora cuenta como vacía (antes daba `[]`); en prod es equivalente (rechaza todo).
Decisiones del Arquitecto (no cambian comportamiento, se registran como contrato):
- **R17:** en dev, `" , "` = ausente → `true` (misma fila que "dev sin variable").
- **R18:** `CORS_ORIGINS` tiene prioridad sobre el legado `CORS_ORIGIN` (era el comportamiento previo con `||`); se conserva.
**R16 (operativo, WD):** la regla depende de que Render tenga exactamente `NODE_ENV=production`. Si falta o trae otro valor, cae a la rama dev (`origin: true`) y se apaga HSTS. WD lo confirma en Render. Mismo riesgo de fondo que F3.

## F3 — 🟠 MEDIO: webhook sin firma fuera de `production`
**Problema:** `verifyMetaSignature` se aplica solo si `NODE_ENV === "production"`. Un ambiente que no sea exactamente "production" (staging) queda **sin HMAC**.
**Fix (recomendado):** condicionar la verificación a la **presencia de `META_APP_SECRET`**, no al string de `NODE_ENV`. Si hay secret, se verifica siempre; solo dev sin secret lo omite.
**Archivos:** `routes/webhook.routes.ts`.
**Criterios de aceptación:** en cualquier ambiente con `META_APP_SECRET` seteado, POST `/webhook` con firma inválida → 403; sin firma → 403.

### F3 — hallazgos previos (Arquitecto, 2026-11-10)
- **`NODE_ENV` NO existe hoy en Render** (confirmado por WD). Consecuencias actuales: el webhook **no verifica la firma** en prod, HSTS apagado, F2 cae a la rama dev (`origin: true`), y `webhookController.ts:53-112` imprime en los logs de Render los mensajes y estados completos de clientes (PII, §18/§22).
- `META_APP_SECRET` ya es obligatoria (`config/env.ts:38`, `reqEnv`): siempre existe → la Opción A (verificar siempre) no necesita condición.
- **Decisión WD (2026-11-10): F3 = Opción A** (verificar la firma siempre, sin depender de `NODE_ENV`), en el orden de abajo.

### F3 — secuencia (no se salta)
1. **P1 (código):** que el build no dependa de `NODE_ENV` (detalle abajo).
2. **WD:** compara `META_APP_SECRET` de Render con la "Clave secreta de la app" de Meta (Configuración → Básica).
3. **WD:** agrega `NODE_ENV=production` en Render, despliega, y prueba: un WhatsApp al bot contesta (la firma pasa) + el panel carga. Si el bot no contesta → quitar la variable, redesplegar, revisar el secret.
4. **F3 (código):** `webhook.routes.ts` aplica `verifyMetaSignature` siempre. Spec de tarea cuando 1–3 estén hechos.

### P1 — detalle (aprobado WD, 2026-11-10)
**Problema:** Render expone las variables de entorno también en el build. Con `NODE_ENV=production`, `npm install` omite `devDependencies`, y ahí viven `typescript` (server y client) y `vite` (client) → `npm run build` falla y no se puede desplegar.
**Archivo:** `package.json` (raíz) → script `install`: `cd server && npm i --include=dev && cd ../client && npm i --include=dev`. Nada más cambia (ni dependencias, ni lockfiles, ni otros scripts).
**Por qué en el script y no en una variable de Render:** queda versionado y revisable en el repo; no depende de que alguien recuerde configurar Render.
**Tests:** no aplica (no hay lógica). **Flujo:** Implementador → Revisor.
**Criterios (Revisor):**
1. Solo cambia el script `install` de `package.json` raíz; `git diff` de `server/package*.json` y `client/package*.json` vacío.
2. Verificación sin instalar nada real: `cd server && NODE_ENV=production npm install --include=dev --dry-run` lista `typescript`; ídem en `client` con `typescript` y `vite` (sin `--include=dev`, no aparecen → demuestra el problema).
3. `render-build` sigue llamando a `install` y `build` igual que antes.

**Resultado P1:** ✅ PASA (Revisor, 2026-11-10). Una sola línea cambiada (`package.json` raíz, L13); `server/` y `client/` `package*.json` y lockfiles sin diff. Dry-run con `NODE_ENV=production`: sin `--include=dev` se quitarían `typescript` (server) y `vite` + `typescript` (client); con `--include=dev` → "up to date".
**Para la barrida:** **R19** — `server/package.json` declara `dotenv` en `dependencies` (L31) y en `devDependencies` (L49); duplicado inofensivo.
**Siguiente:** pasos 2–3 de la secuencia (WD). Al confirmar que el bot contesta con `NODE_ENV=production`, se cierra también R16.

### ✅ HECHO — deploy nocturno (decisión WD, 2026-11-10)

> **Resultado (WD, 2026-11-12):** deploy hecho con `NODE_ENV=production`. Todas las pruebas manuales (pasos 5–11, 10b, 10c) salieron bien: bot contesta, fotos en el panel, foto sin sesión → login, `/uploads/<viejo>` → "Cannot GET", marketing, subida JPG/PNG, tip semanal, tabla de textos, logs JSON sin PII. **Spec-00 cerrado en producción.**
WD despliega en la noche (solo en prod se puede probar que lleguen WhatsApps reales). Mientras, se sigue con código. **Checklist (actualizado 2026-11-11; entra todo lo que tenga PASA: F1, F2, P1, F3, F4, F6a–c, T6), en orden:**

**A. Antes de desplegar**
1. Comparar `META_APP_SECRET` de Render con la "Clave secreta de la app" de Meta (developers.facebook.com → tu app → Configuración → Básica → "Mostrar"). **Es el check que importa:** si no coinciden, el bot deja de recibir mensajes (desde F3 la firma se exige siempre).
2. Anotar en Render cuál es el deploy actual (para poder regresar a él).

**B. Desplegar**
3. Desplegar el código. Esperar build OK.
4. Agregar `NODE_ENV=production` en Render (Environment) → se redespliega → build OK.
   - Si `CORS_ORIGINS` no está definido en Render, el panel **sí** sigue funcionando si se sirve desde el mismo dominio; si el panel vive en otro dominio, hay que poner ese dominio en `CORS_ORIGINS` (F2 falla cerrado en prod).

**C. Probar (en este orden)**
5. **Bot:** mandar un WhatsApp al bot → contesta.
6. **Foto entrante:** mandarle una **foto** al bot → aparece en el chat del panel (prueba la descarga solo desde Meta y los redirects, F6b/F6b2). Si no aparece: en los logs de Render buscar "Descarga de media rechazada" o "Redirect de media rechazado" y pasar al Arquitecto el `host` que sale.
7. **Panel:** carga, se ven las fotos de chats y comprobantes (también las viejas).
8. **Protección de fotos (criterio 3 de F1):**
   - a. Con sesión, en un chat con foto: clic derecho → "Copiar dirección de la imagen".
   - b. Ventana de **incógnito** (sin sesión) → pegar la dirección → **debe salir error, no la foto**.
   - c. En incógnito: `https://whatsbothook.onrender.com/uploads/<nombre de una foto vieja>` → **debe salir que no existe**.
9. **Marketing:** las imágenes de campañas y tips semanales cargan.
10. **Subida de archivos (F4):** desde el panel subir una imagen JPG o PNG en una campaña o tip → se acepta. (Un GIF o foto HEIC ahora se rechaza: es esperado.)
10b. **Tip semanal (spec-01 0c):** mandar un tip semanal de prueba desde el panel (audiencia chica) → llega y aparece en el chat.
10c. **Textos del bot (spec-02 1c):** desde un WhatsApp de prueba: "quiero bajar mi pago" → **no** responde "quedaste NO SUSCRITO"; "regresar" → menú principal; "me regresaron el pago" → **no** manda el menú; "soy cliente" → menú de cliente; "no soy cliente" → **no** abre el menú de cliente.
11. **Logs de Render:** salen en formato JSON; no aparecen teléfonos completos, nombres, textos completos de clientes ni el token.

**D. Si algo falla**
12. Si el bot no contesta: Render → rollback al deploy del paso 2 (o quitar `NODE_ENV`) y revisar el secret del paso 1. Para cualquier otra falla, anotar qué paso falló y el mensaje del log, y pasárselo al Arquitecto.

### F3 — detalle de tarea (aprobado WD, 2026-11-10: Opción A)
**Objetivo:** que `POST /webhook` exija firma válida de Meta **siempre**, sin depender de `NODE_ENV`.
**Por qué ahora y no después del deploy:** el riesgo real (secret incorrecto) es el mismo con F3 que con `NODE_ENV=production`, y se cubre con el paso 1 del checklist. Se despliega junto.
**Archivo:** `server/src/routes/webhook.routes.ts` → `webhookRouter.post("/webhook", verifyMetaSignature, handleWebhookPost)`; quitar el condicional y actualizar el comentario. Los imports comentados (rateLimit/waId) son legado: fuera de alcance.
**Fuera de alcance:** `verifyMetaSignature.ts` (su `(req as any).rawBody` es R8 → F6); el GET de verificación (`VERIFY_TOKEN`), que no cambia.
**Tests (Tests, supertest sobre `createApp`, el esperado sale de la regla "solo Meta firma con el App Secret"):**
1. `POST /webhook` sin `X-Hub-Signature-256` → 403, con `NODE_ENV` sin definir y con `development` (el caso que hoy pasa sin firma).
2. Firma inválida → 403.
3. Firma válida (HMAC-SHA256 del raw body con un secret de prueba vía `vi.stubEnv`) → llega al handler (no 403). Se puede aislar el handler/cola como colaborador; no se mockea `verifyMetaSignature`.
4. `GET /webhook` (challenge) sigue igual.
Nunca cargar el `.env` real (dotenv neutralizado, como en F2).
**Flujo:** Implementador → Tests → Revisor.
**Criterios (Revisor):** no queda ninguna rama por `NODE_ENV` en la ruta del webhook; tests 1–4 verdes; superficie §23: el carve-out público del webhook queda **autenticado por HMAC en todo ambiente**; sin `any`/`as`/`interface`/`console` nuevos; tsc limpio, suite verde.
**Efecto en dev (avisado a WD):** probar el webhook local con `curl` exige firmar la petición o usar el webhook real de Meta (ngrok).

**Resultado F3:** ✅ PASA (Revisor, 2026-11-10). `webhook.routes.ts`: POST = `verifyMetaSignature, handleWebhookPost`, sin rama por `NODE_ENV`. Test nuevo `app.webhook.test.ts` (17). tsc 0 · vitest 27 archivos / 471 OK. `verifyMetaSignature.ts` y el GET sin cambios.
Hallazgo corregido en el ciclo: B1 (Tests) — un helper de test tenía 2 errores de tipos que `tsc` no veía; corregido sin cambiar esperados.
**R20 (Tarea 0 / CI):** `tsconfig.json` excluye `*.test.ts` y vitest no tipa → un error de tipos en un test pasa en verde. Agregar `tsconfig.test.json` + `tsc -p tsconfig.test.json --noEmit` al toolchain. **Nota F6c:** ese tsconfig debe incluir `src/types/` (o todo `src`): si incluye solo los tests no ve el `express.d.ts` global y da TS2339 en `req.rawBody`.
**Despliegue:** entra en el deploy nocturno de WD (checklist arriba).

## F4 — 🟠 MEDIO: validación de upload por mimetype (spoofable)
**Problema:** el `fileFilter` de multer confía en el `mimetype` que manda el cliente; no valida el contenido real.
**Riesgo:** un archivo malicioso con mimetype falsificado pasa el filtro. Menor para marketing; relevante para biometría.
**Fix (recomendado):** validar *magic bytes* / firma real (p.ej. `file-type`) además del mimetype, **obligatorio** para media que va a AWS (onboarding, §17 regla 2); para marketing, mantener mimetype+size.
**Archivos:** `routes/api/uploads.ts` (o la validación del adapter de onboarding).
**Criterios de aceptación:** un `.jpeg` que en realidad no es imagen → rechazado antes de procesar/enviar a AWS.

### F4 — detalle (✅ aprobado WD, 2026-11-10: revisión propia, sin dependencia nueva)
**Objetivo:** que los uploads del panel se acepten por su **contenido real** (primeros bytes), no solo por el `mimetype` que declara el navegador.
**Dónde se valida:** los 6 uploads de `server/src/routes/api/uploads.ts` usan `memoryStorage`, pero en `fileFilter` el buffer aún **no existe** → la revisión va **después** de multer, dentro de los wrappers (`multerArrayMiddleware` / `multerSingleMiddleware` / el del CSV), antes de `next()`. El `fileFilter` por mimetype se queda como primer filtro.
**Regla:**
1. Nuevo `server/src/utils/fileSignature.ts`, funciones **puras** con TSDoc:
   - `detectFileKind(buffer): FileKind | null` por firma: JPEG `FF D8 FF`; PNG `89 50 4E 47 0D 0A 1A 0A`; WebP `RIFF`(0-3) + `WEBP`(8-11); MP4/3GP `ftyp` en bytes 4-7. Buffer corto → `null`.
   - `isLikelyText(buffer)`: sin bytes `0x00` en los primeros 8 KB (para el CSV, que no tiene firma).
   - `FileKind` (unión `"jpeg" | "png" | "webp" | "mp4"`, derivada de una constante `as const`) → `server/src/types/upload.types.ts`.
2. Qué contenido acepta cada upload:
   | Upload | Acepta |
   |---|---|
   | broadcast, weekly-tip, header de plantilla de weekly-tip | jpeg, png, webp |
   | imagen gancho (piloto) | jpeg, png (como hoy por mimetype) |
   | video de plantilla | mp4 (incluye 3GP, misma caja `ftyp`) |
   | CSV de créditos | `isLikelyText` |
   Con varios archivos, **uno** inválido rechaza la petición entera.
3. Rechazo → `400 { message }` con el patrón de respuesta que ya usan los wrappers (p.ej. "El archivo no es una imagen válida (JPG, PNG o WebP)."). El contenido del archivo y el nombre original **no** se loguean.
4. Limpieza obligatoria (se tocan estas funciones, §1/§6/§8):
   - Quitar **todos** los `any` del archivo (`fileFilter`, `multerArrayMiddleware`, `creditsCsvUploadMiddleware`): tipos de multer/express, como ya hacen `templateVideoUpload` y `multerSingleMiddleware`.
   - Las 3 configs de imagen idénticas → **una** función fábrica.
   - `MAX_BROADCAST_IMAGE_SIZE_BYTES`/`MAX_BROADCAST_FILES` duplicados → importar de `utils/upload.ts` (`MAX_BROADCAST_IMAGE_SIZE_BYTES`, `MAX_BROADCAST_IMAGES`).
   - `multerSingleMiddleware` ya tiene 4 params: el tipo de contenido aceptado entra en un **objeto de opciones tipado** (§8 ≤4), no como 5.º param.
   - Funciones ≤50 líneas, complejidad ≤10; cabecera del archivo + TSDoc en lo exportado.
5. Rutas, nombres de campo (`images`, `headerImage`, `headerVideo`, `file`, `imagen`) y mensajes de 413 **sin cambios**.
**Cambio de comportamiento a confirmar en prod:** hoy el panel acepta cualquier `image/*`; GIF/HEIC/BMP dejarán de aceptarse (WhatsApp de todos modos solo manda JPG/PNG como imagen).
**Fuera de alcance:** media que entra por el webhook (fotos de clientes; la valida el onboarding §17); migrar estas respuestas a `DomainError`/`errorHandler` (barrida).
**Tests:**
1. Puros `fileSignature.test.ts`: cada firma con bytes reales mínimos → su `FileKind`; texto con `mimetype` de imagen → `null`; buffer vacío/corto → `null`; `isLikelyText` con CSV real → true, con bytes `0x00` → false.
2. HTTP (supertest sobre la app o un router mínimo con el middleware real): texto renombrado `.jpg` con `image/jpeg` → 400 y el handler **no** se ejecuta; PNG mínimo real → pasa; en broadcast 1 válido + 1 falso → 400; binario como CSV → 400; CSV real → pasa; video con `video/mp4` sin `ftyp` → 400.
3. Regresión: `app.uploads.test.ts`, `broadcast.send.test.ts`, suite completa, tsc con tests.
**Flujo:** Implementador → Tests → Revisor.
**Criterios (Revisor):** ningún upload pasa sin la revisión de contenido; 0 `any`/`as` (salvo `as const`)/`interface`/`console` en `uploads.ts` y archivos nuevos; sin duplicación de config; §8; rutas/campos sin cambios; tsc limpio; suite verde.
**Resultado F4:** ✅ PASA (Revisor, 2026-11-10). Nuevos `types/upload.types.ts`, `utils/fileSignature.ts`; `routes/api/uploads.ts` reescrito (`createImageUpload`, MAX importados de `utils/upload.ts` → cierra R14; `multerSingleMiddleware` 3 params; funciones ≤22 líneas); tests `fileSignature.test.ts` (19), `uploads.content.test.ts` (21). tsc 0 · tsc src+tests 0 · vitest 33 archivos / 572 OK · 0 deps nuevas. Rutas, campos y textos 413 idénticos a HEAD.
Cambios aceptados: fallback del 400 del CSV "Error al subir archivo"; se quitó el guard `typeof` de mimetype; GIF/HEIC/BMP rechazados. No cubierto (comportamiento previo): single sin archivo → `next()`.
Pendientes que deja el Revisor (decide WD):
- **R29 (IMPORTANTE, legado):** `makeUploadFilename` (`utils/upload.ts:21`) saca la extensión del **mimetype que manda el cliente**. Un PNG real con HTML pegado al final, declarado `image/html`, pasa ambos filtros y se guarda como `.html` en `public/uploads/broadcast` (público) → `express.static` lo sirve como `text/html` → XSS guardado en el origen del panel. Requiere sesión del panel. Confirmado por el Arquitecto leyendo `uploads.ts:42` (`startsWith("image/")`) y los 7 llamadores (`broadcast.service.ts:39`, `weeklyTip.controller.ts:80`, `broadcast.controller.ts:66,74`, `messages.controller.ts:64,81,129`). Fix: extensión desde el `FileKind` detectado.
- **R30:** `ftyp` en 4-7 acepta HEIC/MOV/M4A declarados `video/mp4`; restringir por major brand.
- **R31:** `isLikelyText` rechaza CSV UTF-16 (Excel "Texto Unicode") por los `0x00`.
- **R32 (menor):** ternario anidado en `sendUploadError` (`uploads.ts:98-100`), §10.
**Decisión WD (2026-11-11):** **R29 rechazado — riesgo aceptado** ("si solo lo puede hacer alguien con la contraseña dentro de la sesión, no veo el problema"). No se implementa; el Revisor no lo vuelve a levantar como bloqueante salvo que cambie el alcance (p.ej. que un upload quede accesible sin sesión). R30, R32 → barrida. R31 → pendiente que WD diga cómo exportan el CSV de créditos.
**✅ F4 cerrado. Con F5 confirmado, spec-00 F1–F6 queda completo** (salvo los pendientes de WD y de prod).

## F5 — 🟡 BAJO (info): `/health` público
**Estado:** aceptado como carve-out (health mínimo, hoy solo `{status:"ok"}`, sin datos sensibles). Documentado en §23. **Acción:** confirmar que nunca devuelva versión, env ni internals. Sin cambio de código por ahora.
**Confirmado (Arquitecto, 2026-11-10, lectura de `app.ts:90-94`):** `GET /health` responde solo `{ status: "ok" }`, sin versión, env, BD ni internals. Es la única ruta health (`app.ts:55` la excluye de la SPA). ✅ F5 cerrado; regla para el futuro: cualquier campo nuevo en `/health` es hallazgo del Revisor.

## F6 — 🟠 MEDIO: token de Meta puede filtrarse en logs
**Problema:** `services/media.service.ts` (`getMediaUrl`, `downloadMedia`) hace `console.error("…", error)` con el error de axios completo, que incluye `config.headers.Authorization` → el `WHATSAPP_TOKEN` puede quedar en logs.
**Riesgo:** fuga de credencial de Meta (§22, §24).
**Fix (a aterrizar en su spec de tarea):** loguear solo campos seguros (status, código, mensaje), nunca el objeto de error crudo ni headers.
**Incluye R2 (hallazgo del Revisor en F1):** `middleware/errorHandler.ts:11` loguea `req.path` en los 500; en `/api/media/<waId>-…` eso es el teléfono completo (PII). Redactar.
**Criterios de aceptación:** ningún log de error de media contiene el token ni headers de la petición; ningún log de `errorHandler` contiene un `waId` completo.
**Agregado:** WD, 2026-11-05 (hallazgo de F1).
**Incluye R8 (Revisor, F1-T3, WD 2026-11-09):** tipar `Request.rawBody` por *declaration merging* (§1) y quitar `(req as any).rawBody` de `verifyMetaSignature.ts:20`.
**Partición (Arquitecto, 2026-11-10):** F6a (logger + logs seguros + R2) → F6b (R10, allowlist de hosts) → F6c (R8, `rawBody` tipado). Una a la vez.

### F6a — detalle de tarea (aprobado WD, 2026-11-10)
**D-F6 — ¿con qué se loguea? → ✅ A: logger propio, sin dependencias** (`utils/logger.ts`). Descartadas: B `pino` (dependencia nueva, más de lo que hoy hace falta) y C `console` con campos seguros (viola §22). Se cambia por `pino` si algún día se mandan logs a un servicio externo; quien lo usa no se entera.

**Objetivo:** que ningún log de error de las llamadas a Meta ni de `errorHandler` contenga el token, headers ni un `waId` completo, usando un logger estructurado (§22) que nace aquí y que reusarán el onboarding y lo demás.

**Archivos:**
| Archivo | Cambio |
|---|---|
| `server/src/shared/logger.types.ts` (nuevo) | `LogLevel` (desde lista `as const`: `debug`/`info`/`warn`/`error`), `LogFields` (campos extra), `Logger` (`debug/info/warn/error(message, fields?)`). TSDoc. Va a `shared/` porque lo usan 2+ dominios (§2). |
| `server/src/utils/logger.ts` (nuevo) | `createLogger(module)` → `Logger`. Cada línea = **un JSON**: `{ level, time (ISO), module, message, ...fields }`. `error`/`warn` a stderr, el resto a stdout, con `process.stdout/stderr.write` (no `console`). Antes de escribir, **redacta**: (1) claves sensibles en cualquier nivel de anidación, sin distinguir mayúsculas — `authorization`, `token`, `access_token`, `password`, `secret`, `cookie` → `"[REDACTED]"`; (2) en strings: `Bearer <x>` → `Bearer [REDACTED]` y secuencias de **10+ dígitos** (teléfono/`waId`) → solo los últimos 4 (`******1234`). Tolera ciclos y valores no serializables sin tronar. Funciones ≤50 líneas: la redacción en funciones puras propias. |
| `server/src/utils/safeError.ts` (nuevo) | Función pura `toSafeErrorFields(err: unknown)` → `{ name, message, status?, code? }`. Para errores de axios (`axios.isAxiosError`) toma **solo** `response.status`, `code` y `message`; **nunca** `config`, `headers`, `request` ni la URL. Si nace un type exportado → `shared/logger.types.ts`. |
| `server/src/services/media.service.ts` | `getMediaUrl` y `downloadMedia`: `console.error(…, error)` → `log.error("…", toSafeErrorFields(error))` con `module: "media"`. **Función tocada = completa:** `getMediaUrl` hoy lee `response.data.url` sin tipo → narrowing real (`typeof … === "string"`, si no → `null`); sin `as` (Zod aún no está instalado). Se conserva `return null` en el `catch` (legado; cambiarlo es otra tarea). |
| `server/src/middleware/errorHandler.ts` | El log del 500 usa el logger: `{ method, path, ...toSafeErrorFields(err) }`. El `path` pasa por la redacción (el `waId` de `/api/media/<waId>-…` queda enmascarado). **La respuesta al cliente no cambia.** Se pierde el `response.data` crudo de Meta en el log: si hace falta para depurar, solo campos seguros (`error.code`, `error.message` de Meta), nunca el objeto entero. |

**Fuera de alcance:** el resto de `console.*` del repo (legado, se migra en barrida usando este logger); correlation id (llega con el onboarding); F6b/F6c.
**Tests (Tests):** el esperado sale de la regla "ni token, ni headers, ni teléfono completo en logs".
1. `logger`: una línea = un JSON con `level`, `time` ISO, `module`, `message` y los fields; `error`/`warn` a stderr, `info`/`debug` a stdout (se captura la salida; no se mockea el logger).
2. Redacción: claves sensibles (anidadas, mayúsculas mezcladas) → `[REDACTED]`; `Bearer abc` en un string → `Bearer [REDACTED]`; `5215512345678` → termina en `5678` y no contiene el número completo; objeto con ciclo → no truena.
3. `toSafeErrorFields`: error de axios con `config.headers.Authorization` → la salida no contiene el token ni `config`/`headers`; conserva `status`; error común y valor no-Error → forma correcta.
4. `getMediaUrl`/`downloadMedia` con Meta respondiendo error (HTTP real local, como en T4): lo que se escribe a stderr **no contiene** el token de prueba; `getMediaUrl` con respuesta sin `url` string → `null`.
5. `errorHandler`: 500 en `/api/media/5215512345678-…` → log sin el número completo; la respuesta sigue `{ message: "Error interno del servidor" }`; `DomainError` sigue saliendo igual.
**Flujo:** Implementador → Tests → Revisor.
**Corrección al spec (Arquitecto, 2026-11-10, a propuesta del Implementador):** los datos del error van **anidados** en el campo `error` — `{ method, path, error: toSafeErrorFields(err) }` en `errorHandler` y `{ error: toSafeErrorFields(error) }` en `media.service` — y no esparcidos al nivel raíz. Motivo: `toSafeErrorFields` trae su propio `message`, que pisaba el `message` de la línea de log y se perdía el texto del error. Error del spec, no desviación del Implementador.
**Criterios (Revisor):** tests 1–5 verdes; 0 `console` en lo tocado; 0 `any`/`as`/`interface`; types en `shared/logger.types.ts`; funciones ≤50 líneas; el logger no tiene dependencias nuevas; respuesta HTTP de `errorHandler` sin cambios; tsc limpio, suite verde.

**Resultado F6a:** ✅ PASA (Revisor, 2026-11-10). Nuevos: `shared/logger.types.ts`, `utils/logger.ts`, `utils/safeError.ts`; modificados: `services/media.service.ts`, `middleware/errorHandler.ts`; tests `logger.test.ts` (17), `mediaLogs.test.ts` (8). tsc 0 · vitest 29 archivos / 496 OK · 0 dependencias nuevas.
Desviaciones aceptadas: error anidado (corrección del spec); `instanceof Error` en `safeError` solo da forma al log (no decide el manejo, §9 no aplica); extras de §18 (Buffer → `[binary N bytes]`, enteros ≥1e9 enmascarados); Tests usa el adapter HTTP real de axios cambiando solo el host (aislamiento de transporte, se restaura en `afterAll`).
**Decisiones del Arquitecto sobre lo que dejó el Revisor (2026-11-10):**
- R21, R22, R24 → **F6a2** (abajo), ahora: el logger es nuevo y es la base del onboarding.
- **R23** → entra en **F6b** (también toca `downloadMedia`): los errores al escribir el archivo hoy se escapan del `try` (no se loguean ni devuelven `null`) y dejan archivo a medias.

### F6a2 — detalle (propuesto por el Arquitecto; ✅ aprobado WD, 2026-11-10, en la sesión del Arquitecto)
**Nota de proceso:** el Arquitecto lo mandó a implementar antes de tener el ✅ de WD; el Revisor lo frenó (correcto). El diff del Implementador se hizo antes del ✅ y se audita igual que cualquier otro.
**Objetivo:** que el logger oculte también las variantes de nombres de secretos y los tokens que van dentro de una URL.
**Archivos:**
| Archivo | Cambio |
|---|---|
| `server/src/utils/logger.ts` | **R22:** una clave se redacta si su nombre **contiene** (sin distinguir mayúsculas, ignorando `-`/`_`) `token`, `secret`, `password`, `authorization`, `cookie`, `apikey` o `signature` → cubre `accessToken`, `apiKey`, `x-api-key`, `x-hub-signature-256`. En strings, el valor de `access_token=` / `token=` en una query (`?…&access_token=abc`) → `[REDACTED]`. Sigue en funciones puras ≤50 líneas, complejidad ≤10. |
| `server/src/middleware/errorHandler.ts` | **R21:** corregir el comentario de encabezado (ya no "se loguea completo"; ahora: "se loguean solo campos seguros"). |
| `server/src/__tests__/mediaLogs.test.ts` | **R24 (lo hace Tests):** `JSON.parse` sin `any` implícito anotado → parseo con narrowing real. |
**Tests (Tests):** cada nombre de arriba (y mayúsculas/guiones) → `[REDACTED]`; claves inocentes que no contienen esas palabras (`message`, `status`, `keyword`? → **`keyword` no contiene `apikey`**, no se redacta) siguen visibles; URL con `access_token=abc&x=1` → sin `abc`, conserva `x=1`; regresión de los 17 tests del logger.
**Flujo:** Implementador → Tests → Revisor.
**Criterios:** lo de arriba; 0 `console`/`any`/`as` (salvo `as const`)/`interface`; tsc limpio; suite verde.
**Resultado F6a2:** ✅ PASA (Revisor, 2026-11-10). `logger.ts` (redacción por substring + query tokens), comentario de `errorHandler.ts`; tests `logger.test.ts` (+10), `mediaLogs.test.ts`, `broadcast.send.test.ts` (solo el type guard). tsc 0 · vitest 29 archivos / 506 OK.
Desviación aceptada: por la regla "contiene", también se redactan claves como `tokens`/`tokenCount` (preferible pasarse que quedarse corto).
**✅ Confirmado por WD (2026-11-10):** Tests extendió R24 (type guard en vez de `JSON.parse` anotado) también a `logger.test.ts` y `broadcast.send.test.ts`, diciendo tener autorización de WD; no estaba en este spec. El cambio no toca esperados.
Para la barrida: **R25** — `access_token=abc` suelto (sin `?`/`&` delante) no se redacta; **R26** — el type guard `isRecord`/`isJsonBody` está repetido en 3 tests → helper compartido de tests.

### F6b — detalle (✅ aprobado WD, 2026-11-10)
**Objetivo:** que `downloadMedia` solo descargue desde el servidor de media de Meta y que un fallo al escribir en disco no deje archivo a medias ni pase sin log.
**Por qué (más grave de lo que decía R10):** `downloadMedia` manda el header `Authorization: Bearer <WHATSAPP_TOKEN>` a **cualquier** URL que reciba. Además de que el server pediría recursos que no debe (SSRF, §24), **le entregaría el token de WhatsApp a ese host**. Y hoy los errores al escribir el archivo salen del `try` (el `return new Promise` no se espera ahí): no se loguean y dejan el archivo a medias (R23).
**Regla:**
1. Antes de pedir nada, el **origen** de la URL (`protocolo://host[:puerto]`) tiene que estar en la allowlist. Default: `["https://lookaside.fbsbx.com"]` (servidor de media de WhatsApp Cloud API). Fuera de la allowlist, o URL que no parsea → **no** se hace la petición (y no sale el token), `log.warn` con el **host** rechazado (nunca la URL completa: puede llevar tokens) y `return null` (como cualquier descarga fallida; `webhookController` ya maneja `null`).
2. La allowlist se puede pasar como parámetro **opcional** (default = Meta), solo para tests (`http://127.0.0.1:<puerto>`). Los llamadores de producción (`webhookController.ts:193` y `:228`) **no cambian**.
3. **R23:** la escritura se espera dentro del `try` (p.ej. `stream/promises` → `pipeline`). Si falla: se borra el archivo parcial (si existe), `log.error` con campos seguros y `return null`.
**Archivos:**
| Archivo | Cambio |
|---|---|
| `server/src/utils/mediaHost.ts` (nuevo) | `META_MEDIA_ORIGINS` (`as const`) + función pura `isAllowedMediaUrl(url, allowedOrigins)`; TSDoc. |
| `server/src/services/media.service.ts` | `downloadMedia(mediaUrl, filename, allowedOrigins = META_MEDIA_ORIGINS)`: check antes de la petición + R23. Funciones ≤50 líneas, ≤4 params; si crece, la escritura segura a su propia función. |
| **Types** | Si nace alguno exportado → `server/src/types/media.types.ts`. |
| `CLAUDE.md` §24 | La frase "`downloadMedia` valida que la URL sea de Meta" pasa a ser cierta: la ajusta el **Arquitecto** tras el PASA (no el Implementador). |
**Fuera de alcance:** `getMediaUrl` (pega a `graph.facebook.com`, URL fija armada por nosotros); `webhookController.ts`; redirects de axios (el host inicial es de Meta; se revisa si en prod aparece otro).
**Tests (Tests, HTTP real local como en T4/F6a; la allowlist de prueba se pasa explícita):**
1. `isAllowedMediaUrl`: `https://lookaside.fbsbx.com/...` sí; `http://lookaside.fbsbx.com` no (protocolo); `https://lookaside.fbsbx.com.evil.com` no; `https://evil.com/?h=lookaside.fbsbx.com` no; `http://127.0.0.1` y `http://169.254.169.254` no con el default; URL inválida no.
2. `downloadMedia` con URL fuera de la allowlist → `null`, el servidor local **no recibe ninguna petición** (no salió el token), nada se escribe, log `warn` con el host y sin la URL completa.
3. `downloadMedia` con origen permitido (local explícito) → escribe en `privateMediaPath` y devuelve `/uploads/<archivo>` (regresión de T4).
4. Fallo de escritura (p.ej. directorio destino no escribible) → `null`, no queda archivo parcial, log `error` sin token.
5. Regresión de los tests de logs de F6a.
**Flujo:** Implementador → Tests → Revisor.
**Criterios (Revisor):** ninguna petición sale a un origen fuera de la allowlist; llamadores de prod sin cambios; R23 resuelto; 0 `console`/`any`/`as` (salvo `as const`)/`interface`; §8; tsc limpio; suite verde.
**Resultado F6b:** ✅ PASA (Revisor, 2026-11-10). Nuevo `utils/mediaHost.ts`; `media.service.ts` (`downloadMedia` ~24 líneas + `writeStreamToFile` 9); tests `mediaHost.test.ts` (15), `media.download.test.ts` (7); `media.service.test.ts` y `mediaLogs.test.ts` solo agregan el origen local explícito. tsc 0 · vitest 31 archivos / 528 OK. Probado: con origen no permitido el servidor local recibe **0 peticiones** (el token no sale); fallo de escritura (permisos y conexión cortada) → sin archivo parcial, log seguro, `null`.
Desviaciones aceptadas: `writeStreamToFile` limpia y relanza el error original (no lo traduce, §9 ok); el test de permisos no aplica si se corre como root.
`CLAUDE.md` §24 actualizado por el Arquitecto (la frase ahora es cierta y declara lo pendiente de redirects).
Pendientes que deja el Revisor (decide WD): **R27** — axios sigue hasta 5 redirects y el destino del redirect no pasa por la allowlist (el token no sale porque axios lo quita al cambiar de host, pero el server sí haría la petición). **R28** (menor) — si borrar el archivo parcial falla por otra razón, ese error reemplaza al original en el log.
**Verificación en prod (deploy nocturno de WD):** mandarle una **foto** al bot y comprobar que aparece en el panel. Si no aparece: en el log sale el host rechazado → se agrega a `META_MEDIA_ORIGINS`.
**Decisión WD (2026-11-10):** R27 se hace **ahora** (F6b2, abajo); R28 → barrida.

### F6b2 — detalle (✅ aprobado WD, 2026-11-10) — R27, redirects dentro de la allowlist
**Objetivo:** que `downloadMedia` tampoco siga una redirección hacia un origen fuera de `META_MEDIA_ORIGINS`.
**Regla:**
1. Se siguen permitiendo redirects (default de axios, hasta 5) **mientras cada destino** pase `isAllowedMediaUrl(destino, allowedOrigins)` con la **misma** allowlist que recibió `downloadMedia`.
2. Destino fuera de la allowlist (o que no parsea) → se aborta **antes** de pedirlo (opción `beforeRedirect` de axios / follow-redirects, que corre antes de la nueva petición), `log.warn("Redirect de media rechazado…", { host })` con **solo el host** del destino, y `downloadMedia` devuelve `null` sin archivo escrito.
3. Sin `any` ni `as`: el objeto `options` de `beforeRedirect` viene tipado laxo; el destino se lee con narrowing (`typeof options.href === "string"`, o se arma desde `protocol/host`) y, si no se puede leer, se trata como no permitido (falla cerrado).
4. Si para abortar hace falta lanzar un error, va en `server/src/errors/MediaErrores.ts` (no inline) y se atrapa en el `catch` existente de `downloadMedia`; el `log.error` genérico no debe duplicar el `warn` con datos distintos (basta con que el `warn` tenga el host).
**Archivos:** `server/src/services/media.service.ts` (si la pieza del redirect crece, a su propia función; `downloadMedia` ≤50 líneas, ≤4 params); `MediaErrores.ts` solo si hace falta; types nuevos exportados → `server/src/types/media.types.ts`. Llamadores de prod (`webhookController.ts`) **sin cambios**.
**Tests (HTTP real local, allowlist explícita):**
1. Servidor A (permitido) responde 302 → servidor B (otro puerto, **no** permitido) → `null`, **B recibe 0 peticiones**, nada escrito, `warn` con el host de B y sin URL completa.
2. Servidor A responde 302 → otra ruta del **mismo** origen A → descarga OK y devuelve `/uploads/<archivo>`.
3. Regresión: `media.download.test.ts`, `media.service.test.ts`, `mediaLogs.test.ts` verdes.
**Flujo:** Implementador → Tests → Revisor.
**Criterios (Revisor):** ningún redirect sale fuera de la allowlist; falla cerrado si no se lee el destino; 0 `console`/`any`/`as` (salvo `as const`)/`interface`; §8; tsc limpio; suite verde. Tras el PASA, el Arquitecto quita el "Pendiente" de `CLAUDE.md` §24.
**Resultado F6b2:** ✅ PASA (Revisor, 2026-11-10). `media.service.ts` (`downloadMedia` 27 líneas, 3 params + `createRedirectGuard` y `logDownloadFailure` privadas ≤15); `MediaErrores.ts` + `media.types.ts` (code `MEDIA_REDIRECT_REJECTED`); `media.download.test.ts` +2 tests (ningún esperado previo cambió). tsc 0 · tsc con tests 0 · vitest 31 archivos / 530 OK. Probado: redirect a origen no permitido → el destino recibe **0 peticiones**, `null`, sin archivo, un solo `warn` con el host; redirect al mismo origen → descarga OK. Falla cerrado si `href` no es string.
Desviaciones aceptadas: la rama "href no string" sin test (follow-redirects siempre llena `href`; forzarla sería mockear la pieza), verificada por lectura; el 403 de `MEDIA_REDIRECT_REJECTED` es interno, nunca llega al cliente.
Nota de proceso: Tests escribió 2 tests y un comentario con heredoc/sed por Bash en vez de Edit/Write (contenido auditado por el Revisor; queda en `git diff`).
`CLAUDE.md` §24: quitado el "Pendiente" de redirects (Arquitecto).

### F6c — detalle (✅ aprobado WD, 2026-11-10) — R8, `rawBody` tipado
**Objetivo:** quitar `(req as any).rawBody as Buffer | undefined` de `server/src/middleware/verifyMetaSignature.ts:20` (§1: prohibido `any` y `as`).
**Regla:**
1. Declarar `rawBody?: Buffer` en el `Request` de Express por **declaration merging** (único `interface` permitido por §1): `declare global { namespace Express { interface Request { rawBody?: Buffer } } }` en un `.d.ts` nuevo `server/src/types/express.d.ts` (cubierto por `"include": ["src"]`; si hace falta, `export {}` para que sea módulo). TSDoc: quién lo llena (`app.ts`, `express.json({ verify })`) y para qué (HMAC de Meta).
2. `verifyMetaSignature.ts`: leer `req.rawBody` directo, sin cast. Comportamiento idéntico: sin header → 403; sin `rawBody` → 400; firma distinta → 403; ok → `next()`.
3. `app.ts:84` (`Object.assign(req, { rawBody: buf })`) **no se toca**: ahí `req` es `http.IncomingMessage`, no el `Request` de Express, y `Object.assign` no usa `as`.
4. Ya que se toca el archivo (§10): comentario de cabecera + TSDoc en `verifyMetaSignature` y `timingSafeEqual` (tipo de retorno explícito `boolean`).
**Fuera de alcance:** cambiar la lógica de la firma; el resto de `console.*`/`any` legado.
**Tests:** regresión de `app.webhook.test.ts` (firma válida → pasa; inválida/ausente → 403; sin body → 400 si aplica) + suite completa + tsc con tests. No hacen falta tests nuevos salvo que falte el caso "sin rawBody → 400".
**Flujo:** Implementador → Tests → Revisor.
**Criterios (Revisor):** 0 `any`/`as` (salvo `as const`) en el diff; el único `interface` es el de declaration merging; comportamiento de la firma sin cambios; tsc limpio; suite verde.
**Resultado F6c:** ✅ PASA (Revisor, 2026-11-10). Nuevo `types/express.d.ts`; `verifyMetaSignature.ts` (única línea de lógica: `const rawBody = req.rawBody;` + cabecera/TSDoc/`: boolean`); `app.webhook.test.ts` +2 tests ("sin rawBody → 400", con firma correcta de esos bytes); `app.ts:84` intacto. tsc 0 · tsc src+tests 0 · vitest 31 archivos / 532 OK. Sin desviaciones. Nota para R20 registrada arriba. `CLAUDE.md` §24 no requiere cambio (ya decía que el HMAC usa el raw body).
**✅ F6 cerrado completo** (logger + logs seguros, extensión, allowlist de descarga, redirects, `rawBody` tipado).

**Incluye R10 (Revisor, F1-T4, WD 2026-11-09) — §24 SSRF → se implementa en F6b, NO en F6a** (aclarado 2026-11-10 a pedido de Tests). Nota para el spec de F6b: la allowlist tendrá que poder configurarse/inyectarse con default = hosts de Meta, para que los tests HTTP reales locales (T4, F6a) puedan seguir usando `127.0.0.1` de forma explícita. `downloadMedia` no valida que la URL sea de un host de Meta (el test de T4 descargó de `127.0.0.1`). Agregar allowlist de hosts de Meta antes del fetch + test (URL fuera de la allowlist → no se descarga ni se escribe nada). Corrige además la afirmación de `CLAUDE.md` §24 ("`downloadMedia` valida que la URL sea de Meta"), que hoy es falsa.

---

## Orden sugerido
F1 → F2 (ambos ALTO, exposición hoy) → F3 → F4 → F6 → F5 (confirmación).
Cada uno es una tarea/diff chico, revisado por `onboarding-reviewer` y aprobado por WD en el IDE.

## Lo que necesito de WD para arrancar
1. **F1:** ✅ **A + B**. Marketing (`broadcast/template/weekly-tip`): ✅ **público** (no es PII).
2. **F2/F3/F4:** ✅ **confirmados** (WD, 2026-11-05).
