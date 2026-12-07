# Spec 03c — Preparación compartida de tests (sin bloques copiados)

**Origen:** deuda registrada en spec-03b (aprobada por WD 2026-12-01) + hallazgo del Revisor en spec-05 1b (bloque de mocks de la frontera de clientes copiado en 3 archivos nuevos).
**Estado:** decisión del Arquitecto (2026-12-01): se hace **ahora**, antes del PASA de spec-05 1b, en vez de aceptar más duplicación (regla dura 3, "sin excepciones"). Implementa: **Tests (1867)** — es infraestructura de pruebas.

## Problema
`vi.mock` no se puede importar desde un helper (vitest lo sube al inicio de cada archivo), así que cada archivo de test repite su bloque:
- **Escalera:** `vi.hoisted` + ~14 `vi.mock` + variables de entorno (~30 líneas) en `incomingMessage.text/buttons/prep/campaign.test.ts` (4 copias).
- **Frontera de clientes (spec-05 1b):** `vi.mock` de env, WhatsApp y 4–6 modelos (6–8 líneas) en los 3 archivos nuevos.
- **Servidor HTTP de prueba:** arranque repetido en 7 archivos de legado; ya existe `__tests__/helpers/httpTestServer.ts`.

## Diseño
- `server/vitest.config.ts` → `test.projects` (vitest 3.2): un proyecto por grupo con su `setupFiles`:
  - `escalera`: `src/__tests__/incomingMessage.*.test.ts` + `src/__tests__/setup/escalera.setup.ts`;
  - `clientes`: los archivos de spec-05 1b + `src/__tests__/setup/clientes.setup.ts`;
  - `unit`: el resto (sin setup).
  Cada archivo de test cae en **un solo** proyecto; `npm test` corre todos.
- Los setup contienen el bloque movido tal cual (mocks + entorno). Los tests acceden a los mocks importando los módulos simulados (`vi.mocked(...)`) o un helper de lectura; **ningún test vuelve a declarar `vi.mock` de lo que ya cubre su setup**.
- Los 7 archivos con servidor HTTP propio usan `helpers/httpTestServer.ts`.
- **Verificación obligatoria antes de migrar:** prueba negativa de que un `vi.mock` en `setupFiles` sí aplica a los archivos del proyecto (si no aplicara, se detiene y se reporta al Arquitecto; no se inventa un atajo).

## Criterios de PASA (Revisor)
- Cero bloques `vi.mock`/`vi.hoisted`/entorno repetidos entre archivos del mismo grupo; cero arranques de servidor HTTP fuera del helper.
- **Mismo número de tests antes y después** y **cero esperados cambiados** (refactor puro de pruebas).
- vitest verde (incluido orden aleatorio por proyecto) · typecheck 0 · lint 0 en tocados · helpers con `*Input`, sin `as`/`any`.
- Producción sin diff.

**Ampliación (Arquitecto, 2026-12-01, a partir de Tests):** ~9 archivos de legado del proyecto `unit` (app.uploads, app.cors, app.webhook, broadcast.*, media.*, mediaLogs…) repiten su bloque de entorno (`vi.hoisted` con `process.env` + `vi.mock('dotenv')`). Sin excepciones → **opción A**: 4º proyecto `app` con `setup/app.setup.ts` (entorno común + dotenv neutralizado). Los mocks propios de cada archivo y los valores de entorno particulares (p.ej. un `JWT_SECRET` distinto que mueve el esperado) se quedan en su archivo como sobreescritura explícita. Mismo total de tests, 0 esperados cambiados.

**Resultado 03c:** ✅ PASA (Revisor, 2026-12-01, ronda 2). `vitest.config.ts` con 4 proyectos (escalera 125 · clientes 79 · app 147 · unit 841 = 1192, igual que antes; verificado por el Arquitecto); 3 setup; `helpers/httpTestServer.ts` único (10 sitios + broadcastHarness); 0 esperados cambiados; producción sin diff. Sobreescrituras de entorno que mueven el esperado se quedan en su archivo, comentadas.
**Registrado (barrida de legado de tests):** funciones de apoyo con parámetros sueltos en archivos de test no tocados (`sign`, `postWebhook`, `getMedia`, `rawGet`, `postWeeklyTip`…): se corrigen al tocarse.
