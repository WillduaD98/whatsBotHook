# Spec 03 — Tarea 0: palabras de campaña entran al filtro rápido + registro de origen

**Origen:** `flujo-prospectos-v1.md` (aprobado WD, 2026-12-01), tarea 0 del orden acordado.
**Estado:** ✅ aprobado WD (2026-12-01): opción B, APLICO se queda en el catálogo. Despachado al Implementador.

## Objetivo
Que todo prospecto que llega con una palabra de la publicidad (**SURTIR, APLICAR, ASESOR**) entre al filtro rápido que ya existe (flujo Engage) y que quede guardado con qué palabra llegó.

## Por qué (problema verificado en el código)
La publicidad corre hoy y las 3 palabras fallan:
- **SURTIR:** no coincide con nada → intención desconocida (`intents.step.ts`) → "Ups, no te entendí del todo…" + menú.
- **ASESOR:** `detectIntent` (`router.service.ts`) → `ASESOR` → `enterAsesor`: modo atención humana; el bot deja de responder solo.
- **APLICAR:** `detectIntent` → `QUIERO_CREDITO` → otro camino. Solo "APLICO" exacto entra a Engage (`menuShortcuts.step.ts`, regla `engageTrigger`, E27: `textUpper === "APLICO"`).
- Nadie guarda con qué palabra llegó el prospecto → no se puede medir qué campaña trae clientes.

## Alcance
**Dentro:** reconocer las palabras, mandarlas a Engage, guardar el origen.
**Fuera:** el flujo nuevo (tareas 4–5), estados del prospecto y reporte en el panel (tarea 2), anuncios *click-to-WhatsApp* (`referral`, tarea 2), palabras configurables desde el panel.

## Regla de reconocimiento
- Se compara el **mensaje completo** compactado (`menuCandidateCompact`: minúsculas, sin acentos, solo letras y números) contra el catálogo. Acepta "Surtir", "SURTIR!", "surtír", " aplicar ".
- **Solo mensaje exacto.** "quiero hablar con un asesor" sigue yendo a atención humana; "quiero aplicar a un crédito" sigue su camino actual. Motivo: el anuncio de Meta manda la palabra sola; con "contiene" secuestraríamos a quien sí pide una persona.
- Catálogo: `SURTIR`, `APLICAR`, `ASESOR`, `APLICO` (APLICO ya entraba a Engage; se conserva y también se registra). `INFORMACIÓN` sigue entrando a Engage como hoy, **no** se registra como campaña. `RETOMAR` no cambia.

## Decisión para WD: dónde se guarda el origen
| | Opción A — campos en `Conversation` | **Opción B — colección propia `CampaignTouch` (recomendada)** |
|---|---|---|
| Qué es | `firstCampaignKeyword`, `firstCampaignAt`, `lastCampaignKeyword`, `lastCampaignAt` en el modelo de conversación | Un documento por teléfono: primera palabra/fecha, última palabra/fecha, número de veces |
| A favor | Un archivo menos | Sobrevive al borrado de chats inactivos (tarea 7) sin lógica especial; es la base directa de la tarea 2 (estados + reporte); no engorda `Conversation` |
| En contra | La tarea 7 tendría que cuidar no borrar estos campos; la tarea 2 los mueve de todos modos | Un modelo más |
| Me haría cambiar de opinión | Si WD decide que la tarea 2 vive dentro de `Conversation` | — |

## Diseño (con opción B)
| Archivo | Cambio | Tipo |
|---|---|---|
| `server/src/shared/campaign.constants.ts` (nuevo) | `CAMPAIGN_KEYWORDS = ["SURTIR", "APLICAR", "ASESOR", "APLICO"] as const` + `type CampaignKeyword` derivado, con TSDoc | constante |
| `server/src/types/incomingMessage.types.ts` | `IncomingTextSignals.campaignKeyword: string \| null` (TSDoc; la palabra normalizada en MAYÚSCULAS) | type |
| `server/src/mappers/incomingText.mapper.ts` | función pura `matchCampaignKeyword(menuCandidateCompact, catalog: readonly string[]): string \| null` (el catálogo entra por parámetro para que la tarea 0b lo cambie a BD sin tocar esta función); `readTextSignals` la llama con `CAMPAIGN_KEYWORDS` y llena `campaignKeyword` | puro |
| `server/src/services/incomingSteps/menuShortcuts.step.ts` | `engageTrigger` (E27): entra si `signals.campaignKeyword !== null` **o** contiene INFORMACIÓN/INFORMACION; reemplaza `textUpper === "APLICO"`. No entra si la conversación ya está en `ENGAGE*` **o `PRE_SOLICITUD*`** (usar `isInBotFlow(stage)`) — corrección del Arquitecto, ver nota | I/O |
| `server/src/models/CampaignTouch.ts` (nuevo) | `waId` (único, índice), `firstKeyword`, `firstAt`, `lastKeyword`, `lastAt`, `touchCount`; las palabras como `String` **sin `enum`** (la tarea 0b permite agregar palabras desde el panel); `timestamps` | modelo |
| `server/src/types/campaign.types.ts` (nuevo) | `CampaignTouchLean` derivado del modelo (`InferSchemaType`) — solo si algún archivo lo usa | type |
| `server/src/services/campaignTouch.service.ts` (nuevo) | `recordCampaignTouch(waId, keyword)`: **una** operación atómica `findOneAndUpdate({ waId }, { $setOnInsert: first*, $set: last*, $inc: { touchCount: 1 } }, { upsert: true })` (§12) | I/O |
| `server/src/services/incomingMessage.service.ts` | tras guardar el mensaje entrante y antes de los grupos: si `signals.campaignKeyword`, `recordCampaignTouch`. Se registra **aunque** el prospecto esté a media conversación (el registro no depende del ruteo) | orquestador |

**Falla al registrar:** mismo patrón aceptado que `saveIncomingSafely` — se atrapa, `log.warn` con el `messageId` y la palabra (sin teléfono, sin texto), y el bot **sigue respondiendo**. Medir no puede tumbar la atención al prospecto.

**Implementa:** Implementador (1863) — es código del bot fuera de `modules/onboarding/`; reglas generales de CLAUDE.md.

## Tarea 0b (siguiente, pedida por WD 2026-12-01)
Palabras de campaña **configurables desde el panel**: agregar, activar/desactivar, para cuantificar y probar campañas. El catálogo pasa de `CAMPAIGN_KEYWORDS` (constante) a una colección en BD sembrada con las 4 actuales; el bot lo lee con caché corta. Todas las palabras activas entran al mismo flujo (regla WD). Spec aparte. La tarea 0 queda preparada: catálogo por parámetro y palabras sin `enum`.

## Cambio de comportamiento (declarado)
- SURTIR, APLICAR, ASESOR (mensaje exacto) → entran a Engage en vez de "no te entendí" / atención humana / `QUIERO_CREDITO`.
- "APLICO" con espacios o signos alrededor ahora también entra (antes solo exacto).
- **Corrección (Arquitecto, 2026-12-01, a partir de Tests):** el spec se contradecía. E27 corre antes que Pre-Solicitud (E30, `intents.step.ts`), así que una palabra de campaña a media pre-solicitud mandaba al prospecto a Engage y perdía su avance (ya pasaba con "APLICO" en HEAD). Ahora: en `ENGAGE*` o `PRE_SOLICITUD*` la palabra **no** cambia de flujo, solo se registra. Cambio de comportamiento también para "APLICO" e "INFORMACIÓN" en ese caso (regla única: a media Engage/Pre-Solicitud, E27 no saca a nadie). Si algún test de E27 con stage PRE_SOLICITUD + APLICO/INFORMACIÓN espera Engage, ese esperado cambia por esta regla (declarado).
- Nada más cambia en la escalera.

## Tests esperados (Tests, 1867)
- `matchCampaignKeyword`: cada palabra en mayúsculas/minúsculas/acentos/signos → su valor; "quiero hablar con un asesor", "aplicar credito", "retomar", "informacion", "" → `null`.
- Escalera (`incomingMessage.*.test.ts`): SURTIR / APLICAR / ASESOR / Aplico → `enterEngageFlow`; "quiero hablar con un asesor" → sigue `enterAsesor`; con stage `ENGAGE:q1` + "SURTIR" → no re-entra; con stage `PRE_SOLICITUD:*` + "SURTIR" → sigue en su flujo **y** se registra.
- `recordCampaignTouch`: primera vez crea first = last; segunda con otra palabra conserva first, cambia last, `touchCount` 2. Patrón de pruebas de modelos del repo.
- Falla del registro → el bot igual responde, `warn` sin teléfono.
- Esperados existentes de E27 ("APLICO", INFORMACIÓN) **no cambian**.

## Criterios de PASA (Revisor, 1864)
- Solo los archivos de la tabla; 0 `any`/`as` (salvo `as const`)/`interface`; types exportados solo en `*.types.ts`; constantes en `shared/`; TSDoc en lo exportado; §8.
- Upsert atómico (§12); sin `$where` ni objetos crudos del cliente en el filtro (§24): `waId` y `keyword` ya normalizados/tipados.
- Logs sin teléfono ni texto del mensaje (§22).
- No abre ni toca rutas/endpoints (§23).
- tsc 0 · typecheck 0 · lint 0 en tocados · deps:check 0 nuevas · vitest verde · ningún esperado previo cambiado.

## PII
El teléfono (`waId`) ya se guarda en `Conversation`; aquí se repite como llave. No hay imágenes ni datos de identidad. Retención: la decide la tarea 7 (registro mínimo se conserva).

**Resultado tarea 0:** ✅ PASA (Revisor, 2026-12-01, ronda 2). Nuevos: `shared/campaign.constants.ts`, `models/CampaignTouch.ts`, `services/campaignTouch.service.ts`, tests `incomingMessage.campaign.test.ts` (17), `campaignTouch.service.test.ts` (4). Modificados: `incomingMessage.types.ts`, `incomingText.mapper.ts`, `menuShortcuts.step.ts`, `incomingMessage.service.ts`, `incomingText.mapper.test.ts` + harness. tsc 0 · typecheck 0 · lint 0 (15 archivos) · deps:check 0 · vitest 44 / 932 (verificado por el Arquitecto) · shuffle 162/162. Ningún esperado previo cambió. **Desviaciones aceptadas:** no se creó `CampaignTouchLean` (nadie lo usa); tests de campaña en archivo nuevo (text.test.ts en el límite de 300).
**Recomendaciones (no bloqueantes):** R1 función `toCompact` (regex repetida 2 veces); R2 `CampaignKeyword` sin uso — se resuelve en 0b; R3 setup de tests copiado en 4 archivos (sacar env a setup común); R4 dos palabras simultáneas del mismo teléfono pueden perder un toque (warn); R5 el warn no dice la causa; R6 sin BD real en tests del service (`mongodb-memory-server`, dependencia nueva).
**Pendiente WD:** prueba manual antes del deploy: SURTIR, APLICAR, ASESOR → filtro rápido; "quiero hablar con un asesor" → atención humana.
