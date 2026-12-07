# Spec 03b — Corrección: normalización de texto en `utils/` y type del concepto "palabra de campaña"

**Origen:** observación de WD (2026-12-01) sobre la tarea 0 (spec-03), confirmada por el Arquitecto en el código.
**Estado:** ✅ aprobado WD (2026-12-01): sin excepciones; reglas escritas en CLAUDE.md §2 (entrada `*Input`) y §4 (toda regex en `utils/`).

## Problema (verificado)
1. **Transformaciones de texto duplicadas (viola §6 y §4 "helpers genéricos → utils/"):**
   - "quitar todo lo que no sea letra o número" (`.replace(/[^a-z0-9]/g, "")`) aparece 3 veces en `mappers/incomingText.mapper.ts` (L50, L68, L79) y otra en `flows/preSolicitud.flow.ts:83`.
   - "minúsculas + sin acentos" está en `toMenuCandidate` (`incomingText.mapper.ts:44`), en `normalizeText` (`utils/normalize.ts`) y repetida a mano en `flows/preSolicitud.flow.ts:79-82`.
   - `exitTextNormalized` en `preSolicitud.flow.ts:79-86` es una copia de `toExitCandidate` (`incomingText.mapper.ts`).
   - `utils/normalize.ts` ya existe para esto (spec-01 tarea 0e) y no se usó. **Falla del spec-03 (no lo pidió) y del Revisor (lo marcó como recomendación, debió ser bloqueante).**
2. **El concepto "palabra de campaña" aparece como `string` / `string | null` suelto** en `IncomingTextSignals`, `matchCampaignKeyword`, `recordCampaignTouchSafely` y `recordCampaignTouch`, mientras el type `CampaignKeyword` de `shared/campaign.constants.ts` no lo usa nadie.

## Cambio
| Archivo | Qué |
|---|---|
| `server/src/shared/text.types.ts` (nuevo) | `TextInput = { text: string }` con TSDoc: entrada de las funciones de normalización de `utils/` (las usan varios dominios → `shared/`, §2). |
| `server/src/utils/normalize.ts` | Funciones puras con TSDoc, una por transformación, con sus regex como **constantes nombradas** del archivo: `stripAccents(input: TextInput)` (minúsculas + trim + sin acentos), `toCompactText(input: TextInput)` (solo `[a-z0-9]`), `toExitCandidate(input: TextInput)` (compacto + `z→s`, `v→b`, letras repetidas a una; se **mueve** desde el mapper). `normalizeText` pasa a `normalizeText(input: TextInput)` y usa `stripAccents` (mismo resultado). |
| Llamadores de `normalizeText` / `toMenuCandidate` / `toExitCandidate` | `services/router.service.ts`, `services/coverage.service.ts`, `flows/cliente.flow.ts`, `flows/renovacion.flow.ts`, `mappers/pilotoBoton.mapper.ts`, `mappers/incomingText.mapper.ts`: solo cambia la llamada a `fn({ text })`. Mecánico, sin otra lógica. |
| `server/src/mappers/incomingText.mapper.ts` | `toMenuCandidate` / `toExitCandidate` / los 3 `replace` se reemplazan por las de `utils/normalize.ts` (re-export si algún archivo los importa de aquí, como hizo 0e). Cero regex de normalización en el mapper. |
| `server/src/flows/preSolicitud.flow.ts` | `exitTextNormalized` → `toExitCandidate(...)` de utils. Solo esas líneas. |
| `server/src/types/campaign.types.ts` (nuevo) | `type CampaignKeyword = string` con TSDoc ("palabra del catálogo de campaña, en MAYÚSCULAS; texto libre porque la tarea 0b la hace configurable desde el panel"). |
| `server/src/shared/campaign.constants.ts` | Se quita el `type CampaignKeyword` derivado (sin uso); `CAMPAIGN_KEYWORDS` queda como `readonly CampaignKeyword[]`. |
| `server/src/types/campaign.types.ts` | Además, la entrada de cada función como `*Input` (convención del repo: `CalculoCuotaInput`, `IncomingMessageRecordInput`, `ProcessIncomingMessageInput`): `CampaignKeywordMatchInput = { compactText: string; catalog: readonly CampaignKeyword[] }`, `CampaignTouchInput = { waId: string; keyword: CampaignKeyword }`, `CampaignTouchAttemptInput = { waId: string; keyword: CampaignKeyword \| null; messageId: string \| undefined }`. Todos con TSDoc. |
| `mappers/incomingText.mapper.ts`, `services/campaignTouch.service.ts`, `services/incomingMessage.service.ts` | Firmas: `matchCampaignKeyword(input: CampaignKeywordMatchInput): CampaignKeyword \| null`, `recordCampaignTouch(input: CampaignTouchInput): Promise<void>`, `recordCampaignTouchSafely(input: CampaignTouchAttemptInput): Promise<void>`. `IncomingTextSignals.campaignKeyword: CampaignKeyword \| null`. Cero tipos primitivos sueltos del concepto "palabra de campaña". |

**Sin cambio de comportamiento.** Los mismos textos dan los mismos resultados.

**Reglas aplicadas (CLAUDE.md §2 y §4, WD 2026-12-01, sin excepciones):** toda función nueva o tocada recibe un `*Input` de su archivo de types (también las de un parámetro y las privadas); toda regex en `utils/`. Las regex del legado en archivos **no tocados** quedan para la barrida (alcance de CLAUDE.md); en archivos tocados, las funciones tocadas cumplen completas.

## Tests
- Tests existentes que llaman `normalizeText`/`toExitCandidate`/`toMenuCandidate` (`normalize.test.ts`, `router.service.test.ts`, `incomingText.mapper.test.ts`) solo ajustan la llamada a `fn({ text })`; **sus esperados no cambian**.
- `utils/normalize.test.ts`: casos de `stripAccents`, `toCompactText`, `toExitCandidate` (mayúsculas, acentos, signos, z/v, repetidas, vacío). Se mueven los de `toExitCandidate` del test del mapper.
- **Ningún esperado existente cambia** (refactor puro): toda la suite verde, incluido `incomingMessage.*`, `preSolicitud`, `router.service`.

## Criterios de PASA (Revisor)
- **Bloqueante:** cualquier función nueva o tocada sin `*Input` de un archivo de types (sin excepciones).
- **Bloqueante:** cualquier regex de normalización de texto fuera de `utils/normalize.ts` en los archivos tocados; cualquier transformación duplicada (§6).
- `grep -rn "replace(/\[\^a-z0-9\]/g" server/src` → solo en `utils/` (y los 2 usos de extensión de archivo en `utils/upload.ts` y `mappers/incomingMessage.mapper.ts:139`, que son otra cosa: se dejan, fuera de alcance).
- 0 `any`/`as`/`interface`; types en `*.types.ts`; TSDoc; §8.
- tsc 0 · typecheck 0 · lint 0 en tocados · deps:check 0 · vitest verde · 0 esperados cambiados.

## Deuda registrada (Arquitecto, 2026-12-01) — tarea 03c, pendiente de aprobación WD
El bloque de preparación de los tests de la escalera (`vi.hoisted` + ~14 `vi.mock`, ~30 líneas) está copiado en 4 archivos (`incomingMessage.text/buttons/prep/campaign.test.ts`); el de campaña lo agregó spec-03. `vi.mock` no se puede importar desde un helper (vitest lo sube al inicio de cada archivo). **No entra en 03b** (refactor de normalización y tipos; mezclarlo con cambios de configuración de vitest lo hace difícil de revisar). Tarea **03c**: setup compartido (opción: `setupFiles` de vitest para un proyecto de tests de escalera). Mientras tanto **no se agregan más copias**: un 5º archivo con el mismo bloque es bloqueante.

## Corte aprobado (WD, 2026-12-01: "sí a todo, opción A, aprueba 03c")
- **Paso 1:** utils nuevas (`normalize.ts`, `textPatterns.ts`), `text.types.ts`, `campaign.types.ts`, firmas de campaña, mapper sin regex. `normalizeText` conserva su firma **solo hasta el paso 2** (ya usa `stripAccents` por dentro).
- **Paso 2 (diff aparte, tras el PASA del paso 1):** `normalizeText(input: TextInput)` y sus llamadoras cumplen completas: `detectIntent`, `isClienteText` (`router.service.ts`), `cityTokens`, `tryMatchPueblaColonia`, `normalizeColoniaKey` (`coverage.service.ts`), `compactar` (`pilotoBoton.mapper.ts`), `isMenuEscapeText` (`cliente.flow.ts`), llamada en `renovacion.flow.ts`; `compactar`/`normalizeColoniaKey` usan `removeWhitespace`; sus llamadores y tests ajustan la llamada. Cero esperados cambiados.
- **Fuera:** `flows/preSolicitud.flow.ts` (la reemplaza la tarea 5 del flujo nuevo; su duplicación de `toExitCandidate` se elimina con ella).
- **Qué cuenta como `*Input` (opción A):** objeto con type con nombre en archivo de types (`IncomingMessageContext`, `RenovacionFlowParams` cuentan); types nuevos con sufijo `*Input`. Escrito en CLAUDE.md §2.
- **03c aprobada:** setup compartido de los tests de la escalera, después del paso 2.

**Paso 1 ronda 1 (Revisor, 2026-12-01): NO PASA** — la composición "texto crudo → compacto" (`stripAccents` → `toCompactText`) escrita 3 veces (mapper ×2, helper de tests). Corrección: una sola función en `utils/normalize.ts` (p.ej. `toCompactKey(input: TextInput)`) que usan mapper y tests.
**Duplicados fuera de alcance encontrados por el Revisor:**
- `flows/weeklyTip.flow.ts:9-17` `normalizeActionKey` → se elimina con la **tarea 1** (quitar consejos semanales); no se arregla aquí.
- `controllers/credits.controller.ts:26` (quita acentos con regex propia) → **entra al paso 2**: usa `stripAccents` de utils y la función tocada cumple completa (`*Input`).

**Resultado paso 1:** ✅ PASA (Revisor, 2026-12-01, ronda 2). Nuevos: `shared/text.types.ts`, `utils/textPatterns.ts`, `types/campaign.types.ts`, `textPatterns.test.ts`. `utils/normalize.ts` con `stripAccents`, `toCompactText`, `toCompactKey`, `toExitCandidate`, `removeWhitespace` y 8 regex con nombre; mapper sin regex. tsc 0 · typecheck 0 · lint 0 (16 archivos) · deps:check 0 · vitest 45 / 987 (verificado por el Arquitecto) · 0 esperados cambiados.

## Paso 2 — alcance final (Arquitecto, 2026-12-01)
1. `normalizeText(input: TextInput)` y sus llamadoras completas: `detectIntent`, `isClienteText` (`router.service.ts`), `cityTokens`, `tryMatchPueblaColonia`, `normalizeColoniaKey` (`coverage.service.ts`), `compactar` (`pilotoBoton.mapper.ts`), `isMenuEscapeText` (`cliente.flow.ts`), llamada en `renovacion.flow.ts`; `compactar`/`normalizeColoniaKey` → `removeWhitespace`. Llamadores y tests: solo la forma de la llamada.
2. `controllers/credits.controller.ts` `normalizeCsvHeader` → `stripAccents` + su regex `[\s_-]+` a `utils/normalize.ts`; con `*Input`.
3. **Recomendación del Revisor aceptada:** `toCompactText` y `toExitCandidate` dejan de exigir texto ya limpio: aplican `stripAccents` por dentro (es idempotente: mismo resultado para los llamadores actuales). Con eso `toCompactKey` queda igual a `toCompactText` → se elimina y sus usos pasan a `toCompactText` (sin duplicado). El helper de tests `exitOf` llama directo a `toExitCandidate`.
4. Cero esperados cambiados.

## Paso 2 — REEMPLAZA el alcance anterior (WD, 2026-12-01: "si es parte de lo que vamos a cambiar para el nuevo flujo, no lo tocamos; si no, lo corregimos")
**Motivo:** el Revisor avisó antes de auditar que tocar `detectIntent` / `tryMatchPueblaColonia` obliga a limpiar funciones de legado que el flujo nuevo va a reemplazar.

| Código | ¿Lo reemplaza el flujo nuevo? | Decisión |
|---|---|---|
| `services/coverage.service.ts` | Sí (tarea 3, cobertura configurable) | No se toca |
| `services/router.service.ts` (`detectIntent`, `buildReply`) | Sí (tareas 4–5) | No se toca, **salvo** quitar el `console.log("detectIntent:", t)` (L58), que imprime el texto del cliente (PII, §18/§22) — autorizado por WD |
| `flows/preSolicitud.flow.ts`, `flows/engage.flow.ts` | Sí (tareas 4–5) | No se tocan |
| `flows/weeklyTip.flow.ts`, suscripción | Se eliminan (tarea 1) | No se tocan |
| `flows/renovacion.flow.ts`, `mappers/pilotoBoton.mapper.ts`, `controllers/credits.controller.ts` | No | **Paso 2a: se corrigen completos** |
| `flows/cliente.flow.ts` | No | **Paso 2b: tarea propia** (inventario + tests de caracterización primero, luego partir `handleClienteFlow`, 136 líneas / complejidad 33), mismo método que spec-02 |

**`normalizeText`:** conserva su firma `string` hasta que las tareas 3–5 eliminen a sus llamadoras de cobertura y router; entonces pasa a `*Input` (pendiente registrado con cierre, no excepción abierta). `removeWhitespace` y la mejora de `toCompactText`/`toExitCandidate` (aplican `stripAccents` por dentro; se elimina `toCompactKey`) **sí** entran al 2a.

### Paso 2a — criterios (archivo completo, no solo lo tocado)
En `renovacion.flow.ts`, `pilotoBoton.mapper.ts` y `credits.controller.ts`, **todas** las funciones del archivo:
- entrada con type con nombre de archivo de types (`*Input` para types nuevos); `compactar` → `removeWhitespace` de utils;
- cero regex literales (a `utils/` con nombre y función; `normalizeCsvHeader` → `stripAccents` + regex `[\s_-]+` a utils; regex de `parseCsv` a utils);
- lint 0 en el archivo completo (hoy: `console` ×2 y `any` en credits.controller; `_renovacion` en renovacion.flow);
- sin `console.*` (logger sin PII), sin `any`/`as`/`interface`, TSDoc, §8.
Más: `toCompactText`/`toExitCandidate` con `stripAccents` interno y fuera `toCompactKey`; y la línea `console.log` de `detectIntent`.
Cero esperados cambiados. tsc 0 · typecheck 0 · deps:check 0 · vitest verde.

**Paso 2a ronda 1 (Revisor, 2026-12-01): NO PASA** — bloqueantes del Implementador: (1) BOM como carácter invisible en la regex de `utils/csv.ts` → escribirlo como escape `﻿`; (2) 3 types de botones con la misma forma `{type, buttonText}` que además repiten campos de `IncomingContent` → un solo type derivado (`Pick<IncomingContent, …>`); (3) stage de renovación como `string` suelto → type con nombre derivado de las constantes `RENOVACION_STAGE_*`.

**Decisiones del Arquitecto (2026-12-01):**
- **D1 — handlers de Express** (`uploadCredits`, `listCredits` reciben `(req, res)`): es el contrato del framework con types con nombre (`Request`, `Response`), igual que `IncomingMessageContext` en las reglas de la escalera (opción A de CLAUDE.md §2). Condición: el handler es delgado (§7) y delega de inmediato a funciones con `*Input`. ✅ **Confirmado por WD (2026-12-01: "sí cuentan")**; escrito en CLAUDE.md §2.
- **D2 — `escapeRegex` en la búsqueda de `listCredits`: aprobado.** Antes el texto del usuario iba directo a `$regex` (§24, inyección / ReDoS). Cambio para el usuario del panel: una búsqueda con `.` o `*` se busca literal. Tests agrega caso de la búsqueda.
- **D3 — DTO de `listCredits`** (hoy devuelve el documento crudo de Mongo: `_id`, `__v`, timestamps; §23): se corrige en el **paso 2c**, tarea propia inmediata tras el 2a, porque cambia la respuesta que consume `client/` y requiere su ajuste en el panel. Secuencia, no excepción.
- **D4 — `WaId`:** concepto del dominio sin type. Se crea `type WaId` en `server/src/shared/whatsapp.types.ts` (lo usan varios dominios) con TSDoc, y se aplica **ya** en todo lo tocado por 03b (paso 1 y 2a: `CampaignTouchInput`, `CampaignTouchAttemptInput`, inputs de renovación/piloto/credits). El resto del repo lo adopta cuando se toque (regla de función tocada).

**Paso 2a ronda 2 (Revisor, 2026-12-01): NO PASA** — los 3 bloqueantes del Implementador corregidos (BOM `BYTE_ORDER_MARK` + `stripLeadingBom`; un type base de botón con `Pick<IncomingContent>`; `RenovacionStage` en `shared/renovacion.constants.ts`; `WaId` aplicado). Pendiente: helper de test `filterFor(search: string): Promise<unknown>` → `*Input` + retorno tipado (Tests). **D1 sigue pendiente de WD**; además `uploadCredits` y `listCredits` no son delgados (§7): mapean/validan en línea y `listCredits` llama `Credit.find` directo.
**Propuesta del Arquitecto para WD:** todo lo que falta de `credits.controller.ts` (adelgazar ambos handlers con la consulta en un service, DTO de `listCredits` y su ajuste en `client/`) va junto en el **paso 2c**, porque es el mismo archivo y el mismo cambio de contrato con el panel. El 2a se audita en `credits.controller.ts` por lo ya hecho (regex, `console`, `any`, `escapeRegex`).
**Registrado para 03c:** `SendOpts` copiado en 5 flows (unificar en el type de `flows/_shared.ts`, solo en flows que se quedan); arranque del servidor HTTP de prueba repetido en 7 archivos de test.

**✅ WD (2026-12-01: "sí cuentan. Va todo junto"):** D1 confirmado; adelgazar `uploadCredits`/`listCredits` (consulta a un service), DTO de `listCredits` y ajuste en `client/` → **paso 2c**. El 2a se audita en `credits.controller.ts` solo por lo ya hecho.

**Resultado paso 2a:** ✅ PASA (Revisor, 2026-12-01, ronda 3). Archivo completo en `renovacion.flow.ts` y `pilotoBoton.mapper.ts` (lint 0; antes 4 errores de legado); `credits.controller.ts` por lo hecho (regex y CSV a `utils/csv.ts`, logger, `FilterQuery<CreditLean>`, `escapeRegex`). Nuevos: `utils/csv.ts`, `types/credit.types.ts`, `shared/whatsapp.types.ts` (`WaId`), `RENOVACION_STAGES`/`RenovacionStage`, tests `csv.test.ts`, `credits.list.test.ts`, `helpers/httpTestServer.ts`. `router.service.ts`: solo se quitó el `console.log` con texto del cliente. tsc 0 · typecheck 0 · lint 0 (26 archivos) · deps:check 0 · vitest 47 / 1051 (verificado por el Arquitecto) · 0 esperados cambiados. Cambio aprobado (D2): búsqueda de créditos con `.`/`*` es literal.
**Pendientes:** paso 2b (`cliente.flow.ts`), paso 2c (handlers de créditos delgados + service + DTO + `client/`), 03c (setup de tests de escalera, `SendOpts`, servidor HTTP de prueba), `normalizeText` → `*Input` con las tareas 3–5, `WaId` en el resto del repo al tocarse, `@vitest/coverage-v8`.
