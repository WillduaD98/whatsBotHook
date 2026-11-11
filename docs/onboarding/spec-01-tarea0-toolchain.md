# Spec 01 — Tarea 0: toolchain (revisión automática de las reglas de CLAUDE.md)

**Por qué:** hoy las reglas mecánicas de `CLAUDE.md` (sin `any`/`as`/`interface`, §8 tamaños, ciclos, copy-paste) solo las aplica el Revisor a mano. CLAUDE.md lo marca como Tarea 0.
**Partición (Arquitecto, 2026-11-11):** 0a (tipos de tests, sin dependencias) → 0b (ESLint, 3 devDependencies) → después, a decidir: dependency-cruiser, jscpd, coverage-v8, husky/lint-staged, CI. Una a la vez.
**Aprobación WD (2026-11-11, "estoy de acuerdo"):** ✅ 0a ✅ 0b, incluida la instalación de `eslint`, `typescript-eslint`, `eslint-plugin-import` como devDependencies del server. 0b se despacha **después** del PASA de 0a.

---

## 0a — `tsconfig.test.json` + `npm run typecheck` (R20) (✅ aprobado WD, 2026-11-11)
**Problema:** `server/tsconfig.json` excluye `src/**/*.test.ts` y vitest no tipa → un error de tipos en un test pasa en verde (pasó en F3, hallazgo B1).
**Cambio:**
| Archivo | Cambio |
|---|---|
| `server/tsconfig.test.json` (nuevo) | `extends: "./tsconfig.json"`; `compilerOptions.noEmit: true`; `include: ["src"]` (todo `src`, para que vea los `.d.ts` globales como `src/types/express.d.ts`, nota F6c); `exclude: ["src/server.ts"]` (mismo que el build, **sin** excluir los tests). |
| `server/package.json` | script `"typecheck": "tsc --noEmit && tsc -p tsconfig.test.json"`. No se toca ningún otro script ni dependencia. |
**Fuera de alcance:** `build`/`tsconfig.json` (el build sigue sin compilar tests); `vitest.config.ts` (fuera de `src`, no se incluye); la clave `typeRoots` que hoy está fuera de `compilerOptions` en `tsconfig.json` (no tiene efecto; se anota para la barrida, no se toca aquí).
**Si `typecheck` encuentra errores en tests existentes:** se corrigen **solo los tipos** del test, sin cambiar ningún esperado; si un fix exigiera cambiar un esperado, se para y se reporta.
**Tests:** no aplica (configuración). Verificación: `npm run typecheck` → 0 errores; prueba negativa temporal (un error de tipos a propósito en un test → `typecheck` falla; luego se quita); `npm run build` y `npm test` siguen igual.
**Flujo:** Implementador → Revisor (Tests no aplica; el Revisor corre la verificación).
**Criterios (Revisor):** `typecheck` revisa src + tests y sale 0; la prueba negativa falla como debe; `build` no emite tests; nada más cambia.
**Resultado 0a:** ✅ PASA (Revisor, 2026-11-11). `server/tsconfig.test.json` nuevo + 1 línea en `server/package.json`. `npm run typecheck` 0 (34/34 tests + `src/types/express.d.ts`); prueba negativa → exit 2 (TS2322); `build` 0 sin `.test.js` en `dist`; vitest 34 / 578 OK. Hereda `strict`/`exactOptionalPropertyTypes`/`noUnusedLocals`. Sin hallazgos ni desviaciones. **Cierra R20.**

## 0b — ESLint (✅ aprobado WD, 2026-11-11)
**Objetivo:** que las reglas mecánicas de CLAUDE.md §1/§8/§13/§22 las marque una herramienta, no solo el Revisor a mano.
**Dependencias (devDependencies de `server/`, versión exacta pinneada, `npm install -D --save-exact`, §13):** `eslint` (v9, flat config) y `typescript-eslint`. **`eslint-plugin-import` NO se instala en 0b:** con imports ESM `.js` que apuntan a `.ts`, `import/no-cycle` necesita además `eslint-import-resolver-typescript` (un 4.º paquete que WD no aprobó). Los ciclos los cubrirá **dependency-cruiser** (siguiente pieza), que entiende TS sin resolver extra. Tras instalar: `npm audit` (reportar high/critical) y anotar las versiones exactas en el aviso.
**Config `server/eslint.config.js`** (ESM, `"type": "module"`):
- Archivos: `src/**/*.ts`. Ignorar `dist/`, `node_modules/`.
- Typed linting con `parserOptions.project: "./tsconfig.test.json"` (cubre src + tests; `projectService` usaría `tsconfig.json`, que excluye tests).
- Reglas (`error`):
  | Regla | Valor | CLAUDE.md |
  |---|---|---|
  | `@typescript-eslint/no-explicit-any` | — | §1 |
  | `@typescript-eslint/consistent-type-assertions` | `{ assertionStyle: "never" }` (permite `as const`) | §1 |
  | `@typescript-eslint/consistent-type-definitions` | `"type"` | §1 |
  | `@typescript-eslint/naming-convention` | types/typeLike `PascalCase`; funciones `camelCase`; variables `camelCase` \| `UPPER_CASE` \| `PascalCase` (modelos Mongoose como `Message`) | §1/§11 |
  | `@typescript-eslint/no-floating-promises` | — | §13 |
  | `max-lines-per-function` | `{ max: 50, skipBlankLines: true, skipComments: true }` | §8 |
  | `complexity` | 10 | §8 |
  | `max-depth` | 4 | §8 |
  | `max-params` | 4 | §8 |
  | `max-lines` | `{ max: 300, skipBlankLines: true, skipComments: true }` | §8 |
  | `no-console` | — | §22 |
- Excepciones (explícitas en la config, con comentario del porqué):
  - `src/types/express.d.ts`: `consistent-type-definitions` off (declaration merging, §1).
  - `src/**/*.test.ts` y `src/__tests__/**`: `max-lines-per-function` off (los `describe` son largos por naturaleza). El resto de reglas aplica igual.
**Scripts (`server/package.json`):** `"lint": "eslint"` (se usa con archivos: `npm run lint -- src/x.ts src/y.ts`) y `"lint:all": "eslint src"` (solo informativo).
**Alcance (decisión WD):** se exige **0 errores en los archivos que toca cada tarea**; el legado no se arregla en 0b. Ni husky/lint-staged ni CI todavía.
**Verificación (Implementador, y la repite el Revisor):**
1. `npm run lint -- <archivos nuevos/modificados en spec-00, spec-00-F1 y 0a dentro de server/src>` → reportar los errores que salgan **por archivo y regla, sin arreglarlos** (si los hay, el Arquitecto decide una tarea aparte).
2. `npm run lint:all` → solo el total de errores por regla (línea base del legado).
3. Prueba negativa: un archivo temporal con `any`, `as string`, `interface` y `console.log` → 4 errores; se borra después.
4. `typecheck`, `build` y `test` siguen igual.
**Fuera de alcance:** `client/`; Prettier; arreglar errores encontrados; dependency-cruiser, jscpd, coverage, husky, CI.
**Flujo:** Implementador → Revisor (Tests no aplica).
**Resultado 0b:** ✅ PASA (Revisor, 2026-11-11). `server/eslint.config.js` nuevo; `server/package.json` (+`eslint` 9.39.5, +`typescript-eslint` 8.72.2, exactas; scripts `lint`/`lint:all`); lock +98 paquetes (0 quitados, 0 versiones cambiadas). `npm audit`: sin high/critical **nuevos** (nuevos: 6 moderate en la cadena de typescript-eslint). Excepciones verificadas con `--print-config`. Prueba negativa → 4 errores (+`no-floating-promises`); `as const` permitido. typecheck 0 · build 0 · vitest 34 / 578.
- Punto 1 (50 archivos tocados): **12 errores en 3 archivos** — `broadcast.controller.ts:39-124` (`broadcastWeeklyTip`, legado), `index.ts:19,21,26` (`console` legado), `broadcast.send.test.ts:378` (`max-lines`).
- Punto 2 (línea base del legado): **296 errores en 39 de 151 archivos**.
Recomendaciones del Revisor: **R33** `src/server.ts` da parse error en `lint:all` (está excluido del tsconfig) → agregarlo a `ignores`. **R34** `broadcast.send.test.ts` 378 líneas > 300 → partirlo o excepción de `max-lines` en tests. **R35** tarea aparte para los 12 errores de los archivos tocados.
**Hallazgo del Arquitecto (`npm audit` del server, preexistente, no de 0b):** 12 high + 3 critical ya en HEAD. Con arreglo compatible (sin cambio mayor): `multer`, `mongoose`, `body-parser`, `proxy-addr` (critical, vía express), `follow-redirects` (usado por axios en la descarga de media), `brace-expansion`, `source-map-js`, `vite`. Requieren cambio mayor: `vitest` (+`tinypool`, critical, solo dev) → 5.x. Sin arreglo: `apollo-server-core` y `@graphql-tools/*` (Apollo Server 3, deprecado → migrar a `@apollo/server` 4/5 es tarea grande). → propuesta a WD: tarea de dependencias **después** del deploy.
**Criterios (Revisor):** solo 2 devDependencies nuevas y pinneadas (sin `^`), `npm audit` sin high/critical nuevos; la config refleja la tabla; excepciones solo las 2 declaradas; prueba negativa da los 4 errores; `typecheck`/`build`/`test` iguales; reporte de los puntos 1 y 2 entregado.

---

## 0c — limpieza de los 12 errores de ESLint en archivos tocados (R33, R34, R35) (✅ aprobado WD, 2026-11-11: "manda el punto 3")
**Objetivo:** que los archivos tocados en spec-00 / F1 / Tarea 0 queden con **0 errores** de `npm run lint`, sin cambiar lo que hace el bot ni el panel.

### Parte A (Implementador) — `broadcastWeeklyTip` (`server/src/controllers/broadcast.controller.ts:39-124`)
Hoy: ~85 líneas, ternarios anidados, `(req as any)`, `(r as any)`, `console.error`, query cruda en el controller (§7), types en el controller (§2). Mismo patrón que `sendBroadcast` (T8):
- **Controller delgado:** `parse → destinatarios → subir imagen + guardar preview → enviar → 200`; errores con `next(err)` (errorHandler).
- **Entrada:** `parseWeeklyTipBroadcastInput(body, file)` en `server/src/mappers/broadcastInput.mapper.ts` (o archivo propio si ese pasa de 300 líneas). `file` tipado como `Express.Multer.File | undefined` (sin `as`). Reglas iguales a hoy, mismos mensajes: sin archivo/buffer → nuevo code `HEADER_IMAGE_REQUIRED` = `"headerImage is required"`; mimetype no `image/` → `INVALID_IMAGE_TYPE`; size > tope → `IMAGE_TOO_LARGE`; audiencia → **reusar** el parseo de audiencia del broadcast (`INVALID_AUDIENCE`, mismo mensaje).
- **Destinatarios:** **reusar** `findBroadcastRecipients(audience)` (mismo filtro `buildAudienceFilter` y mismo tope 5000 → `TOO_MANY_RECIPIENTS`). Nada de query en el controller.
- **Preview + envío:** al service `server/src/services/broadcast.service.ts` (≤300 líneas; si no cabe, `weeklyTipBroadcast.service.ts`): guardar preview en `uploads/template` → `mediaUrl` `/uploads/template/<archivo>`; envío **secuencial con 700 ms** entre destinatarios (NO cambiar a concurrente: es el ritmo actual de plantillas), `saveOutgoingMessage` igual que hoy, máx. 50 `failures` (reusar `recordFailure`/`MAX_REPORTED_FAILURES` si encaja).
- **Types:** `WeeklyTipBroadcastResult` (y lo que nazca) → `server/src/types/broadcast.types.ts`; `WeeklyTipAudience` se reemplaza por `BroadcastAudience` (igualdad genuina). Nuevo code en `BroadcastErrorCode` + `BROADCAST_ERROR_MESSAGES`.
- **Contrato (lo que cambia, declarado):** los 400 ahora traen además `code` (aditivo, como T8); el 500 pasa de `"Error sending weekly tip broadcast"` a `"Error interno del servidor"` del errorHandler, con log seguro (sin `console`). Ruta, campo `headerImage`, mensajes de 400 y forma del 200 **iguales**.
- **Orden de pasos a preservar:** validar entrada → destinatarios (el 400 de >5000 sale **antes** de subir nada; hoy sale después de subir la imagen y guardar el preview: **este reordenamiento sí se acepta**, evita subir a Meta para nada) → subir a Meta → preview → envío.

### Parte B (Implementador) — `server/src/index.ts` + R33
- `index.ts:19,21,26`: `console.*` → `createLogger("server")` (`utils/logger.ts`); el `catch` de `main` loguea con `toSafeErrorFields(e)` y conserva `process.exit(1)`. Textos equivalentes.
- **R33:** `server/eslint.config.js` → agregar `src/server.ts` a `ignores` (archivo legado comentado, excluido del tsconfig), con comentario.

### Parte C (Tests) — R34 + cobertura de la Parte A
- **R34:** partir `server/src/__tests__/broadcast.send.test.ts` (378 líneas) en 2 archivos ≤300 por tema (p.ej. contrato/400 y envío/disco), **sin cambiar ningún esperado**, mismo número de tests.
- Tests nuevos `broadcast.weeklyTip.test.ts` (supertest sobre la ruta real; `whatsapp.service`/BD como colaboradores): cada 400 con su mensaje y `code`; >5000 destinatarios → 400 **sin** subir a Meta; 200 con la forma `{ audience, recipients, sent, failed, failures }`; envío secuencial (no más de 1 en vuelo; `sleep` stubeado); fallo de un destinatario → `failed` + `failures` (tope 50); `saveOutgoingMessage` con `mediaUrl` `/uploads/template/…` y `type: "template"`; error inesperado → 500 genérico sin `console`.
- Puros del mapper nuevo.

**Fuera de alcance:** los otros 284 errores del legado; `sendWeeklyTip` de `messages.controller.ts`; R29 (riesgo aceptado).
**Flujo:** Implementador (A+B) → Tests (C) → Revisor.
**Criterios (Revisor):** `npm run lint -- <los 50 archivos del punto 1 de 0b + los nuevos>` → **0 errores**; contrato igual salvo lo declarado; ningún esperado previo cambió; typecheck 0; build 0; suite verde.

**Resultado 0c:** ✅ PASA (Revisor, 2026-11-11, tras 1 NO PASA). 
- A: `broadcastWeeklyTip` delgado (parse → `findBroadcastRecipients` → `uploadWeeklyTipHeader` → `deliverWeeklyTip` → `next(err)`); mapper `parseWeeklyTipBroadcastInput` (sin `as`, reusa `assertValidImage`/`parseAudience`); service ≤175 líneas, secuencial + `sleep(700)` como HEAD; types en `broadcast.types.ts`; code `HEADER_IMAGE_REQUIRED`. Contrato igual a HEAD salvo lo declarado (`code` en 400, 500 genérico, >5000 antes de subir).
- B: `index.ts` con `createLogger` + `toSafeErrorFields`, `process.exit(1)` intacto; `src/server.ts` en `ignores`.
- C: `broadcast.send` partido en 2 (38 = 25 + 13, mismos títulos/aserciones; helpers en `broadcastHarness`); nuevos `broadcast.weeklyTip.test.ts` (22) + 15 puros del mapper. Desviación aceptada: `fetch` en vez de supertest.
- Hallazgo corregido en el ciclo: B1 `export type` en helpers de test → `__tests__/helpers/broadcastTest.types.ts`. R36 aplicado.
- lint 55 archivos tocados **0** · `lint:all` 296 → 283 · typecheck 0 · build 0 · vitest 36 / 615.
**R37 (comentario):** la cabecera de `types/broadcast.types.ts:2` decía que los types de weekly-tip "siguen en su controller". ✅ Cerrado (Revisor, 2026-11-11): cabecera corregida, solo cambió el comentario; lint 0 · typecheck 0. **0c sin pendientes.**

---

## 0d — dependency-cruiser (capas §5 + ciclos) (✅ aprobado WD, 2026-11-11: "seguimos con código", respuesta a "lo siguiente es dependency-cruiser y necesito tu aprobación")
**Objetivo:** que la frontera de capas de CLAUDE.md §5 y los ciclos de imports (lo que `import/no-cycle` no cubre, ver 0b) los revise una herramienta.
**Dependencia:** `dependency-cruiser` (devDependency de `server/`, `npm install -D --save-exact`). Tras instalar: `npm audit` (sin high/critical **nuevos**) y versión exacta en el aviso. Ningún otro paquete.
**Capas reales del server hoy** (no hay `graphql/`, `modules/` ni `interfaces/`): `routes → controllers → services | flows → models`; puros: `mappers`, `utils`, `shared`, `types`, `errors`, `config`; `middleware` es entrada.
**Config `server/.dependency-cruiser.cjs`:**
- `options`: `tsConfig: { fileName: "tsconfig.json" }` (resuelve los imports `.js` → `.ts`), `tsPreCompilationDeps: true` (ve los `import type`), `doNotFollow: node_modules`, `exclude: ["src/__tests__", "\\.test\\.ts$", "src/server.ts"]`.
- `forbidden` (todas `error`, cada una con `comment` que cite la sección de CLAUDE.md):
  | Nombre | Desde | No puede importar | Notas |
  |---|---|---|---|
  | `no-circular` | todo `src` | ciclo | §5 |
  | `no-inner-to-entry` | `services`, `flows`, `models`, `mappers`, `utils`, `shared`, `types`, `errors`, `config` | `controllers/`, `routes/`, `middleware/` | §5 "module → controllers prohibido" |
  | `models-innermost` | `models` | `services/`, `flows/` | §5 model es lo más interno |
  | `pure-no-io` | `mappers`, `utils`, `shared`, `types`, `errors` | `services/`, `flows/`, `models/` | `dependencyTypesNot: ["type-only"]` (un `import type` de un model sí se permite, §2) |
  | `onboarding-domain-pure` | `src/modules/onboarding/(domain\|application)` | `infrastructure/`, `@aws-sdk`, `aws-sdk`, `mongoose`, `axios`, `express` | §16; hoy no hay archivos, queda lista para la fase de onboarding |
**Legado:** generar la línea base con `depcruise-baseline` → `server/.dependency-cruiser-known-violations.json`; el check usa `--ignore-known`, así **solo fallan violaciones nuevas**. Reportar las conocidas **por regla y archivo, sin arreglarlas** (el Arquitecto propone tarea aparte).
**Scripts (`server/package.json`):** `"deps:check": "depcruise src --config .dependency-cruiser.cjs --ignore-known"`, `"deps:baseline": "depcruise-baseline src --config .dependency-cruiser.cjs"`.
**Verificación:**
1. `npm run deps:check` → 0 violaciones nuevas.
2. Pruebas negativas temporales (se borran después): un archivo en `services/` que importa de `controllers/` → falla `no-inner-to-entry`; dos archivos en `utils/` que se importan mutuamente → falla `no-circular`; un `import type` de un model en un mapper → **no** falla.
3. `typecheck`, `lint` (sobre la config si aplica), `build` y `test` siguen igual.
4. Actualizar la nota de **Toolchain (estado)** de `CLAUDE.md` → **la hace el Arquitecto** tras el PASA, no el Implementador.
**Fuera de alcance:** arreglar violaciones del legado; jscpd, coverage, husky, CI; `client/`.
**Flujo:** Implementador → Revisor (Tests no aplica).
**Criterios (Revisor):** 1 devDependency nueva y pinneada; reglas = tabla; línea base generada y reportada; las 3 pruebas negativas se comportan como se espera; resto del toolchain igual.

**Resultado 0d:** ✅ PASA (Revisor, 2026-11-11). `server/.dependency-cruiser.cjs` (5 reglas `error` con `comment`), `server/.dependency-cruiser-known-violations.json` (línea base), `package.json` (+`dependency-cruiser` 18.7.2 exacta; `deps:check`/`deps:baseline`). `deps:check` exit 0. Pruebas negativas en copia de `src` (repo intacto): services→controllers ✘, ciclo en utils ✘, `import type` de model en mapper ✔, import de valor ✘, model→service ✘, onboarding/domain → infrastructure/mongoose/axios/express ✘. `npm audit` idéntico a 0b. typecheck 0 · build 0 · vitest 36 / 615 · lint tocados 0.
**Línea base del legado (5 conocidas):**
1. `no-circular`: `controllers/webhookController.ts` ↔ `services/webhookWorker.service.ts`.
2. `no-inner-to-entry`: `services/webhookWorker.service.ts:5` importa `processIncomingMessage` de `controllers/webhookController.ts` (la lógica de procesar un mensaje vive en el controller).
3–4. `pure-no-io`: `mappers/clienteCreditoCsv.mapper.ts:10-11` importa `normalizeCreditNumber` (`services/credit.service.ts`) y `normalizeTo` (`services/waid.service.ts`).
5. `pure-no-io`: `mappers/pilotoBoton.mapper.ts:12` importa `normalizeText` (`services/router.service.ts`).
→ 3–5 son helpers puros alojados en services (moverlos a `utils/`). 1–2 requieren sacar `processIncomingMessage` del controller a un service (tarea más grande). Propuestas a WD.
**R38:** el lock subió 2 paquetes existentes: `acorn` 8.18.0→8.19.0 (dev) y `semver` 7.8.5→7.8.6 (**producción**, vía `jsonwebtoken`; patch). No declarado por el Implementador. → informar a WD; recomendación: aceptar (patch, sin cambio de API).
**R39:** `dependency-cruiser` pide Node `^22 || ^24 || >=26`. Si Render usa Node 20, el install solo avisa (`EBADENGINE`) y el check no corre ahí (no se corre en Render de todos modos). → WD confirma la versión de Node en Render; más adelante fijar `engines`.
`CLAUDE.md` Toolchain (estado) actualizado por el Arquitecto.
**Decisiones WD (2026-11-11):** ✅ mover los 3 helpers puros a `utils/` ("para concentrar ahí todos los utils de normalización"); ✅ el cambio grande (1–2) va **tests primero, refactor después** → `spec-02`. R39: WD no necesita reportar la versión de Node (no afecta hoy); se revisa cuando toque la tarea de actualizar dependencias. R38 (`semver` patch): sin objeción de WD, queda en el lock.

---

## 0e — helpers de normalización a `utils/normalize.ts` (cierra las conocidas 3–5 de 0d) (✅ aprobado WD, 2026-11-11)
**Objetivo:** que los mappers no importen services (§5, regla `pure-no-io`) y que las normalizaciones vivan juntas.
**Cambio:**
| Archivo | Cambio |
|---|---|
| `server/src/utils/normalize.ts` (nuevo) | Cabecera + TSDoc. Se **mueven** (cuerpo idéntico, sin cambiar comportamiento) `normalizeText` (de `services/router.service.ts:30`), `normalizeCreditNumber` (de `services/credit.service.ts:4`) y `normalizeTo` (de `services/waid.service.ts:5`, con tipo de retorno `string` explícito). Nombres **sin cambiar** (renombrar `normalizeTo` tocaría 7 archivos legado). |
| `services/router.service.ts`, `credit.service.ts`, `waid.service.ts` | Se borra la definición y queda `export { … } from "../utils/normalize.js"` para que los demás que ya los importan de ahí (flows, controllers, services, tests) **no cambien**. Si el propio service lo usa internamente, `import` desde utils. Nada más se toca en esos archivos. |
| `mappers/clienteCreditoCsv.mapper.ts`, `mappers/pilotoBoton.mapper.ts` | Importan desde `utils/normalize.js`. En `pilotoBoton.mapper.ts:20` se quita el `as` (narrowing o tipo derivado) porque el archivo se toca y es chico. |
| `server/.dependency-cruiser-known-violations.json` | Regenerar con `npm run deps:baseline` → quedan **2** conocidas (las del webhook). |
**Excepción explícita de lint (decisión del Arquitecto):** los 3 services traen errores legado en **otras** funciones que no se tocan (`upsertCredits`, `detectIntent`, `buildReply`, `waIdFromBody`, `interface CreditRow`…). En esta tarea solo se exige: **0 errores nuevos** en esos 3 archivos (comparar el conteo contra HEAD) y **0 errores** en `utils/normalize.ts` y los 2 mappers. Esas funciones legado van a la barrida / spec-02.
**Tests (Tests):** `utils/normalize.test.ts` con la regla de negocio de cada helper (acentos, letras repetidas, signos y espacios; solo dígitos del número de crédito, `null`/`undefined` → `""`; `521` + 13 dígitos → `52…`, otros sin cambio). Los tests existentes (`router.service.test.ts`, `waid.service.test.ts`) siguen verdes **sin cambios** (prueban que el re-export funciona).
**Flujo:** Implementador → Tests → Revisor.
**Criterios (Revisor):** `deps:check` 0 y línea base con 2 conocidas; los cuerpos movidos son idénticos (diff); ningún importador legado cambió salvo los 2 mappers; lint según la excepción; typecheck 0; build 0; suite verde.

**Resultado 0e:** ✅ PASA (Revisor, 2026-11-11). Nuevo `utils/normalize.ts` + `normalize.test.ts` (34); los 3 services quedan con import + re-export; los 2 mappers importan de utils (`pilotoBoton.mapper.ts` sin `as`, type guard con `hasOwnProperty`); línea base regenerada → **2 conocidas** (webhookController ↔ webhookWorker, spec-02).
- Cuerpos idénticos a HEAD salvo el regex de acentos: `/[̀-ͯ]/g` → `/[\u{0300}-\u{036f}]/gu` (mismo rango, todo en el BMP → equivalente; tests cubren ambos bordes). `normalizeTo` con `: string`.
- Lint vs HEAD: router 5→5, credit 10→10, waid 2→2 (legado, mismas reglas); pilotoBoton 1→0; nuevos 0. Importadores legado sin cambios (re-export probado con `toBe`).
- deps:check 0 nuevas · typecheck 0 · build 0 · vitest 37 / 649.
- **R40 (menor):** en `router.service.ts` el import nuevo quedó a mitad del archivo (después de `type Intent`); subirlo cuando se toque el archivo.
- Proceso: WD borró a mano 3 líneas en `router.service.ts` (Edit no podía con el carácter combinante); resultado verificado por el Revisor.
