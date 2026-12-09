# spec-28 — Ubicación del negocio en el panel

**Estado:** aprobado por WD (partes 1 y 2, alcance opción A). Despachado 2026-12-09.

## Por qué

WD (2026-12-09): "en la tarjeta solo tengo cobertura y no me sale nada de las coordenadas. Revisemoslo por favor por que si se esta pidiendo no tengo ni idea de donde y en caso de agendar cita no se a donde mandar a mi Asesor sin ese dato".

WD (2026-12-09), antes: "creo hay un error en el flujo […] cuando pide la ubicacion manda tambien el monto a calcular, entonces nunca le dan al boton de 'mandar ubicacion' pero pueden continuar con su flujo".

Lo que encontró el Arquitecto (código, 2026-12-09):

1. El bot **no** se salta la ubicación. En el paso de ubicación solo avanza con una ubicación real de WhatsApp (`flows/prospectCoverage.flow.ts:84`, `:93`).
2. La ubicación se guarda en `Prospect.location` (`{ lat, lng }`), pero **ninguna pantalla del panel la muestra**. La ficha del embudo la excluye a propósito: `mappers/funnelDetail.mapper.ts:1-3`, `types/funnelDetail.types.ts` ("ni ubicación"), `spec-14-embudo-crm.md:566`. Esa exclusión fue una decisión del Arquitecto, no de WD; con este spec se revierte.
3. El mensaje de ubicación del prospecto **no se guarda en el historial del chat**. `services/incomingMessage.service.ts:96-100` lo manda a `handleProspectLocation` y regresa antes de guardarlo. Por eso en el chat se ve "Compártenos la ubicación…" y enseguida la lista de montos, sin nada del cliente en medio. Por el mismo `return`, esa ubicación tampoco ejecuta `upsertConversation`, así que no renueva `lastUserInteractionAt` (la ventana de 24 h).

## Aprobado por WD

WD (2026-12-09): "me parece bien ambas recomendaciones". Las dos recomendaciones eran:

1. **Ficha del embudo:** en la sección "Ubicación", un renglón **"Negocio"** con el link **"Ver en mapa"**, que abre Google Maps en el punto exacto que mandó el cliente. Si la ubicación cae fuera de la ciudad que eligió, sale un aviso al lado.
2. **Chat del panel:** el mensaje de ubicación del cliente se guarda en el historial y se muestra como **"📍 Ubicación compartida"**, con el mismo link "Ver en mapa".

Condiciones que se le dijeron a WD y quedan como reglas del spec:

- El panel ya exige sesión; las coordenadas solo viajan por rutas con `requireAuth`.
- El link no usa llave de Google: es una URL pública de Google Maps, y Google recibe el punto solo cuando alguien le da clic.
- Funciona para los prospectos que ya mandaron su ubicación, porque el dato ya está guardado. No hace falta migración.
- Las coordenadas **no** se loguean (§18/§22).

## Parte 1 — Ficha del embudo

**Servidor**

- Hoy `FunnelProspectAnswersLean` (`types/funnelDetail.types.ts`) es un `Pick` de `ProspectLean`. Se le agregan `location` y `flags`, y el TSDoc del type se corrige: ya no dice "ni ubicación".
- `FunnelProspectAnswersDto` agrega dos campos:
  - `businessLocation`: `{ lat: number; lng: number } | null`. Usa un type con nombre; buscar primero si ya existe uno para `{lat,lng}`, p. ej. el de `ProspectLocationSchema` o `InboundLocation`.
  - `outsideChosenCity`: `boolean`. Es `true` si `flags` incluye `"UBICACION_FUERA_DE_CIUDAD"` (usar la constante que ya existe en `shared/prospect.constants.ts`, no el literal).
- Archivos:
  - `mappers/funnelDetail.mapper.ts`: mapea los dos campos y corrige el comentario de arriba. Sigue sin mandar nombre completo, fotos, comprobante ni las demás marcas internas.
  - La consulta del service que arma estas respuestas debe proyectar `location` y `flags`. El Implementador la ubica en el inventario.

**Panel**

- `client/src/schemas/funnel.schema.ts`: agrega `businessLocation` (objeto `lat`/`lng` numéricos, `.nullable()`) y `outsideChosenCity` (boolean). Son datos que salen del servidor, así que no llevan `.max()` (§4).
- `client/src/types/`: el type del par `{lat,lng}`, si hace falta uno con nombre, en el `*.types.ts` del dominio. Nada en `client/src/types.ts`.
- **Link a Google Maps:** una función en `client/src/lib/googleMaps.ts`, el tema "Google Maps" que ya existe (hoy solo lee la llave). La función recibe un `*Input` con `lat`/`lng` y devuelve la URL `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`, armada con `URL` y `URLSearchParams` nativos, sin concatenar a mano. La URL base es una constante con nombre en el mismo archivo. No usa la llave.
  - **Decisión de librería (Arquitecto, §13):** son pocas líneas con APIs nativas del navegador, así que no se justifica una dependencia. No se consulta al especialista.
- `client/src/lib/funnelContact.ts` → `locationRows`: agrega un renglón "Negocio" después de Ciudad.
- `client/src/components/funnel/FunnelProspectAnswers.tsx`, o un subcomponente si pasa de 50 líneas:
  - El renglón "Negocio" muestra el link **"Ver en mapa"**, que abre en pestaña nueva con `target="_blank"` y `rel="noopener noreferrer"`.
  - Sin ubicación, se ve "Sin dato" como los demás renglones.
  - Con `outsideChosenCity`, se ve un aviso corto al lado: **"fuera de la ciudad que eligió"**.
  - Reusar el renglón y los estilos que ya existen; no crear otro componente de renglón.

## Parte 2 — Ubicación en el chat

**Servidor**

- `services/incomingMessage.service.ts`: el mensaje de ubicación del prospecto **se guarda en el historial y renueva la conversación** antes de que lo atienda su flujo. Se cambia el orden de `processIncomingMessage` para que el mensaje pase por `upsertConversation` y por el guardado antes de `handleProspectLocation`. Si `handleProspectLocation` lo atiende, la escalera no corre, igual que hoy. Las ubicaciones que no son del prospecto se siguen guardando igual, ahora con sus coordenadas.
  - El Implementador revisa en el inventario si `registerFunnelEntrySafely` y `recordCampaignTouchSafely` deben correr también para la ubicación del prospecto (hoy no corren) y propone. No se decide aquí.
- **Aclaración (Arquitecto, 2026-12-09, a pregunta de Tests; sale de lo aprobado por WD: "el mensaje de ubicación del cliente se guarda y se muestra como 📍 Ubicación compartida"):** **toda** ubicación que manda un cliente, sea del prospecto o no, se guarda con el mismo texto y con sus coordenadas. Hoy la que no es del prospecto se guarda con `text: ''`; ese esperado cambia a propósito. La ubicación no trae archivo, así que se guarda sin `mediaUrl`, igual que hoy.
- **Texto guardado:** `"📍 Ubicación compartida"`, como constante con nombre en el `shared/*.constants.ts` que corresponda. Las coordenadas se guardan en el mensaje; el campo lo propone el Implementador en el inventario (p. ej. `metadata` o un campo `location` nuevo en `Message`).
- `mappers/incomingMessage.mapper.ts` (`buildIncomingMessageRecord`, `IncomingMessageRecord`): lleva las coordenadas cuando el mensaje es de ubicación.
- El DTO del mensaje (`mappers/messageDto.mapper.ts`, `types/panelMessage.types.ts`) manda las coordenadas al panel; `null` si no es ubicación.

**Panel**

- `client/src/schemas/message.schema.ts` agrega las coordenadas (nullable).
- `client/src/lib/message.ts` agrega el tipo de adjunto "ubicación" al lado de los que ya existen (`MessageAttachmentKind`).
- `MessageAttachment.tsx` lo pinta con el link "Ver en mapa", usando la **misma** función de `lib/googleMaps.ts` de la parte 1. Duplicarla es bloqueante.

## Alcance en `context.service.ts` — decidido por WD: opción A

La parte 2 obliga a tocar `saveIncomingMessage` en `services/context.service.ts` para que acepte las coordenadas. Ese archivo es legado: 120 líneas, 6 errores de lint, `any`, parámetros sueltos y `updateMessageStatusByWamid` no atómica. Por la regla "archivo tocado = corregido completo" (WD, 2026-12-03, en estado-actual.md), corregirlo entero cambia las firmas de `updateConversationState` (22 llamadas en 9 archivos) y `saveOutgoingMessage` (8 llamadas en 5 archivos). Eso arrastra cada uno de esos archivos y funciones a corrección completa.

Opciones para WD:

- **A (recomendada):** en `context.service.ts` se corrige completa solo la función `saveIncomingMessage` (type `*Input` con nombre, sin `any`, coordenadas). El resto del archivo sigue como deuda escrita, igual que hoy, y se corrige en su tarea propia. Es una excepción escrita a la regla, como la que WD aprobó en spec-25.
- **B:** se corrige `context.service.ts` completo en este spec, con toda la cascada. Es mucho más grande y tarda más.
- **C:** se hace solo la parte 1 ahora. La parte 2 espera a la tarea propia de `context.service.ts`.

**WD (2026-12-09): "Opcion A".** Excepción escrita a "archivo tocado = corregido completo": en `context.service.ts` se corrige completa **solo** `saveIncomingMessage` (con type `SaveIncomingMessageInput` o el nombre que proponga el inventario, en `types/`, sin `any` y con las coordenadas). `upsertConversation`, `saveOutgoingMessage`, `getRecentMessages`, `updateConversationState` y `updateMessageStatusByWamid` no se tocan; siguen como deuda en estado-actual.md. El Revisor **no** exige corregir el resto del archivo en este spec. Si el inventario muestra que hace falta tocar algo más de ese archivo, se pregunta antes.

## Reglas para todos (recordatorio)

- Types solo en `types/*.types.ts` (servidor) y `client/src/types/<dominio>.types.ts` (panel).
- `*Input` en toda función nueva o tocada; sin `any`, `as` ni `interface`; TSDoc.
- Regex solo en `utils/` y `client/src/lib/`.
- Límites solo en los archivos de límites.
- Nada de PII en logs: ni coordenadas ni teléfono.
- No se abre ninguna ruta nueva; las que cambian siguen con `requireAuth`.
- Tests: esperados literales. Un caso cuida que la ficha mande `businessLocation` y `outsideChosenCity`, y otro que la ubicación del prospecto quede guardada en el historial con su texto y coordenadas.
- El test de `incomingMessage.prep.test.ts` "ahí termina: ni conversación ni historial" **cambia a propósito** por este spec (WD aprobó guardar la ubicación en el chat). Es un cambio declarado, no una regresión.
- Panel: sin tests automáticos (decisión de WD). Verificación con `tsc` y lint.

## Prueba manual de WD (después del deploy)

1. Abrir en el embudo un prospecto que ya mandó su ubicación. Debe verse "Negocio: Ver en mapa", y el link abre Google Maps en el negocio.
2. Si el prospecto mandó su ubicación fuera de la ciudad que eligió, debe verse el aviso "fuera de la ciudad que eligió".
3. Mandar una ubicación nueva desde WhatsApp en el paso de ubicación. En el chat del panel debe aparecer "📍 Ubicación compartida" con "Ver en mapa", y después la lista de montos.

## Decisiones del inventario (Arquitecto, 2026-12-09)

Sobre el inventario del Implementador:

1. **Se exporta `geoPointSchema`** de `client/src/schemas/coverage.schema.ts` y se reusa en `funnel.schema.ts` y `message.schema.ts`; repetir `z.object({lat,lng})` sería duplicado. Del lado del servidor se reusa `GeoPoint` (`types/coverage.types.ts`) y `ProspectLocationSchema` (`models/Prospect.ts`).
2. **`OUTSIDE_CHOSEN_CITY_FLAG`** va en `shared/prospect.constants.ts`, con el patrón de `REPEATED_PHOTO_FLAG`. El literal de `flows/prospectCoverage.flow.ts:101` se cambia por la constante para que quede una sola fuente (§6). Ese archivo entra al alcance y se revisa completo (hoy tiene 0 errores de lint).
3. **El renglón de la ficha se reusa:** `FunnelAnswerRow` agrega los opcionales `href` y `note`, y `FunnelAnswerRows.tsx` los pinta. No se crea otro componente de renglón.
4. **Hogares:**
   - `GoogleMapsPointInput` va en un archivo nuevo, `client/src/types/googleMaps.types.ts`, el concepto "Google Maps" que ya tiene `lib/googleMaps.ts` (un concepto = un archivo).
   - `SHARED_LOCATION_TEXT` va en un archivo nuevo, `server/src/shared/incomingMessage.constants.ts`: es texto del historial del mensaje entrante, no un texto que manda el bot.
5. **Campo nuevo `location` en `Message`** (subdocumento `ProspectLocationSchema`, opcional), no en `metadata`. `models/Message.ts` se corrige completo: comentario de archivo y TSDoc.
6. **`saveIncomingMessage(input: IncomingMessageRecord)`:** se reusa el type que ya existe con esa forma exacta; crear un `SaveIncomingMessageInput` igual sería duplicado. Las demás funciones de `context.service.ts` no se tocan (opción A).
7. **Orden uniforme de `processIncomingMessage`:** la ubicación del prospecto pasa por todo lo que pasa cualquier mensaje, y `handleProspectLocation` va justo antes de la escalera. Con este orden también corren `registerFunnelEntrySafely` y `recordCampaignTouchSafely`; el Revisor pide el sí de WD (ver abajo).

**WD (2026-12-09): "si, apruebo"** el punto 7, después de esta explicación: hoy la ubicación se salta dos revisiones automáticas (si la persona está en el embudo y si el mensaje trae palabra de campaña); con el orden uniforme ya no se las salta, y no hay cambio visible para él ni para el cliente. Se aprueba el orden nuevo de `processIncomingMessage`: anuncio → contenido → media → `upsertConversation` → `registerFunnelEntrySafely` → `saveIncomingSafely` (texto y coordenadas) → señales → `recordCampaignTouchSafely` → si es ubicación y `handleProspectLocation` la atiende, termina → escalera.

## Decisión durante la implementación (Arquitecto, 2026-12-09)

Problema que reportó el Implementador: `Message.ts` importaba `ProspectLocationSchema` de `Prospect.ts`. Cinco setups de tests mockean `models/Prospect.js` completo y, con eso, truenan unos 205 tests. Además, el modelo de mensajes no debe depender del de prospectos.

Decisión: archivo nuevo **`server/src/models/geoPoint.schema.ts`** con `GeoPointSchema` (`{lat,lng}` Number required, `_id: false`, TSDoc). Lo usan:
- `Prospect.ts`: se borra `ProspectLocationSchema` y se revisa completo.
- `Message.ts`.
- **`CoverageCircle.ts`**: se borra `CoverageCircleCenterSchema`, que es la misma forma repetida y solo se usa dentro de ese archivo (grep), y `center` usa `GeoPointSchema`. Así queda una sola definición del punto en los modelos (§6). `CoverageCircle.ts` se revisa completo.

Ningún mock de tests se toca.

## Ronda 1 del Revisor — decisiones (Arquitecto, 2026-12-09)

- **B1 (copiar un punto a `{lat,lng}` repetido tres veces):** se arregla con **un** mapper puro nuevo, `server/src/mappers/geoPoint.mapper.ts`, con `*Input` y TSDoc. Lleva una función que copia el punto a `GeoPoint` y otra para el caso que puede venir vacío, que devuelve `null` y se apoya en la primera. Lo usan:
  - `funnelDetail.mapper.ts`;
  - `messageDto.mapper.ts`;
  - **`coverageDto.mapper.ts`** (`center`), que entra al alcance y se revisa completo (hoy sale con 0 errores de lint).
  Los types de entrada van en `types/coverage.types.ts`, junto a `GeoPoint`.
- **Partir `messages.routes.test.ts`:** lo pidió el Arquitecto. El archivo se tocó y pasaba de 300 líneas.
- **Texto "📍 Ubicación compartida" en toda ubicación:** confirmado, ya escrito en la parte 2 (aclaración).
- **Coordenadas que no son número (NaN):** pendiente de WD.

**WD (2026-12-09): "si apruebo"** el borde de las coordenadas que no son número, en respuesta a: "si llega una ubicación con coordenadas dañadas, ¿se guarda en el chat como '📍 Ubicación compartida' sin link al mapa?". Regla: el mensaje se guarda con el texto y **sin** `location`. Deuda aparte: `handleProspectLocation` todavía recibe esas coordenadas sin validarlas (ya pasaba antes de spec-28; va en su propia tarea, §17).

## ✅ PASA FINAL (Revisor, 2026-12-09)

- **Rondas:** 1 (NO PASA por B1, duplicación) → 2 (sin hallazgos) → borde de coordenadas que no son número (sin hallazgos).
- **Pruebas:** 3812 tests en 161 archivos (antes 3796 en 157). tsc, typecheck, deps y lint en 0. En el panel, tsc, lint y build en 0.
- **Deploy:** servidor y panel **juntos**: el panel nuevo exige `location` en cada mensaje. No hay migración. Los prospectos que ya mandaron su ubicación salen con el link desde el primer día; los mensajes de ubicación viejos salen sin link.
- **Deuda:** `handleProspectLocation` recibe las coordenadas sin validar (§17). El resto de `context.service.ts` sigue pendiente (opción A).

## Librerías evaluadas (Arquitecto, 2026-12-09; agregada después del PASA para cumplir la regla 7)

- **Link a Google Maps:** `URL` y `URLSearchParams` nativos, sin llave ni dependencia (ver parte 1).
- **Coordenadas en la frontera:** Zod, ya instalado (`geoPointSchema`).
- Conclusión: ninguna librería nueva.
