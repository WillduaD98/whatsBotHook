# spec-15: orden de los types (un concepto = un archivo)

**Pedido de WD (2026-12-08):** "por que los whatsapp.types.ts los tengo repetidos en shared y types? revisemos todos los casos del estilo y si los podemos unificar por favor. ese tipo de desorden lo tiene PROHIBIDO".

## Diagnóstico (Arquitecto, solo lectura)

**Causa.** CLAUDE.md §2 manda los types de 1 dominio a `types/` y los de 2+ dominios a `shared/`. Se aplicó **type por type** y no **por archivo**. Así un mismo concepto (WhatsApp, conversación, crédito, atención) quedó partido en dos archivos con el mismo nombre en dos carpetas, y cada type nuevo cayó en uno u otro según quién lo escribió. Ni el toolchain ni el Revisor lo detectaban, porque cada type por separado "cumplía".

No hay types con el mismo nombre definidos dos veces en el servidor. El problema es el **concepto partido**, no una copia literal.

### Casos encontrados

**Servidor: concepto partido en `shared/` y `types/`**

| Archivo | `shared/` | `types/` | Uso real |
|---|---|---|---|
| `whatsapp.types.ts` | 68 líneas (WaId, ids de Meta, SendOptions, pedir ubicación) | 97 líneas (listas, plantillas, botones, envío con log) | los dos los usan muchos dominios: flows, prospectos, renovación, piloto, atención |
| `conversation.types.ts` | 20 (ConversationStage, Intent, VerificationStatus) | 76 (Lean, Dto, Patch del panel) | varios dominios |
| `credit.types.ts` | 9 (CreditNumber) | 90 (Lean, Row, Dto, upsert) | varios dominios |
| `attention.types.ts` | 6 (AttentionStatus) | 126 (inputs del flujo y de la cola) | escalera, flujo de atención, cola, embudo |

**Servidor: types fuera de un archivo `.types.ts`**
- `services/whatsapp.service.ts:229`: `export type WhatsAppSendResponse`.
- `shared/clienteCredito.constants.ts`: `export type PlazoSemanas` y `NivelConfianza`. Además, sus guards usan `as readonly number[]` (§1).
- `controllers/stats.controller.ts`: `ProspectStatsItem` y `ProspectStatsResponse`, locales.
- `middleware/rateLimit.ts`: `Bucket`, local.

**Panel: mismo nombre, dos formas distintas**
- `NowInput` en `types/auth.types.ts` (`now: number`, epoch ms) y en `types/prospect.types.ts` (`now: Date`). Son dos conceptos con un solo nombre.

## Decisión de WD (2026-12-08)

La primera versión de este spec unía todo en `shared/`. **WD no la había aprobado** y la rechazó: "no, no me gusta, y no di mi visto bueno. lo quiero al reves, para types, tienen que ir en types por favor". Cuando se le preguntó el alcance, precisó: "types en shared no pueden haber aunque se compartan los types van en types".

## Regla que se fija (reemplaza el criterio de §2, "2+ dominios → shared/")

1. **Todo type vive en `server/src/types/`**, aunque lo usen varios dominios. En `shared/` no queda ningún `*.types.ts` ni ningún `export type`: `shared/` es solo para constantes y listas de valores (`*.constants.ts`).
2. **Un concepto = un archivo.** No hay dos archivos `*.types.ts` del mismo concepto.
3. Un type solo vive en un `*.types.ts` de `types/`. Ni exportado ni local en services, controllers, middleware, constants o mappers. Un type derivado de una constante (`(typeof X)[number]`) va en `types/` y hace `import type` de la constante.
4. Un mismo nombre de type no se define dos veces en el mismo lado (servidor o panel).
5. El panel ya cumple: sus types están en `client/src/types/`.

**Para CLAUDE.md:** el Arquitecto le propone a WD el texto que cambia §2 y §4 ("Lo usan 2+ dominios → shared/"). WD lo edita o lo aprueba; ningún agente toca CLAUDE.md sin su OK.

## Cambios (A: servidor, B: panel)

**A1. Los 4 conceptos partidos se unen en `types/<concepto>.types.ts`:** whatsapp, conversation, credit y attention. Lo de `shared/` entra al archivo de `types/`, y se borra el de `shared/`. Todos quedan bajo 300 líneas (165, 96, 99 y 132).

**A2. Los otros 13 `shared/*.types.ts` se mudan a `types/` con el mismo nombre:** asyncHandler, bulkWrite, date, domainError, logger, messageType, mongoError, pagination, schema, secretCompare, slots, text y unknownReaders. Ninguno choca con un nombre de `types/`. Se actualizan todos los imports, incluidos los de `shared/*.constants.ts` y `utils/`.

**A3. Los types sueltos se mudan a `types/`:**
- `WhatsAppSendResponse` (de whatsapp.service) va a `types/whatsapp.types.ts`.
- `PlazoSemanas` y `NivelConfianza` (de shared/clienteCredito.constants) van a `types/clienteCredito.types.ts`. Sus guards se corrigen sin `as` (el archivo se toca, así que se corrige completo).
- Los types de stats.controller van a un `types/stats.types.ts`.
- `Bucket` de rateLimit va a su `*.types.ts` en `types/`.
- `ClaimedEvent` de services/webhookWorker.service.ts:10 va a su `*.types.ts` en `types/` (caso extra que encontró el Implementador).
- Los guards se escriben sin `as`, por ejemplo `PLAZOS_SEMANAS.some((plazo) => plazo === value)`.

**A1-bis. Ciclos al unir (lo encontró el Implementador en una simulación):** unir whatsapp y attention abre 6 ciclos `no-circular` con `incomingMessage.types`. Son type-only, pero la regla los cuenta.
- Para whatsapp: `ButtonId` y `MenuButton` son conceptos de botones de WhatsApp. Se mudan a `types/whatsapp.types.ts`, y quien los usa los importa de ahí.
- Para attention: el Implementador propone en el inventario cómo romper el ciclo con `IncomingContent` y `FlowStepResult` / `AttentionStatus`, moviendo cada type a su concepto natural.
- **Sin excepciones en `.dependency-cruiser-known-violations.json`:** deps:check sale limpio sin agregar nada.

**A4. Guardia automática** (script de toolchain, sin dependencias nuevas). Falla si:
- hay un `*.types.ts` o un `export type` en `shared/`;
- hay un `type` (exportado o local) fuera de un `*.types.ts`;
- el mismo nombre de type se define dos veces en `server/src`.

Corre junto con `deps:check`. El Implementador propone la forma más corta en el inventario. Si cree que hace falta una dependencia, se detiene y avisa.

**B1. `NowInput` del panel:** se separa en dos nombres que digan qué son, uno para `now: number` (epoch ms) y otro para `now: Date`. El Implementador propone los nombres después de buscar si ya existe algo igual.

**Sin cambio de comportamiento.** Es mover y renombrar. Ningún type cambia de forma, salvo quitar el `as` de los guards.

## Fuera de alcance
- La deuda de `CreditNumber`, repetido como `string` en otros types (spec-12).
- `client/src/types.ts` legado: tiene su tarea propia.
- Los types de los tests (`__tests__/helpers`), salvo los imports que rompa la mudanza.

## Orden
1. Tests fija que la suite sigue verde. No hay comportamiento nuevo; los tests solo ajustan imports.
2. El Revisor manda "foto lista".
3. El Implementador manda el inventario: lista de imports por archivo y la propuesta de A4.
4. El Arquitecto da el OK de edición.
5. IMPL LISTO → TESTS LISTOS → veredicto.

El Revisor verifica:
- con grep, que no queda ningún `*.types.ts` ni `export type` en `shared/`;
- que no hay `export type` fuera de `*.types.ts`;
- que tsc, typecheck, lint, deps y la suite completa salen limpios;
- que la guardia A4 falla si se le mete un caso a propósito.

## Inventario (Implementador, 2026-12-08): decisiones del Arquitecto
- **Se aprueban A1, A2 y A1-bis**, como se probaron en la simulación: tsc limpio, deps:check limpio sin known-violations y `shared/` sin types.
  - `ButtonId`, `MenuButton` e `IncomingContent` van a `types/whatsapp.types.ts` (189 líneas).
  - `FlowStepResult` va a `types/flow.types.ts`, nuevo.
- **A3, aprobado:** `PlazoSemanas` y `NivelConfianza` van a `types/clienteCredito.types.ts`, y los guards usan `.some(...)` sin `as`.
- **A3, en pausa (decisión de WD):** los types sueltos de 4 archivos legados:
  - `WhatsAppSendResponse` (whatsapp.service, 633 líneas, 36 errores de lint);
  - los de stats.controller (6 errores);
  - `Bucket` (rateLimit, sin `*Input`);
  - `ClaimedEvent` (webhookWorker, 7 `no-console`).
  - Tocarlos obliga a corregirlos completos.
  - Recomendación del Arquitecto, opción (b): una tarea propia de limpieza de esos 4 archivos. La guardia A4 los lleva en una lista de pendientes que solo puede bajar, igual que known-violations de dependency-cruiser.
- **A4, aprobado:** `scripts/check-types-home.mjs` con `typescript`, que ya está instalado, sin regex; `types:check` encadenado a `deps:check`.
  - Incluye `__tests__`. Tests corrige en esta ronda los 7 types locales y los 2 nombres repetidos (MediaFilenameInput, PaymentReminderBodyInput).
  - La lista de pendientes depende de lo que decida WD sobre A3.
- **B1, aprobado:** `NowMsInput` (auth) y `NowDateInput` (prospect). Componer los `now: Date` inline queda fuera.
- **Tests:** ajusta los 5 imports de tests que piden types mudados.
- **WD, 2026-12-08: "me parece bien"** a la recomendación (b) sobre los 4 archivos legados.
  - Los types sueltos de whatsapp.service, stats.controller, rateLimit y webhookWorker salen de spec-15 y van a su **tarea propia**: limpiar esos 4 archivos completos y mover sus types a `types/`. Es la siguiente después de spec-15.
  - Mientras tanto, esos 4 casos quedan en la lista de pendientes de la guardia, y esa lista solo puede bajar.
- **WD, 2026-12-08: "apruebo los cambios en Claude.md, y revisa las actualizaciones de las rutas de imports de los que usan para que no quede nada roto".**
  - El Arquitecto aplicó en CLAUDE.md: §2 (la regla de hogar), §4 (Types y Listas de valores) y §25 (un nombre de type, una vez). La nota del toolchain sobre `types:check` se agrega al cerrar spec-15, cuando la guardia ya exista.
  - **Verificación de imports que pide WD (la hace el Revisor):**
    - `tsc` (src) y `typecheck` (src + tests) en 0;
    - la suite completa ×3;
    - `npm run build`, y grep en `dist/` y en todo `server/` (scripts, configs de vitest y dependency-cruiser, `vi.mock` con rutas) de cualquier ruta vieja `shared/<x>.types`;
    - grep de los nombres viejos importados desde `incomingMessage.types` (ButtonId, MenuButton, IncomingContent, FlowStepResult);
    - en client/, tsc y build por B1.
- **IMPL LISTO, desviaciones aprobadas por el Arquitecto:**
  - (1) Los guards `isPlazoSemanas` e `isNivelConfianza` van a `mappers/clienteCredito.mapper.ts`, nuevo. En constants abrían ciclos con types y el model.
  - (2) `LOG_LEVELS`, un valor que vivía en un `.types`, va a `shared/logger.constants.ts`.
  - (3) Los 4 tiempos de `lib/session.ts` van a `lib/limits.ts` (§4, archivo tocado), con los mismos valores.
  - `dist/` está en .gitignore y Render compila limpio, así que los `.types.js` viejos de un `dist/` local no llegan a prod. No hace falta limpiar.
- **Revisor: NO PASA (2 hallazgos en la guardia). Decisiones del Arquitecto:**
  - (1) **Que la lista de pendientes no pueda crecer.** El script lleva fijas, como constante con TSDoc, las rutas de los 4 archivos legados (whatsapp.service, stats.controller, rateLimit y webhookWorker) y un máximo de 5 casos. Falla si una entrada del JSON es de otro archivo, si hay más de 5 o si una entrada ya no existe en el código. Ese último caso obliga a borrarla del JSON cuando se limpie. Cuando la tarea de los legados termine, la constante y el JSON se borran.
  - (2) Fuera de `__tests__`, un `*.types.ts` solo puede estar en `src/types/`. Los `.d.ts` en `src/types/` siguen permitidos. Dentro de `__tests__`, los `*.types.ts` van en `helpers/`.
  - **Ajuste al punto (1), por la propuesta del Implementador, que es más simple:** se borra `.types-home-known.json` y los 5 casos aprobados quedan como constante congelada `APPROVED_DEBT` dentro del script, con TSDoc que cita a WD (2026-12-08, opción b). Falla con un caso nuevo y con un caso que ya no existe. Agregar deuda obliga a editar el script, y eso queda visible en el diff.
- **spec-15 ✅ PASA FINAL del Revisor (2026-12-08).** Servidor, tests y panel.
  - `shared/` con 0 types y 0 nombres repetidos. La guardia probada con todos los casos a propósito.
  - 3077/3077 ×3.
  - Los greps de imports viejos en 0, en todo server/ y en dist/.
  - El Arquitecto agregó a CLAUDE.md (recuadro del toolchain) la nota de `types:check`.
  - **Siguiente:** la tarea de los 4 archivos legados (vaciar `APPROVED_DEBT`).
  - **Nota para WD:** borrar `server/dist/` antes del próximo build local. No llega a prod.
