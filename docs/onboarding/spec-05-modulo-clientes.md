# Spec 05 — Pasos 2b + 2d: módulo de clientes (menú de cliente, pagos y piloto) corregido completo

**Origen:** spec-03b (pasos 2b y 2d registrados). Regla WD: el código que se queda se corrige completo.
**Estado:** ✅ aprobado WD (2026-12-01): 2b + 2d juntos; Fase 2 por entregas con PASA único al final (opción A). Fase 1a despachada a Tests.

## Por qué 2b y 2d van juntos
Los archivos están encadenados: `pilotoPago.flow.ts` usa 5 funciones de `cliente.flow.ts`; `cliente.flow.ts` y `clienteCredito.service.ts` usan `findCreditByNumber` (pendiente de 2c-1); `clienteCredito.service.ts` lo usan `pilotoPago`, `pilotoRacha`, `pilotoTemplates` y `renovacion.flow`. Con "archivo tocado se corrige completo", cambiar cualquier firma arrastra a los demás. Hacerlos por separado obliga a excepciones; juntos, no.

| Archivo | Líneas | Hoy |
|---|---|---|
| `flows/cliente.flow.ts` | 389 | `handleClienteFlow` 136 líneas / complejidad 33; `slots: any`; `console`; `as`; type inline en la firma; `SendOpts` local copiado; stages como `string`; `isMenuEscapeText` duplica `isMenuExitWord` (utils) |
| `flows/pilotoPago.flow.ts` | 89 | parámetros sueltos; depende de 5 exports de cliente.flow |
| `flows/pilotoRacha.flow.ts` | 20 | parámetros sueltos |
| `services/pilotoTemplates.service.ts` | 73 | parámetros sueltos |
| `services/clienteCredito.service.ts` | 49 | parámetros sueltos, `//` en vez de TSDoc, nombres en español, retornos sin tipo; `CargaClientesCreditoResumen` duplica `UpsertCreditsResult` |
| `services/credit.service.ts` → `findCreditByNumber` | — | sin `*Input` (pendiente de 2c-1) |
Lint hoy: 9 errores en estos 5 archivos. **Ningún test prueba `cliente.flow.ts` directamente** (los tests de la escalera lo simulan).

## Método (el mismo de spec-02, que funcionó)
**Fase 1a — Inventario (Tests, 1867).** Documento `docs/onboarding/spec-05-inventario.md`: cada comportamiento de `handleClienteFlow` (por stage `CLIENTE:*`) y de los flows del piloto: entrada (texto/botón/media), condición, cambios de estado (`updateConversationState`), mensajes enviados (texto exacto), guardados, y llamadas a servicios. Marca rarezas (posibles bugs) **sin arreglarlas**. El Arquitecto lo revisa; WD aprueba y decide qué rarezas se arreglan.
**Fase 1b — Tests de caracterización (Tests).** Contra el código real de `cliente.flow.ts` y los flows del piloto, aislando solo la frontera (envío de WhatsApp, BD/servicios). Fijan el comportamiento actual. Solo archivos de test; producción sin diff. Revisor → PASA.
**Fase 2 — Corregir (Implementador)**, con los tests de 1b como red de seguridad. Cero esperados cambiados (salvo rarezas aprobadas por WD).

## Diseño de la Fase 2
- **Stages como type con nombre:** `CLIENTE_STAGES` as const + `ClienteStage` en `shared/` (mismo patrón que `RENOVACION_STAGES`).
- **Un handler por stage** en un mapa `Record<ClienteStage, ClienteStepHandler>` (mismo patrón que renovación); `handleClienteFlow` queda como índice. Cada función ≤50 líneas, complejidad ≤10.
- **Types:** `ClienteFlowInput`, `ClienteContext`, `*Input` de cada función en `types/cliente.types.ts`; `slots` tipado (sin `any`); `SendOpts` único (el de `flows/_shared.ts`).
- **Reutilizar:** `isMenuEscapeText` → `isMenuExitWord` (utils); textos/mensajes en un mapper puro (`clienteMessages.mapper.ts`) con sus funciones de armado.
- **Servicios:** `findCreditByNumber(input)`; `clienteCredito.service.ts` completo, nombres en inglés (D-b: campos de datos se quedan), `CargaClientesCreditoResumen` derivado de `UpsertCreditsResult`.
- **Llamadores:** `pilotoPago`, `pilotoRacha`, `pilotoTemplates`, `renovacion.flow` y los steps (`activeFlows`, `keywords`, `navigation`, `specialButtons`) ajustan la llamada; los archivos del piloto se corrigen completos.
- `console` → logger sin PII; sin `as`/`any`/`interface`; TSDoc; §8.

## Decisión para WD: cómo se revisa la Fase 2
| | **Opción A — por entregas con PASA al final del bloque (recomendada)** | Opción B — un solo diff |
|---|---|---|
| Cómo | El implementador entrega en 3–4 partes chicas (servicios → flows del piloto → cliente.flow → llamadores). El Revisor audita cada entrega (hallazgos) pero el **PASA** es uno solo, al final, cuando todo el bloque cumple | Todo de una vez |
| A favor | Diffs chicos que WD revisa en el IDE; nadie da PASA sobre un estado a medias | Una sola revisión |
| En contra | Entre entregas hay archivos a medio corregir (no se despliega hasta el PASA final) | ~600 líneas en un diff: difícil de revisar |

## Criterios de PASA (Fase 2)
- Los 5 archivos + `findCreditByNumber` cumplen completos: lint 0, `*Input`/types con nombre, cero regex fuera de utils, cero duplicados, stages tipados, ≤50 líneas, sin `console`/`any`/`as`/`interface`, TSDoc, nombres en inglés.
- Tests de 1b verdes con **cero esperados cambiados** (salvo rarezas aprobadas).
- tsc 0 · typecheck 0 · deps:check 0 · vitest verde.

## Fase 1a — ✅ inventario aprobado por WD (2026-12-01: "sí apruebo todo, 3 intentos, son 6 dígitos")
Inventario: `spec-05-inventario.md` (C0–C22, P1–P6, R1, T1–T9, S1–S4; 26 rarezas). Revisado por el Arquitecto contra el código (#9, #11, #15 verificadas).

**Rarezas que se ARREGLAN en la Fase 2** (sus tests de 1b se escriben con el comportamiento actual y en la Fase 2 cambian su esperado; cambio declarado):
- #11 "Reenviar comprobante" → directo a `espera_comprobante` conservando el crédito verificado (sin menú principal ni re-verificación).
- #14 Con comprobante en revisión, los botones del piloto ("Ya pagué" / "🧾 Mandar comprobante") responden "ya tenemos tu comprobante en revisión" + botón reenviar.
- #15 En stage `ASESOR`, una foto NO crea `PaymentProof` ni saca de ASESOR (el comprobante automático no aplica).
- #9 "Datos para pagar": se cambia el stage **antes** de enviar.
- #16 `recibirComprobanteLigado` guarda `slots.cliente` y respeta el resultado de `handleClienteFlow`.
- ~~#21~~ **Retirada (corrección de Tests, verificada por el Arquitecto):** `sendTemplate` y `saveOutgoingMessage` ya normalizan el `waId` por dentro; no hay mensaje guardado bajo otro teléfono. No es bug; no se cambia comportamiento.
- #20 Carga del piloto: errores por fila de `bulkWrite` (como `upsertCredits`), no 500 total.
- #1 Dentro del flujo de cliente se usa la misma regla de "volver al menú" que el resto del bot (frases incluidas); no cuenta como intento.
- #4 "Número no encontrado" vuelve a pedir el número (igual que "nombre no corresponde").
- #7 En `confirma_nombre` se acepta "sí"/"no" escrito.
- #8 Sin nombre guardado no se pregunta "¿Tu nombre es ?".
- #10 Foto no descargada → "No pudimos recibir tu foto, intenta de nuevo".
- #17 Cliente del piloto sin crédito activo → mensaje que lo explica.
- **#6 Tope de 3 intentos:** al 3er fallo se da el teléfono de contacto y regresa al menú.
- **#3 Número de crédito = exactamente 6 dígitos:** un texto que no da 6 dígitos tras normalizar → "El número de crédito tiene 6 dígitos" y **no** consume intento.
- Se resuelven con la corrección misma: #18 (`messageId` al guardar), #19 (logger), #22 (stages tipados), #23 (`.lean()` tipado), #24 (duplicados), #26 (`clienteCreditoCsv.mapper.ts` entra al bloque).
**Se quedan como están:** #13, #12, #25 (y #2, #5 quedan cubiertos por #3/#6).

## Fase 1b — despachada (Tests)
Aislar solo la frontera: **modelos** (`Credit`, `ClienteCredito`, `PaymentProof`, `Conversation`) y **envío de WhatsApp**; los services corren reales (§13). Tests con el comportamiento **actual** (incluidas las rarezas). Solo archivos de test; producción sin diff. Revisor → PASA.

**Resultado Fase 1b:** ✅ PASA (Revisor, 2026-12-01, ronda 2). 79 tests de caracterización (proyecto `clientes`, setup compartido de la 03c), textos literales, rarezas marcadas con su número, frontera aislada (modelos, WhatsApp, env); producción sin diff. Suite 1192 verde.

## Fase 2 — despachada (Implementador, por entregas; PASA único al final)
Orden: **E1** servicios (`credit.service.findCreditByNumber`, `clienteCredito.service.ts`, `clienteCreditoCsv.mapper.ts`) → **E2** flows del piloto (`pilotoPago`, `pilotoRacha`, `pilotoTemplates.service`) → **E3** `cliente.flow.ts` (stages tipados, un handler por stage, rarezas aprobadas) → **E4** llamadores (steps) y cierre. Cada entrega deja tsc, typecheck y vitest verdes (los llamadores ajustan su forma de llamada en la misma entrega; su corrección completa llega en su entrega). Cada arreglo de rareza cambia el esperado del test marcado con su número, declarado en el reporte de la entrega.

**E1 — hallazgos del Revisor y decisiones del Arquitecto (2026-12-02):**
- `normalizeCreditNumber` se tocó → `*Input` (sin excepción). Sus llamadores son todos código que se queda (`credit.mapper.ts`, `clienteCreditoCsv.mapper.ts`, `credit.service.ts`) + el setter de `models/Credit.ts`, que la envuelve como callback del framework (igual que D1).
- `toUpsertOperation` duplicado en `credit.service` y `clienteCredito.service` → una sola función genérica (la llave por parámetro).
- `writeCredits` / `writeProfiles` (mismo try/catch de `bulkWrite`) → una sola función genérica por modelo, que devuelve el resumen con errores por fila.
- `clienteCreditoCsv.mapper.ts` tiene 4 regex en línea (`/\D/g`, `/^52\d{10}$/`, `/[|;,\s]+/`, `/^\d+$/`), no solo la de la rareza #26 → **las 4** a `utils/` con nombre y función (archivo completo).
- **`models/ClienteCredito.ts:15`** (hallazgo del Revisor): el setter de `numeroCredito` usa `/\D/g` en línea → **entra al bloque**: llama a `normalizeCreditNumber` de utils (mismo arreglo que `models/Credit.ts` en 2c-1). El modelo se corrige completo.
- Tests quitó el caso S4 `findCreditByNumber(null)`: aceptado (`numeroCredito` es `required` y el type ya no admite `null`).
**E2 (Revisor, 2026-12-02):** sin bloqueantes en código. Para E3: type de `slots.cliente` y `purpose` con nombre (hoy literal en `receiveLinkedReceipt`). Aprobado `ASESOR_STAGE` en `shared/` (lo usa pilotoPago; los otros usos del literal quedan fuera del bloque). **Texto nuevo de #17 pendiente de WD.**
**Texto #17 aprobado por WD (2026-12-02, opción C):** "No encontramos un crédito ligado a este número de WhatsApp. Si ya eres cliente, toca 💳 Datos para pagar o 🧾 Ya pagué y escribe tu número de crédito (6 dígitos). Si no eres cliente, toca ↩️ Menú principal." Los nombres de botones salen de `CLIENTE_MENU_BUTTONS` para no desalinearse. Entra en E3.
**E3 (Revisor, 2026-12-02):** bloqueante C15 — `cliente.flow` llamaba `PaymentProof.findOneAndUpdate` directo, **Corrección:** el comentario "Modelo usado directamente (decisión del usuario)" sí existía en el código previo (`cliente.flow.ts:15`); no fue atribución falsa. Hay una decisión previa de WD → **pendiente que WD confirme**: (a) mover a `services/paymentProof.service.ts` con `*Input` (entra completo al bloque; recomendación del Arquitecto por las reglas nuevas) o (b) mantenerlo en el flow. Pendientes de WD: texto de #6 y destino tras el 3er intento; #22 (stage `CLIENTE:*` desconocido → menú de cliente); C21 (`sendClienteMenu` sin console+relanzar; el worker registra el error).

**Decisiones WD sobre E3 (2026-12-02):**
- **C15 / #11 reenvío (cambia el diseño):** tocar "Reenviar comprobante" lleva a `espera_comprobante` (sin re-verificar) y **el comprobante anterior se queda `pendiente`**. Solo cuando llega el comprobante nuevo, el anterior pendiente se marca `regresado_por_cliente` y se crea el nuevo. Si nunca llega otro, el anterior sigue pendiente para revisión. La operación vive en `services/paymentProof.service.ts` (`*Input`; el archivo entra completo al bloque).
- **#6 texto (3er intento):** "No pudimos encontrar tu número de crédito después de 3 intentos. Comunícate al {CONTACTO_TEL} de lunes a viernes de 8:30 a.m. a 5:30 p.m. y con gusto te ayudamos." Sin teléfono configurado: "No pudimos encontrar tu número de crédito después de 3 intentos." El horario es constante con nombre en `shared/`. Después → menú principal.
- **#22:** WD no lo considera necesario (las conversaciones inactivas se borrarán) → **se conserva el comportamiento anterior**: un stage `CLIENTE:*` desconocido devuelve `handled: false` y la escalera sigue. Su test vuelve al esperado original.
- **C21:** aceptado (el error se registra una sola vez, en el worker).
**Aclaración de #11 (Arquitecto, 2026-12-02, sobre hallazgo del Revisor en E3 ronda 2):** la implementación marcaba como regresado el pendiente más reciente en **cualquier** comprobante nuevo; eso descartaría comprobantes reales (p.ej. el de la semana 1 al llegar el de la semana 2) y cambiaría #13, que WD pidió dejar. La intención de WD es **solo tras "Reenviar comprobante"**:
- "Reenviar" deja una marca tipada en `slots.cliente` (p.ej. `replacesPending: true`); `receivePaymentProof` la recibe en su `*Input` y solo entonces reemplaza.
- Orden seguro (§12): primero se crea el nuevo; después se marca `regresado_por_cliente` el pendiente más reciente **distinto** del recién creado. Si la creación falla, el anterior sigue pendiente.
- Sin marca de reenvío, todo comprobante nuevo se suma como pendiente, igual que hoy.
**Registrado (barrida):** los 4 estados de `PaymentProof` viven literales en `models/PaymentProof.ts:27` y en el controller, y 2 en `shared/paymentProof.constants`; unificar en una sola constante cuando esos archivos se toquen.

**E4 — alcance (Arquitecto, 2026-12-02, sobre duda del Implementador):** E3 tocó `controllers/paymentProof.controller.ts` (panel de comprobantes, código que se queda) → por la regla de WD ("lo que se queda se corrige completo") entra **completo** (opción B): `notifyClienteResultado`, `listPaymentProofs`, `updatePaymentProofStatus`, `isValidStatus` — handlers delgados (D1), `*Input`, sin `as`/`any`/`console`, complejidad ≤10, whitelist de campos en el PATCH (§23), DTO en la lista si devuelve documentos crudos. La operación "sacar de `comprobante_pendiente` y borrar `slots.cliente`" va a un service nuevo `services/clienteConversation.service.ts` (`*Input`), no al controller. Además se cierra aquí la barrida registrada: **los 4 estados de `PaymentProof` en una sola constante** en `shared/paymentProof.constants.ts`, usada por `models/PaymentProof.ts` y el controller. Si la lista del panel cambia de forma, se ajusta `client/` en este mismo cierre.
**E4 — DTO de comprobantes (Arquitecto, 2026-12-02, mismo criterio que D-a del 2c):** `PaymentProofDto` = `{ id, waId, numeroCredito: string | null, mediaUrl, mimeType: string | null, status, createdAt (ISO) }` (solo lo que usa el panel; `monto` no se muestra hoy → fuera, se agrega si WD lo pide). `GET /api/payment-proofs` y `PATCH /:id` responden el DTO. **E4b (panel, dentro del mismo bloque y PASA único):** `client/src/types/paymentProof.types.ts`, guards + llamadas en `client/src/lib/paymentProof.ts`, `PaymentProofsPanel.tsx` completo y partido (§8, como créditos). **Servidor y panel se despliegan juntos.**

## ✅ Resultado del bloque: PASA ÚNICO (Revisor, 2026-12-02, E1–E4)
48 archivos del servidor + panel (créditos y comprobantes) corregidos completos. tsc 0 · typecheck 0 · lint 0 · deps:check 0 · vitest 56 / 1322 (verificado por el Arquitecto) · panel tsc 0. Cero esperados cambiados fuera de las rarezas aprobadas. Cambios declarados extra: `GET`/`PATCH /api/payment-proofs` con DTO; PATCH con id inválido → 404; revisión de comprobante atómica (`findByIdAndUpdate`); todos los mensajes del flujo de cliente guardan `messageId`. **Desplegar servidor y panel juntos.** Prueba manual WD: ver `estado-actual.md`.
