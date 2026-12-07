# Spec 03b · Paso 2c — Carga y listado de créditos: handlers delgados, service, DTO y panel

**Origen:** spec-03b, decisiones D1/D3 (WD, 2026-12-01: "sí cuentan. Va todo junto").
**Estado:** ✅ aprobado WD (2026-12-01): D-a opción 1 (solo campos de la tabla + `id`), D-b recomendación (funciones/types en inglés; campos de datos se quedan). Despachado 2c-1 (servidor).
**Regla de alcance (WD):** el panel de créditos y su carga **se quedan** (no los reemplaza el flujo nuevo) → todo archivo tocado se corrige **completo**.

## Objetivo
Que la carga (CSV) y el listado de créditos cumplan CLAUDE.md: handlers delgados que delegan (§7), consulta en el service (§5), respuesta con DTO sin campos internos (§3, §23), y el panel tipado sin `as` ni `interface` (§1, §25).

## Problemas verificados
| Archivo | Problema |
|---|---|
| `server/src/controllers/credits.controller.ts` | `uploadCredits` mapea encabezados y valida columnas en línea; `listCredits` arma paginación/filtro y llama `Credit.find` directo (§7, §5). `listCredits` devuelve el documento crudo de Mongo (`_id` ObjectId, `__v`, timestamps) (§3, §23). |
| `server/src/services/credit.service.ts` (110 líneas) | 3 `interface` (`CreditRow`, `UpsertCreditsError`, `UpsertCreditsResult`) **exportadas desde un service** e importadas por `types/` y `mappers/` (§1, §2); `any` ×4 en el manejo del error de `bulkWrite`; `findCreditByNumber(raw: unknown)` y `upsertCredits(rows: unknown)` sin `*Input`; `upsertCredits` ~70 líneas (§8); sin TSDoc. |
| `server/src/mappers/creditsCsv.mapper.ts` | `alinearFila(columnKeys, cols)`, `prepararFilasCsv(columnKeys, dataRows)`, `ajustarResumenCsv(summary, filaOriginal, errores)`: parámetros sueltos (§2); nombres en español (§11). |
| `client/src/components/CreditsAdminPanel.tsx` (209 líneas) | `interface CreditsAdminPanelProps`; `(await res.json()) as CreditListResponse` y `as CreditUploadSummary` (§1: cast sin validar); usa `credit._id`. |
| `client/src/types.ts` (legado) | `CreditRecord`, `CreditListResponse`, `CreditUpload*` como `interface` dentro del archivo monolítico (§25). |

## Decisiones para WD
**D-a · Campos de la respuesta del listado (DTO)**
| | Opción 1 — **solo lo que muestra el panel (recomendada)** | Opción 2 — más fechas |
|---|---|---|
| Campos | `id` (string), `numeroCredito`, `nombre`, `clabe`, `referencia`, `activo` | lo de la 1 + `createdAt`, `updatedAt` en ISO |
| A favor | Mínimo necesario (§23); la tabla hoy muestra exactamente esos 5 + la llave | Útil si luego quieres "fecha de carga" en el panel |
| En contra | Agregar fechas después es otra tarea chica | Manda datos que nadie usa hoy |

**D-b · Idioma de los nombres (§11: identificadores en inglés)**
- **Recomendación:** en los archivos tocados, funciones y types pasan a inglés (`alinearFila` → `alignCsvRow`, `prepararFilasCsv` → `prepareCsvRows`, `ajustarResumenCsv` → `adjustCsvSummary`, etc.). **Los nombres de campos de datos se quedan** (`numeroCredito`, `recibidos`, `insertados`…): son el esquema de la BD y el contrato con el panel; cambiarlos es una migración aparte.
- Alternativa: renombrar también los campos de la respuesta (cambia más contrato con el panel; no lo recomiendo).

## Diseño
**Servidor (2c-1)**
| Archivo | Cambio |
|---|---|
| `server/src/types/credit.types.ts` | Mover aquí, como `type` con TSDoc: `CreditRow`, `UpsertCreditsError`, `UpsertCreditsResult`. Nuevos: `CreditListInput` (`page`, `pageSize`, `search`), `CreditListResult`, `CreditDto` (según D-a), `CreditListDto`, `FindCreditByNumberInput`, `UpsertCreditsInput`, y los `*Input` del mapper. Los consumidores (`clienteCredito.types.ts`, `creditsCsv.types.ts`, `creditsCsv.mapper.ts`, controller) importan desde aquí. |
| `server/src/services/credit.service.ts` | Archivo completo: `findCreditByNumber(input)`, `upsertCredits(input)` partido en piezas ≤50 líneas; nuevo `listCredits(input: CreditListInput): Promise<CreditListResult>` con la consulta (filtro con `escapeRegex` como hoy, paginación, `countDocuments` en `Promise.all`). El error de `bulkWrite` se lee con un **type guard** (sin `any`, sin `as`). TSDoc en todo. |
| `server/src/mappers/credit.mapper.ts` (nuevo) | `toCreditDto(input)` lean → DTO (`_id.toString()` → `id`). Puro. |
| `server/src/mappers/creditsCsv.mapper.ts` | Archivo completo: `*Input`, nombres en inglés (D-b); además **la lectura de encabezados y la validación de columnas obligatorias** que hoy hace `uploadCredits` pasan aquí como función pura (`readCsvHeader(input)` → columnas o faltantes, unión discriminada §9). |
| `server/src/controllers/credits.controller.ts` | Handlers **delgados** (D1): leen `req`, llaman una función con `*Input`, responden. La paginación de `req.query` se parsea en una función pura (mapper) con su `*Input`. Sin consultas ni armado de respuesta en el controller. |
| Tests del servidor | `credits.list.test.ts` (ya existe) + service + mappers. |

**Panel (2c-2)**
| Archivo | Cambio |
|---|---|
| `client/src/types/credit.types.ts` (nuevo) | `CreditDto`, `CreditListDto`, `CreditUploadSummary`, `CreditUploadError` como `type`, salen de `client/src/types.ts` (se borran de ahí). `CreditsAdminPanelProps` como `type`. |
| `client/src/lib/credit.ts` (nuevo) | Type guards `isCreditListDto(value: unknown)` / `isCreditUploadSummary(value: unknown)` que validan la respuesta en runtime (§1, §17). Sin `as`. |
| `client/src/components/CreditsAdminPanel.tsx` | Archivo completo: `type` en vez de `interface`, respuesta validada con los guards (si no valida → mensaje de error, no se pinta basura), `key={credit.id}`. |

**Orden y despliegue:** 2c-1 y 2c-2 se implementan y revisan en secuencia, y **se despliegan juntos** (el panel nuevo necesita el `id` del servidor nuevo).

## Cambio de comportamiento
- La respuesta de `GET /api/credits` deja de traer `_id`, `__v` y fechas (según D-a); trae `id`. Nada cambia para quien usa el panel.
- Si el servidor respondiera algo con forma inesperada, el panel muestra "Error al buscar créditos" en vez de fallar en silencio.

## Tests
- **Servidor:** `listCredits` (paginación, tope 100, búsqueda por dígitos, búsqueda literal con signos); `toCreditDto` (sin `_id`/`__v`; `id` string); `readCsvHeader` (faltantes, encabezados con acentos/espacios/`_`); `upsertCredits` (filas inválidas, errores parciales de `bulkWrite` leídos por el guard); handlers responden 400/200/500 igual que hoy.
- **Panel:** guards aceptan la forma correcta y rechazan faltantes/tipos incorrectos.
- Esperados existentes: solo cambian los que leían `_id` del listado (declarado, consecuencia de D-a).

## Criterios de PASA (Revisor)
- Reglas duras (bloqueantes): `*Input` en toda función nueva o tocada; cero regex fuera de `utils/`; cero duplicados; conceptos con type con nombre (`WaId` donde aplique); handlers delgados; **ningún `type`/`interface` exportado desde un service**; sin `any`/`as`/`interface` (servidor y panel); TSDoc; §8.
- Contrato: el DTO tiene exactamente los campos de D-a; `requireAuth` sigue en ambas rutas (§23); sin cambios a la ruta.
- Servidor: tsc 0 · typecheck 0 · lint 0 en archivos tocados (completos) · deps:check 0 · vitest verde.
- Panel: `cd client && npx tsc --noEmit` 0 · lint 0 en los archivos tocados.

## Ajuste de alcance 2c-1 (Arquitecto, 2026-12-01, a partir de duda del Implementador)
- **Corrección de clasificación:** `cliente.flow.ts` **se queda** (no lo reemplaza el flujo nuevo); se corrige completo en el **paso 2b**.
- `findCreditByNumber` (credit.service) conserva su firma **hasta el paso 2b**: sus llamadas están dentro de `handleClienteFlow` (que el 2b parte) y en `clienteCredito.service.ts`. Pendiente con cierre, no excepción. El resto de `credit.service.ts` sí se corrige completo en 2c-1.
- **Nuevo paso 2d — clientes de crédito y piloto:** `clienteCredito.service.ts` (parámetros sueltos, `//` en vez de TSDoc, nombres en español, retornos sin tipo) y sus llamadores que se quedan (`pilotoPago.flow.ts`, `pilotoRacha.flow.ts`, `pilotoTemplates.service.ts`), completos. Se hace después del 2b.
- **`models/Credit.ts`:** el setter de `numeroCredito` usa una regex propia (`/\D/g`) que duplica `normalizeCreditNumber` de `utils/normalize.ts` → entra al 2c-1: el setter usa la función de utils.

**2c-1 ronda 1 (Revisor, 2026-12-01): NO PASA** — 3 types duplicados: `CreditBulkWriteSummary` y `CreditsCsvLoadSummary` reescriben campos de `UpsertCreditsResult` (→ `Pick`); `CreditListResult`/`CreditListDto`/`CreditListInput` repiten la forma de página (→ una sola forma genérica de página). Todo lo demás cumple (handlers delgados, DTO exacto, `requireAuth`, 0 regex fuera de utils, vitest 1113/1113).
**Registrado para el 2d:** `CargaClientesCreditoResumen` tiene exactamente la forma de `UpsertCreditsResult` → derivarlo.
**Cambio menor aceptado:** si `bulkWrite` lanza un objeto que no es `MongoBulkWriteError` pero trae `writeErrors`, ahora se relanza (500) en vez de leerse como carga parcial. Solo el driver produce `writeErrors`; sin impacto práctico.

**Resultado 2c-1:** ✅ PASA (Revisor, 2026-12-01, ronda 2). Types fuera del service (`types/credit.types.ts`, `CreditPage<TItem>`, derivados con `Pick`), `shared/credit.constants.ts`, `mappers/credit.mapper.ts` (puro), `creditsCsv.mapper.ts` y `credit.service.ts` completos, handlers delgados, setter de `Credit` sin regex. tsc 0 · typecheck 0 · lint 0 (15 archivos) · deps:check 0 · vitest 50 / 1113 (verificado por el Arquitecto). Esperado cambiado: solo la forma del listado (D-a). Se quitó la rama "Fila inválida" de `upsertCredits` (inalcanzable con el type). **⚠️ No desplegar el 2c-1 sin el 2c-2.** Despachado 2c-2.

## Decisiones WD sobre el 2c-2 (2026-12-01)
- **Sin vitest en `client/`** (WD: "no veo por qué es necesario si ya tenemos nuestros test"). Los guards de `client/src/lib/credit.ts` quedan sin test automático; su respaldo es `tsc` del panel + revisión. Riesgo aceptado por WD.
- **Eventos de React = contrato del framework** (como D1), si son delgados y delegan a funciones con `*Input`. Escrito en CLAUDE.md §25.
- **§8 aplica al panel** (escrito en CLAUDE.md §25): `CreditsAdminPanel` (una función de 182 líneas) se parte en subcomponentes (carga del CSV, resumen de la carga, tabla con búsqueda), cada uno ≤50 líneas, en este mismo 2c-2. El eslint de `client/` recibe las reglas `max-lines-per-function` 50, `complexity` 10, `max-depth` 4, `max-params` 4, `max-lines` 300 (como el servidor).
- `client/src/types.ts` (legado, error de lint previo): fuera del 2c-2; se parte en su propia tarea (§25).
- **Lint del panel (Arquitecto, 2026-12-01):** con los umbrales §8, `npm run lint` de `client/` marca 21 errores del legado (App, BulkBroadcastPanel, ChatWindow, PaymentProofsPanel, PilotoPanel, PilotoTemplateModal, Sidebar, StatsPanel, WeeklyTipAdminPanel, types.ts). No bloquea el deploy (el build es `tsc && vite build`, sin lint; no hay CI). Se alinea con el servidor en este 2c-2: `lint` acepta archivos (exige 0 en los tocados) y `lint:all` queda informativo. **Tarea registrada: limpieza del panel** (componentes que se quedan, corregidos completos al tocarlos o en su tarea; `WeeklyTipAdminPanel` se va con la tarea 1).

**Resultado 2c-2:** ✅ PASA (Revisor, 2026-12-01, ronda 2 + scripts). `client/src/types/credit.types.ts`, `client/src/lib/credit.ts` (guards sin `as`), `CreditsAdminPanel.tsx` (37 líneas) + `client/src/components/credits/` (hooks y subcomponentes ≤50 líneas; resumen de carga sin duplicar), `.eslintrc.cjs` con umbrales §8, scripts `lint` (por archivo) / `lint:all` (informativo). `cd client && npx tsc --noEmit` 0 · lint 0 en los 7 archivos (verificado por el Arquitecto). **2c completo: desplegar 2c-1 + 2c-2 juntos.** Prueba manual WD: abrir Créditos, buscar, subir CSV con y sin columnas del piloto.
Nota (Revisor): en `client/` (ESLint 8), `npm run lint` sin archivos no revisa nada y sale 0 → anotado en CLAUDE.md (toolchain).
**Resultado lint-guard:** ✅ PASA (Revisor, 2026-12-01). `npm run lint` de `client/` sin archivos → mensaje de uso y exit 1; con archivos, igual que antes; `lint:all` y `build` sin cambio. Nota: usa `sh -c` (macOS/Linux; en Windows haría falta un script de Node).
