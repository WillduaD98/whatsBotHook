# Spec 02 — Sacar `processIncomingMessage` del controller (tests primero)

**Problema (dependency-cruiser, 0d conocidas 1–2):** `processIncomingMessage` (`server/src/controllers/webhookController.ts:142`, ~530 líneas, archivo de 674) es **el corazón del bot**: decide qué hacer con cada WhatsApp que llega (ubicación, botones, imagen, documento, aviso de privacidad, flujos…). Vive en el controller, y el worker de la cola (`services/webhookWorker.service.ts:5`) la importa de ahí → ciclo controller ↔ worker y un service que depende de la capa de entrada (§5). Además viola §7 (entrada delgada) y §8 (tamaño/complejidad).
**Decisión WD (2026-11-11):** "meter primero los tests y luego hacer los cambios grandes". El refactor (fase 2) va **después del deploy**.

## Fase 1a — Inventario de comportamientos (Tests) (✅ aprobado WD, 2026-11-11)
**Entregable:** un documento `docs/onboarding/spec-02-inventario.md` escrito por Tests (Write), **sin código todavía**, con la lista de **cada rama observable** de `processIncomingMessage` y de lo que llama directamente:
- condición de entrada (tipo de mensaje, botón/id, estado de la conversación, flags);
- efecto observable (qué se guarda en BD, qué se manda por WhatsApp y con qué plantilla/texto, qué flujo se invoca, qué se descarga);
- línea(s) del código.
Marcar qué ramas **ya** tienen test (`app.webhook.test.ts`, `router.service.test.ts`, etc.) y cuáles no. Proponer qué colaboradores se aíslan (WhatsApp/Meta, media, BD) sin mockear la pieza bajo prueba (§13).
**Revisión:** el Arquitecto revisa el inventario y se lo presenta a WD en simple antes de escribir los tests (Fase 1b).

## Fase 1b — Tests de caracterización (Tests) (pendiente del inventario)
## Fase 2 — Mover a un service y partir en piezas (Implementador) → ver detalle al final (✅ WD, 2026-11-13)

---
**Resultado Fase 1a (Tests, 2026-11-11):** inventario en `spec-02-inventario.md`: 9 pasos de preparación (P0–P8), 35 ramas en orden (E1–E35), fallos. **0 tests directos** hoy. Propuesta: `processIncomingMessage` real; aislar `whatsapp.service`, `media.service`, `context.service` y `flows/*`; ~45–55 tests en 2–3 archivos.
**Revisión del Arquitecto:** inventario coherente con el código. Rareza 1 **verificada** (`webhookController.ts:313-326`): `exitCandidate` quita espacios y busca `baja` como pedazo → "quiero **baja**r mi pago", "me pueden **baja**r la mensualidad", "mi esposo tra**baja**" → `subscriptionStatus: "NO_SUSCRITO"` + mensaje de baja (E19), si ningún flujo anterior atendió el mensaje. Bug real con impacto en cobranza (el cliente deja de recibir los envíos a suscritos).
**Pendiente WD:** (a) aprobar aislar `flows/*` en 1b; (b) qué hacer con la rareza 1 (y 2–3).

**Decisiones WD (2026-11-11):**
- (a) ✅ aislar `flows/*` en 1b (recomendación aceptada).
- (b) Baja por texto: **desactivarla por ahora** ("no lo estoy utilizando").
- (c) ✅ arreglar las rarezas 2 ("no soy cliente") y 3 ("regres"): "es eso lo estoy usando".

## Fase 1b — Tests de caracterización (Tests) (✅ aprobado WD, 2026-11-11)
Según la sección 6 del inventario: `processIncomingMessage` real con sus puros; aislados `whatsapp.service`, `media.service`, `context.service`, `flows/*` (conservando exports puros con `importOriginal`) y `PRE_SOLICITUD_ENABLED` vía `stubEnv` + `resetModules`. Llamada directa con fixtures por tipo de mensaje. Cubrir P0–P8, E1–E35, fallos (la promesa se rechaza) y la bandera. Fijar el **comportamiento actual**, rarezas incluidas (las ramas E15, E17 y E19 las cambia 1c a continuación). 2–3 archivos ≤300 líneas; `npm run lint` 0 en los archivos de test; typecheck 0.
**Flujo:** Tests → Revisor. **Criterio extra (Revisor):** la pieza bajo prueba no se mockea; cada esperado sale del código/regla, no de correrlo.
**Resultado 1b:** ✅ PASA (Revisor, 2026-11-11). Solo archivos de test (0 de producción; `webhookController.ts` sin diff): `incomingMessage.prep` (25), `.buttons` (29), `.text` (40) + helpers `incomingMessage.types.ts`, `incomingMessageMocks.ts`, `incomingMessageFixtures.ts`; lint 0. Aislamiento = sección 6; la pieza bajo prueba es el controller real (`resetModules` + `deleteModel`). E15/E17/E19 verificados contra el código. **E33 inalcanzable:** `detectIntent` nunca devuelve `FAQ_MENU` (código muerto; se anota para la Fase 2). typecheck 0 · vitest 40 / 743 · orden aleatorio 94/94 · deps:check 0 nuevas.
**R41 (§10):** faltan TSDoc en exports de `incomingMessageFixtures.ts`; agregarlos en 1c.

## Fase 1c — Arreglos de texto (Implementador + Tests) (✅ aprobado WD, 2026-11-11; se despacha tras el PASA de 1b)
1. **Baja por texto desactivada:** constante `UNSUBSCRIBE_BY_TEXT_ENABLED = false` (con TSDoc: desactivada por WD 2026-11-11 porque "bajar el pago"/"trabaja" daban de baja). Con `false`: la rama E19 no actúa y a `handleAsesorFlow` se le pasa `wantsUnsubscribe: false` (no se toca `asesor.flow.ts`). **Se conserva** el cálculo de `wantsUnsubscribe` para seguir bloqueando `wantsSubscribe` (si no, "no suscribir" contiene `suscrib` y **suscribiría** al cliente). Un mensaje como "dame de baja" sigue bajando la escalera (intención normal).
2. **"no soy cliente"** (`isClienteText`, `services/router.service.ts:37`): devuelve `false` si la frase niega ("no soy cliente", "aun/todavia no soy cliente", "no cliente"). "soy cliente", "ya soy cliente", "cliente" siguen en `true`.
3. **"regres"** (E17, `webhookController.ts:492`): solo va al menú si el mensaje completo es `0` o una orden de regresar: `exitCandidate` coincide con `^(regresa|regresar|regreso|regresame)(al)?(menu|inicio)?$`. "me regresaron el pago" ya **no** manda al menú.
**Excepción explícita de alcance (Arquitecto):** `processIncomingMessage` es legado de ~530 líneas que se parte en la Fase 2. En 1c se exige **0 errores nuevos** de lint en `webhookController.ts` (conteo vs HEAD) y que el diff sea mínimo (solo estas 3 reglas); no se evalúa la función completa. `router.service.ts`: `isClienteText` sí cumple completa; subir el import de R40 ya que se toca el archivo.
**Tests:** actualizar **solo** los esperados de E15/E17/E19 y de `isClienteText` según la nueva regla (declararlo), y agregar: "quiero bajar mi pago", "mi esposo trabaja", "dame de baja" → **no** cambia `subscriptionStatus`; "no suscribir" → **no** suscribe; "no soy cliente" → no abre menú cliente; "me regresaron el pago" → no manda al menú; "regresar", "regresar al menú", "0" → menú.
**Flujo:** Implementador → Tests → Revisor. Entra en el deploy.

**Resultado 1c:** ✅ PASA (Revisor, 2026-11-11). `webhookController.ts` diff mínimo: `UNSUBSCRIBE_BY_TEXT_ENABLED = false` y `RETURN_TO_MENU_PATTERN` (con TSDoc) + 3 líneas (asesor `wantsUnsubscribe`, E17, E19); cálculo de `wantsUnsubscribe`/`wantsSubscribe` intacto; `asesor.flow.ts` sin tocar. `router.service.ts`: `isClienteText` = `CLIENTE && !NOT_CLIENTE`; import subido (**R40 cerrado**). Lint vs HEAD: webhookController 61→61, router 5→5 (legado), `isClienteText` 0. Tests: solo el bloque de rarezas (7 → 18 en 3 `describe` "Fase 1c", esperados anteriores en comentario); `router.service.test` +5 casos sin cambiar esperados previos; **R41 cerrado**. typecheck 0 · build 0 · vitest 40 / 759 · lint 0 · deps:check 0 nuevas. **Entra en el deploy.**
**R42 (caso borde, decide WD):** `normalizeText` quita la coma → "No, soy cliente" se lee "no soy cliente" → no abre el menú de cliente (cae a la intención normal).

---

## Fase 2 — Separar responsabilidades de `processIncomingMessage` (✅ aprobado WD, 2026-11-13: "me gusta, hagámoslo")

**Regla de oro:** cambio de **estructura**, **cero** cambio de comportamiento. Mismo orden de la escalera, mismos textos, mismas llamadas con los mismos argumentos. Los 94 tests de caracterización (`incomingMessage.prep/.buttons/.text`) son la red: **no se cambia ningún `expect`**. Cambiar el comportamiento (orden, etapa como union type §16, rarezas restantes) es una fase de diseño **aparte, posterior**.

### Destino de cada responsabilidad
| # | Responsabilidad (inventario) | Archivo destino | Naturaleza |
|---|---|---|---|
| 1 | Entender el mensaje de Meta (P1–P3; caption/nombre de documento y cálculo de extensión de P4–P5; texto guardado "Botón: …" de P7) | `server/src/mappers/incomingMessage.mapper.ts` | **Puro** |
| 2 | Bajar foto/documento (P4–P5: `getMediaUrl` + `downloadMedia`, falla → sigue sin media) | `server/src/services/incomingMedia.service.ts` | I/O |
| 3 | Conversación + mensaje entrante (P6–P7, incluida la tolerancia a duplicado) | dentro del orquestador, llamando a `context.service` (ya existe); el `console.log` del duplicado → `createLogger` (§22, solo `messageId`, nada de waId/texto) | I/O |
| 4 | Señales del texto (P8: `menuCandidate`, `exitCandidate`, `wantsUnsubscribe`, `wantsSubscribe`, `acceptedPrivacy`) + `UNSUBSCRIBE_BY_TEXT_ENABLED` / `RETURN_TO_MENU_PATTERN` | `server/src/mappers/incomingText.mapper.ts` | **Puro** |
| 5 | La escalera E1–E35, **partida por grupo** (ver abajo) | `server/src/services/incomingSteps/<grupo>.step.ts` | I/O (llaman flows) |
| 6 | Menú principal (`sendMainMenu`, `preSolicitudButtons`, `formatInteractive`) | `server/src/flows/mainMenu.flow.ts` (junto a `faq.flow` que ya tiene `sendFaqMenu`) | I/O |
| — | Orquestador `processIncomingMessage` (índice: entender → bajar media → guardar → probar grupos en orden) | `server/src/services/incomingMessage.service.ts` | I/O |
| — | Types | `server/src/types/incomingMessage.types.ts` (§2: solo types) | — |

**Grupos de la escalera (en este orden exacto):**
1. `specialButtons.step.ts` — E1–E6 (regresar pre-solicitud, consejo semanal, pago piloto, racha, comprobante automático [solo termina si `recibirComprobanteLigado` devuelve `true`], renovación por plantilla).
2. `asesor.step.ts` — E7.
3. `navigation.step.ts` — E8–E11 (NAV_MENU, NAV_FAQ, CLIENTE_SOY, "renovar").
4. `activeFlows.step.ts` — E12–E14 (RENOVACION, CLIENTE, FAQ_MENU).
5. `keywords.step.ts` — E15–E18.
6. `subscription.step.ts` — E19–E22.
7. `menuShortcuts.step.ts` — E23–E28 (MENU_FAQ, MENU_PRE, solo dígitos, "solo…", APLICO/información, ENGAGE).
8. `intents.step.ts` — E29–E35, **sin E33** (código muerto: `detectIntent` nunca devuelve `FAQ_MENU`; se borra).
Si un grupo pasa de 300 líneas o una función de los umbrales §8, se parte más; el Implementador lo declara.

**Contrato de un grupo (types en `incomingMessage.types.ts`):**
- Entrada: un `IncomingMessageContext` (waId, phoneNumberId, mensaje entendido, media, snapshot de la conversación: `stage`, `lastIntent`, `slots`, `subscriptionOfferPending`; señales de texto). **Inmutable**: ningún grupo modifica el contexto.
- Salida: unión discriminada (§9a), p.ej. `{ kind: "HANDLED" } | { kind: "NEXT" } | { kind: "NEXT_WITH_INTENT"; intent: Intent }`. El caso de E24 (botón MENU_PRE fuerza la intención `PRE_SOLICITUD` y sigue) se expresa **así, explícito**, no mutando una variable compartida. El orquestador recorre la lista ordenada de grupos con un `switch` exhaustivo.
- El Implementador puede proponer una forma equivalente si es más simple; la condición es: explícita, tipada, sin mutación oculta.

**Tipado del mensaje (§1, §17):** hoy `msg: any` (excepción legado). En la Fase 2 el orquestador recibe `msg: unknown` y el mapper lo **parsea con narrowing manual** (mismo patrón que `webhookWorker.readPayload`) a un type `InboundWhatsAppMessage`. Zod **no** está instalado: no se agrega en esta tarea (dependencia nueva = decisión WD aparte). **El parseo es tolerante**: un campo que falta queda `undefined` igual que hoy con `msg?.x`; jamás lanza ni rechaza un mensaje que el código actual procesaba.

### Lo que cambia fuera
- `services/webhookWorker.service.ts` importa `processIncomingMessage` del **service nuevo** → desaparece el ciclo controller ↔ worker. Regenerar el baseline (`npm run deps:baseline`) y declarar cuántas conocidas quedan (se espera **0**).
- `controllers/webhookController.ts` queda solo con `handleWebhookGet`/`handleWebhookPost` y sus helpers; ya no exporta `processIncomingMessage`. Imports que queden muertos se borran.
- Comentarios de cabecera de `flows/asesor|cliente|engage|preSolicitud.flow.ts` que dicen "Invocado desde webhookController" → apuntar al service/grupo nuevo (solo el comentario; el código de los flows **no se toca**).
- `flows/*`, `router.service.ts`, `context.service.ts`, `media.service.ts`, `whatsapp.service.ts`: **sin cambios de código**.

### Tests (Tests)
1. **Caracterización (94):** solo se permite cambiar la **ruta de import** de `processIncomingMessage` (`helpers/incomingMessageFixtures.ts`, `incomingMessage.prep.test.ts`) y referencias de línea en comentarios. **0 `expect` cambiados** (el Revisor lo verifica con diff de los `expect`). Si el `vi.mock` de algún colaborador deja de aplicar por el cambio de ruta, se ajusta el mock, nunca el esperado.
2. **Nuevos, puros (§13):** `incomingMessage.mapper` (P1–P3, extensión de documento/imagen, texto "Botón: …", parseo tolerante con campos faltantes) y `incomingText.mapper` (P8 + las reglas de 1c: "regresar"/"me regresaron", baja desactivada, "no suscribir" no suscribe). Esperados desde la regla del inventario, no de correr el código.
3. Orden aleatorio de los 94 sigue en verde.

### Criterios de PASA (Revisor)
- 0 `expect` cambiados en los 94; vitest completo en verde (≥759 + nuevos).
- `npm run typecheck` 0 · `npm run build` 0 · `npm run deps:check` 0 nuevas y baseline sin el ciclo.
- `npm run lint` **0 errores en todos los archivos nuevos** (reglas completas §8: 50 líneas, complejidad 10, 4 params, 300 líneas/archivo; sin `any`/`as`/`interface`; TSDoc §10 en todo export). `webhookController.ts`: 0 errores nuevos vs HEAD (debe **bajar** el conteo).
- Orden de la escalera idéntico al inventario (el Revisor lo compara grupo por grupo contra `spec-02-inventario.md` §3).
- Sin `console.*` en código nuevo; logs sin PII (§22).
- Superficie (§23): no se abre ni toca ninguna ruta.

**Flujo:** Implementador → Tests → Revisor → PASA al Arquitecto. Antes de deploy: prueba corta de WD (bot contesta; "hola" → menú; botón "Soy cliente"; foto al bot aparece en el panel; "regresar" → menú).

**Resultado Fase 2:** ✅ PASA (Revisor, 2026-11-16). Nuevos: `types/incomingMessage.types.ts`, `mappers/incomingMessage.mapper.ts`, `mappers/incomingText.mapper.ts`, `flows/mainMenu.flow.ts`, `services/incomingMedia.service.ts`, `services/incomingMessage.service.ts` (orquestador, `switch` exhaustivo con `never`), `services/incomingSteps/` (stepHelpers + 8 grupos). Modificados: `webhookController.ts` (solo GET/POST), `webhookWorker.service.ts` (solo import), cabeceras de 4 flows. Escalera E1–E35 comparada grupo por grupo contra HEAD e inventario: mismo orden/argumentos/textos; E24 → `NEXT_WITH_INTENT` equivalente; E33 borrado. typecheck 0 · build 0 · lint 0 en 16 nuevos y 4 tests tocados · webhookController lint 61→27 (legado GET/POST) · deps:check 0, **baseline `[]`** (ciclo controller↔worker eliminado) · vitest 42 / 877 (verificado por el Arquitecto) · shuffle verde · **0 líneas de `expect` cambiadas**.
**Desviaciones aceptadas (no cambian lo que ve el cliente):** console.log de depuración con texto/waId quitados; errores de media → logger `{kind, mediaId, toSafeErrorFields}`; duplicado → warn solo con `messageId`; parseo tolerante (no-string → `undefined`); foto sin id ya no llama `getMediaUrl(undefined)`; `slots` no-objeto → `undefined`.
**Para decisión WD:**
- **R43:** "regresa al menú/inicio" no va al menú (`exitCandidate` junta "aa" → `regresalmenu`, no coincide con el patrón de 1c). Viene de 1c.
- **R44:** "no me suscriban" sin oferta pendiente **suscribe** (comportamiento de HEAD).
- **R45 (menor):** `buildIncomingMessageRecord` recibe un type inline de 4 campos → mover a `incomingMessage.types.ts`.
**Pendiente WD:** prueba corta antes del deploy.

---

## Fase 2b — "regresa al menú", "no me suscriban" y type del registro (✅ aprobado WD, 2026-11-30: "A, apruebo los cambios")

**Flujo:** Implementador (1863) → Tests (1867) → Revisor (1864) → PASA al Arquitecto (1862).

### 2b-1 — "regresa al menú" (antes R43)
**Problema verificado:** `toExitCandidate` junta letras repetidas: "regresa al menú" → `regresalmenu`, "Regresa al inicio" → `regresalinicio`, "regresar a menú" → `regresaramenu`. `RETURN_TO_MENU_PATTERN` no los acepta → E17 no actúa → cae en E35/UNKNOWN (`intents.step.ts`): el bot manda **"Ups, no te entendí del todo…"** + menú. El test `incomingMessage.text.test.ts:338` no lo detecta (solo verifica el menú).
**Cambio:** `server/src/mappers/incomingText.mapper.ts:14` → `/^(regresa|regresar|regreso|regresame)(al|l|a)?(menu|inicio)?$/` + TSDoc de L13 actualizado. Nada más en producción.
**Tests:** `incomingText.mapper.test.ts`: `regresalmenu`, `regresalinicio`, `regresaramenu` → orden válida; siguen inválidos `meregresaronelpago`, `regresaron`, `regresarmenuya`. `incomingMessage.text.test.ts` (bloque de L338): agregar "regresa al menú" y "regresar a menú" y **verificar que NO se manda** el texto "Ups, no te entendí".

### 2b-2 — "no me suscriban" (antes R44) — Opción A: regla de negación
**Problema verificado:** "no me suscriban" → `nomesuscriban`: no contiene ningún `UNSUBSCRIBE_MARKERS` pero sí `suscrib` → `wantsSubscribe: true`. En `subscription.step.ts` suscribe **sin** oferta pendiente (L34-37) y **con** oferta pendiente (L12-16).
**Cambio:**
1. `types/incomingMessage.types.ts`, `IncomingTextSignals`: nuevo campo `declinesSubscription: boolean` con TSDoc ("la palabra 'no' suelta aparece antes de la palabra de suscripción: el cliente rechaza").
2. `mappers/incomingText.mapper.ts`: constante privada (sin `export`) `DECLINED_SUBSCRIPTION_PATTERN = /\bno\b.*\b(suscri|subscri)/` con TSDoc, aplicada sobre `menuCandidate` (tiene espacios). En `readTextSignals`: `declinesSubscription` = coincide; `wantsSubscribe` = `!wantsUnsubscribe && !declinesSubscription && <marcas>`. `wantsUnsubscribe`/`unsubscribeRequested` **no** cambian.
3. `services/incomingSteps/subscription.step.ts`, `answerPendingOffer` (L18): la condición pasa a `menuCandidateCompact === "no" || context.signals.declinesSubscription` (mismo efecto que contestar "no": oferta apagada, `stage: "start"`, `lastIntent: "SALUDO"`, menú).
**Costo aceptado por WD:** "no sé cómo suscribirme" tampoco suscribe (sigue la escalera normal).
**Tests:** `incomingText.mapper.test.ts:115-121` — el esperado de "no me suscriban" **cambia por regla nueva aprobada por WD** (declararlo): `wantsSubscribe: false`, `declinesSubscription: true`, `wantsUnsubscribe: false`. Agregar: "no quiero suscribirme", "no gracias, no me suscribas" → rechazo; "SUSCRIBIR", "quiero la suscripción", "subscribe", "suscríbanme" → siguen suscribiendo (`declinesSubscription: false`). `incomingMessage.text.test.ts`: "no me suscriban" sin oferta → **no** `subscriptionStatus: "SUSCRITO"`; con oferta pendiente → oferta apagada + menú, sin "Quedaste suscrito".

### 2b-3 — type del parámetro de `buildIncomingMessageRecord` (antes R45)
**Cambio:** `types/incomingMessage.types.ts`: nuevo `IncomingMessageRecordInput` (`waId: string; messageId: string | undefined; content: IncomingContent; mediaUrl: string | undefined`) con TSDoc, junto a `IncomingMessageRecord`. `mappers/incomingMessage.mapper.ts:168-173`: firma `buildIncomingMessageRecord(input: IncomingMessageRecordInput)` + import. Sin cambio de comportamiento; ningún test cambia.

### Criterios de PASA (Revisor)
- Solo los archivos listados; diff mínimo. `RETURN_TO_MENU_PATTERN` y la regla de negación con TSDoc.
- 0 `any`/`as` (salvo `as const`)/`interface`; §8; sin types exportados fuera de `*.types.ts`.
- `npx tsc --noEmit` 0 · `npm run typecheck` 0 · `npm run lint -- <archivos>` 0 · `npm run deps:check` 0 nuevas · vitest verde.
- Únicos esperados que cambian: el de "no me suscriban" (2b-2), declarado. Cualquier otro `expect` cambiado = bloqueante.

**Ronda 1 (Revisor, 2026-11-30): NO PASA** — único bloqueante en tests: `incomingMessage.text.test.ts` 305 líneas (máx 300). Producción sin hallazgos (4 archivos del spec · tsc 0 · typecheck 0 · lint 0 · deps:check 0 · vitest 889/889). **Arquitecto:** se autoriza partir el archivo de tests (movimiento puro a un archivo nuevo de `__tests__/`, reusando helpers).
**Para WD:** R-a — "regresará" / "regresal" / "regresoa" como mensaje completo también llevan al menú. R-b — con oferta pendiente, "no suscribir" ahora apaga la oferta y manda el menú (antes seguía de largo); consecuencia de 2b-2.
**Ronda 2 (Tests, 2026-11-30):** no se partió el archivo; se compactó `incomingMessage.text.test.ts` a ≤300 (caso "no me suscriban" sin oferta unido al `it.each` de "no suscribir"; cabecera del `it.each` de "regresar" en una línea) para no duplicar el setup de `vi.hoisted`/`vi.mock`. Lint 0 · typecheck 0 · vitest 889/889.

**Resultado Fase 2b:** ✅ PASA (Revisor, 2026-11-30, ronda 2). Producción: `incomingText.mapper.ts`, `incomingMessage.types.ts`, `incomingMessage.mapper.ts`, `subscription.step.ts`. Tests: `incomingText.mapper.test.ts`, `incomingMessage.text.test.ts`. tsc 0 · typecheck 0 · lint 0 (6 archivos) · deps:check 0 · vitest 42 / 889 (verificado por el Arquitecto) · shuffle 119/119. Único esperado cambiado: "no me suscriban" (regla nueva WD). **Desviación aceptada:** `hasSubscribeMarker` como constante local (misma lógica). **Cierra R43, R44, R45.**
**Pendientes:** confirmación WD de R-a / R-b; instalar `@vitest/coverage-v8` (dependencia nueva, revisión WD); prueba manual de WD antes del deploy.
