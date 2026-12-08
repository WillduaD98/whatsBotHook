# spec-26: dependencias, fases 1 y 2 — APROBADO por WD (2026-12-08)

## Decisión de WD
> "apruebo fase 1 y 2, la 3 despues"

## Punto de partida (npm audit, 2026-12-08)
| Carpeta | Crít. | Altas | Mod. | Total |
|---|---|---|---|---|
| Raíz | 1 | 0 | 0 | 1 |
| server | 3 | 1 | 8 | 12 |
| client | 1 | 5 | 13 | 19 |

## Fase 1: quitar lo que no se usa
Se verificó con grep que ningún archivo lo importa (ni JS ni CSS).
- **client** (`dependencies`): `@apollo/client`, `graphql`, `jwt-decode`, `bootstrap`, `@popperjs/core`, `axios` y `react-router-dom`.
- **Raíz:**
  - `dependencies`: `@apollo/client` y `node-cron`;
  - `devDependencies`: `@types/cors`, `@types/node-cron`, `cross-env` y `nodemon`; este último solo lo usaba el script roto;
  - el script `"dev"`, que apunta a un `src/server.ts` que no existe.
- **server:** `@types/mongoose` (mongoose trae sus tipos) y la copia de `dotenv` en `devDependencies` (se queda en `dependencies`).
- **Antes de quitar cada una**, el Implementador confirma con grep, en todo el repo, que no hay ningún import, `require` o referencia en config (vite.config, index.html, scripts de package.json).

## Fase 2: parches sin saltar versión mayor
- **server:**
  - `mongoose` 8.24.13: **la importante**, alta en producción (bypass de sanitizeFilter/sanitizeProjection);
  - `axios` 1.22.0;
  - `typescript-eslint` 8.75.0;
  - `nodemon` 3.1.14;
  - `tsx` 4.23.15;
  - `@types/multer` 2.3.0;
  - `dependency-cruiser` 18.9.1.
- **client:** `lucide-react` 1.89.0 y `@types/react` 18.3.32.
- `npm audit fix` **sin `--force`** en las tres carpetas (cubre brace-expansion, source-map-js, cross-spawn y follow-redirects, si sigue).
- **Versiones fijas (§13):** en los 3 package.json, cada dependencia directa queda con la versión exacta instalada, sin `^` ni `~`. Se regeneran los lockfiles.
- **No entra ninguna versión mayor:**
  - las de la Fase 3 (vitest, vite, eslint del client) van después, por decisión de WD;
  - las de la Fase 4 (express 5, mongoose 9, react 19, TypeScript 7, dotenv 18, date-holidays 4) no se hacen.
- **`engines` de Node:** pendiente de que WD diga qué versión usa Render. No se agrega en esta tarea.

## Verificación
- **server:** typecheck, deps:check, lint de lo tocado (si aplica), la suite completa ×3 y `npm run build`.
- **client:** `npx tsc --noEmit` y `npm run build`.
- **Raíz:** `npm run build`, que es lo que corre Render (`render-build`).
- **npm audit antes y después** en las 3 carpetas. Lo que quede debe ser solo de la Fase 3 (vitest, vite/esbuild, eslint 8 del client y sus dependencias).
- **WD, después del deploy:** que el panel cargue, el login funcione, entre un mensaje al bot y se suba un CSV.
- **Node en Render (dato de WD, 2026-12-08):** 22.22. Es compatible con todo lo de las fases 1, 2 y 3 (vite 8 y vitest 5 piden ≥20.19).
  - En la compu de WD corre Node 26, distinto de producción.
  - **Propuesta pendiente de OK:** fijar `"engines": { "node": "22.x" }` en el package.json de la raíz y agregar `.node-version` con `22`, para que Render y local usen la misma versión.
- **Las 12 vulnerabilidades del log de Render** son las del server: Render instala el server con `--include=dev` para poder compilar. Después de spec-26 deben quedar solo las de la Fase 3 (vitest, de desarrollo).
- **Pregunta de WD: ¿subir producción a la versión de su compu?** El Arquitecto recomienda **Node 26**, pendiente de su OK.
  - **Por qué:**
    - Node 26 es LTS activo desde oct-2026 y tiene soporte hasta abr-2029;
    - Node 22 está en mantenimiento y termina en abr-2027, en 4 meses;
    - la suite completa ya corre en Node 26 en local;
    - bcrypt 6 usa N-API con binarios precompilados que sirven en cualquier versión de Node.
  - **Cómo:** `"engines": { "node": "26.x" }` en el package.json de la raíz y `.node-version` con `26`.
  - **Riesgo:** bajo. Si el primer deploy falla, se regresa a 22 cambiando esas 2 líneas.
- **✅ Node 26 aprobado por WD (2026-12-08). Cita:** "si, agregalo con node 26".
  - Entra en spec-26: `"engines": { "node": "26.x" }` en el package.json de la raíz y un archivo `.node-version` en la raíz con `26`.
  - El Revisor verifica las 2 líneas. WD confirma en el log del siguiente deploy: "Using Node.js version 26.x".
- **Inventario del Implementador aprobado (2026-12-08):** grep limpio, versiones exactas listadas y `--ignore-scripts` en la raíz para no disparar el hook `install`.
  - **Deuda para la Fase 3:** `@types/node` 20.x no corresponde a Node 26. Es un salto de versión mayor de tipos, así que queda fuera de esta tarea.
- **IMPL LISTO.** npm audit pasa de 1/0/0 a 0/0/0 en la raíz, de 3/1/8 a 2/0/3 en el server y de 1/5/13 a 0/1/12 en el client.
  - **Decisión del Arquitecto:** `nodemon` regresa a **3.1.11**, la versión de antes. La 3.1.14 arrastra un minimatch 10.2.6 con aviso moderado, y la 3.1.11 no lo tiene. Es solo de desarrollo y el cambio no aporta nada a cambio de una alerta más.

## ✅ PASA FINAL del Revisor (2026-12-08)
- **Audit después:** raíz 0; server 2 críticas / 1 moderada (vitest, Fase 3); client 1 alta / 12 moderadas (vite, esbuild y eslint 8, Fase 3).
- **Builds** en 0 y suite 3774/3774 ×6. Hubo fallas intermitentes por timeout con la máquina cargada, no por el cambio.
- **WD:** deploy con "Using Node.js version 26.x" y pruebas de panel, login, bot y CSV.
