# spec-17: eventos del Embudo a Meta (tarea C)

**Pedido de WD (2026-12-08):** "necesito empezar a poner la config del intercambio de datos para meta, para optimzar las pautas y sepa a quien mandarle mis anuncios. Ya tengo el token de meta de los eventos".

**Decisiones de WD (2026-12-08):**
- **Dos productos:**
  - "1.- son clientes de producto diario… ni comprobacion de pagos ni recordatorios… me avisan de forma personal si se hizo cliente";
  - "2.- es el producto semanal… son los que cargamos en nuestra DB".
  - "llegan tambien por el anuncio", "si sabemos el monto", "me interesaria traer mas clientes del semanal".
- **Volumen y tiempos:**
  - "no colocamos muchos, si nos va bien, 1 por semana";
  - de que escribe a que se coloca, "menos de 24 horas";
  - la pauta está en aprendizaje, "130 pesos diarios x 3 anuncios".
- **Calificados:** WD dudó de "Aprobado" como "calificado": "podemos calificar estafadores y al momento de hacer el proceso que salgan rechazados". Se acordó mandar Aprobado **solo para medir**, nunca para optimizar.
- **Aprobación:** "si, me parece bien, escribe el spec, vamos a meter entonces el evento LeadSubmitted para meta".
- **Lo que WD ya tiene:**
  - el token;
  - el permiso `whatsapp_business_manage_events` ("el permiso lo tiene");
  - el aviso de privacidad actualizado ("ya lo actualice").
  - **Falta:** el ID del conjunto de datos (dataset).

## Tabla aprobada de eventos
| Momento | Evento | Uso | Fase |
|---|---|---|---|
| Solicitud completa (entra a `SOLICITUD_COMPLETA`) | `LeadSubmitted` | Medir hoy; optimizar cuando haya volumen | **C1 (este spec)** |
| Aprobado | `QualifiedLead` | **Solo medir**, nunca optimizar | C2 |
| Crédito colocado, semanal | `Purchase` con el monto (MXN) | Medir hoy; la meta es optimizar con este | C2 |
| Renovación semanal | `Purchase` | Medir. Antes se confirma contra los términos de Meta | C2 |
| Crédito colocado, diario | Por definir: Meta no confirma nombres propios en este canal | Medir, sin mezclarse con el semanal | C2 |

**Nunca se manda** estado de pago, atraso, mora, Buró ni nada financiero del cliente (términos de Meta y LFPDPPP).

**Optimización (WD la cambia en el Administrador de anuncios, no el código):**
1. hoy, conversaciones;
2. luego, `LeadSubmitted`, con unas 50 por semana;
3. al final, `Purchase`.

Meta solo confirma optimización por compra para anuncios a WhatsApp.

## Lo que dice Meta (documentación oficial, leída el 2026-12-08)
- `POST https://graph.facebook.com/{GRAPH_VERSION}/{DATASET_ID}/events`, con el token. El cuerpo es `{ data: [evento] }`.
- **Evento:**
  - `event_name`, `event_time` (segundos Unix);
  - `action_source: "business_messaging"`, `messaging_channel: "whatsapp"`;
  - `user_data: { whatsapp_business_account_id, ctwa_clid }`;
  - `event_id`.
- `event_time` no puede tener más de 7 días. Si un evento del lote es más viejo, **Meta rechaza todo el lote**.
- **Meta no quita duplicados en este canal:** la idempotencia es nuestra.
- **Sin `ctwa_clid`,** Meta pide el teléfono cifrado y `page_id`. **Esta fase solo manda eventos con `ctwa_clid`**: quien no llegó por anuncio no genera evento. Es lo más simple, y además no sale el teléfono, ni siquiera cifrado.

## C1: alcance
1. **Configuración** (`schemas/env.schema.ts`, `types/env.types.ts`, `config/env.ts`). Variables **opcionales** nuevas:
   - `META_CAPI_TOKEN`: el token de eventos. Es secreto.
   - `META_DATASET_ID`: el ID del conjunto de datos.
   - `META_WABA_ID`: el ID de la cuenta de WhatsApp Business.
   - Se reutiliza `GRAPH_VERSION`.
   - **Si falta alguna, la función queda apagada:** no se encola ni se manda nada, y se loguea UNA vez al arrancar "eventos a Meta desactivados", sin valores. El arranque no falla.
   - El Arquitecto le pasa a WD los nombres para su `.env` y Render. **Nadie lee ni edita `.env`** (§14).
2. **Bandeja de salida en Mongo** (`models/MetaConversionEvent.ts`), con el patrón de `WebhookEvent` aprobado por el especialista el 2026-12-07.
   - **Campos:**
     - `waId`;
     - `eventName`;
     - `dedupeKey`, **único**: `{leadId}:{eventName}`, para que cada lead mande cada evento una sola vez en la vida;
     - `eventTime`;
     - `ctwaClid`;
     - `status`: `PENDING` | `SENT` | `FAILED` | `EXPIRED`;
     - `attempts`, `nextAttemptAt`;
     - `lastErrorCode`: solo el código de Meta, sin mensaje crudo.
   - **Minimización:** no se guarda nombre, teléfono cifrado ni datos de la solicitud.
3. **Disparo:**
   - En **un solo lugar**, `recordFunnelStageChange` (services/funnel.service.ts), la única puerta de los cambios de etapa, tanto del bot como del panel.
   - Cuando un lead **entra** a `SOLICITUD_COMPLETA` y su teléfono tiene `AdReferral`, se encola un `LeadSubmitted` con el `lastCtwaClid` (último clic, el estándar) y `eventTime` = el momento del cambio.
   - Sin `AdReferral`, o con la función apagada, no se encola nada.
   - **Un duplicado (11000 en `dedupeKey`) se ignora en silencio**, porque es el caso esperado si vuelve a entrar. Cualquier otro error del encolado **no rompe** el movimiento del Embudo: se loguea sin PII y se sigue, igual que `moveFunnelStageByBotSafely`.
4. **Envío** (worker con `node-cron`, ya instalado; un tic por minuto):
   - toma por tic hasta `META_EVENTS_BATCH_SIZE` pendientes con `nextAttemptAt <= now`, reclamándolos de forma **atómica** (`findOneAndUpdate`, §12);
   - un evento por petición, para que uno viejo no tumbe el lote;
   - tiene timeout y un reintento con backoff (§19);
   - antes de mandar, si `eventTime` tiene más de 7 días → `EXPIRED`, sin mandar;
   - 2xx → `SENT`;
   - 4xx de datos → `FAILED`, sin reintento;
   - 5xx, 429 o error de red → `nextAttemptAt` con backoff exponencial hasta `META_EVENTS_MAX_ATTEMPTS`, y luego `FAILED`.
   - La respuesta de Meta se valida con **Zod** (§17).
   - El token **nunca** va en logs, URLs logueadas ni errores (§24).
   - **Cliente HTTP:** axios, ya instalado, y propio, como decidió el especialista (se descartó el SDK de Meta).
5. **Límites** en `shared/limits.constants.ts`, con TSDoc:
   - `META_EVENTS_BATCH_SIZE`;
   - `META_EVENTS_MAX_ATTEMPTS`;
   - `META_EVENTS_TIMEOUT_MS`;
   - `META_EVENT_MAX_AGE_MS` (7 días);
   - el backoff base.
6. **Logs** (§22): `{ eventName, status, attempts, dedupeKey }`. Nunca el `waId`, el token, el `ctwa_clid` ni el cuerpo de la petición.
7. **Panel:** en C1 no hay pantalla. WD verifica en el Administrador de eventos de Meta (pestaña "Probar eventos" / "Resumen").

## Fuera de alcance (C2, spec propio)
- Aprobado (`QualifiedLead`) y Purchase semanal: al mover a "Crédito colocado", el panel pregunta el producto y el monto.
- La renovación.
- El producto diario.
- Ver el estado de los eventos en el panel.

## Seguridad
- No se abren rutas: el envío es saliente, solo a `graph.facebook.com` (§24, salida permitida).
- El token sale solo de `env` validado.
- No sale PII a Meta en C1: solo `ctwa_clid`, el WABA id, el nombre del evento y la hora.

## Librerías
- Ninguna nueva: axios, zod y node-cron ya están instalados.
- Las decisiones del especialista (2026-12-07): cliente propio, bandeja de salida en Mongo y se descarta el SDK de Meta.

## Orden
1. Tests fija lo actual:
   - `recordFunnelStageChange` (bot y panel a `SOLICITUD_COMPLETA`);
   - `AdReferral`;
   - el arranque con env y sin las variables nuevas.
2. El Revisor manda "foto lista".
3. El Implementador manda su inventario:
   - archivos;
   - dónde va el worker y cómo arranca;
   - el `leadId` para `dedupeKey`;
   - cómo se prueba sin pegarle a Meta.
4. El Arquitecto da el OK.
5. IMPL LISTO → TESTS LISTOS → veredicto.
6. **WD:** pone las 3 variables en `.env` y Render, despliega y verifica en el Administrador de eventos.

## Nota: archivos `.env*`
**Nadie lee ni edita ningún `.env*`, tampoco `.env.example`** (regla de WD). Los nombres de las 3 variables (`META_CAPI_TOKEN`, `META_DATASET_ID`, `META_WABA_ID`) se los da el Arquitecto a WD, que los agrega él mismo a su `.env`, a `.env.example` y a Render.

## Precisiones (Arquitecto, a pregunta de Tests)
- **`event_id`** es el mismo `dedupeKey` (`{leadId}:LeadSubmitted`). Es estable entre reintentos y, si algún día se mandara dos veces, Meta ve el mismo id. El `leadId` es un id interno, no PII.
- **Una vez por lead, de por vida.** Si sale de `SOLICITUD_COMPLETA` y vuelve a entrar, no se manda otra vez, aunque haya cambiado el `ctwa_clid`. `LeadSubmitted` significa "envió su solicitud", y eso pasa una vez.
- **Sin efecto en las respuestas de hoy:** el encolado **nunca lanza** hacia `recordFunnelStageChange`. Si hoy un fallo del historial da 500, sigue igual; si falla el encolado, la respuesta no cambia (se loguea sin PII y se sigue).

## Inventario C1: decisiones del Arquitecto (2026-12-08)
Se aprueba el inventario del Implementador tal como lo propuso (archivos, worker con plazo de reserva, `leadId` en `FunnelStageChangeInput` fuera del historial, disparo y pruebas sin red). Además:
1. **Reintento solo diferido:** el siguiente intento se programa con backoff para un tic posterior; no hay segundo intento dentro del mismo tic. Esto cumple el "reintento con backoff acotado" de §19. Valores: `META_EVENTS_TIMEOUT_MS = 10 s` y `META_EVENTS_CLAIM_LEASE_MS = 2 min`. El plazo de reserva siempre es mayor que el timeout, y así lo dice su TSDoc.
2. **El actor `MIGRACION` no encola.** Sus fechas son viejas y terminarían `EXPIRED`.
3. **El token va en el encabezado `Authorization: Bearer`**, nunca en la URL ni en el cuerpo. Los logs de error usan `toSafeErrorFields`, sin URL ni config de axios.
4. **Borde (b) aprobado:** si el bot coloca directo en `SOLICITUD_COMPLETA`, eso cuenta como entrar y se encola.
5. **Cuerpo exacto:** el del inventario, sin `custom_data` ni datos personales.
6. **Valores de los límites** (decisión del Arquitecto):
   - `META_EVENTS_BATCH_SIZE = 20` eventos por tic;
   - `META_EVENTS_MAX_ATTEMPTS = 5`;
   - `META_EVENTS_BACKOFF_BASE_MS = 1 min`: las esperas son 1, 2, 4 y 8 min, y después `FAILED`. Todo queda dentro de los 7 días.
7. **Cuerpo exacto** (`POST https://graph.facebook.com/{GRAPH_VERSION}/{META_DATASET_ID}/events`, con `Authorization: Bearer {META_CAPI_TOKEN}` y `Content-Type: application/json`):
```
{ "data": [ {
  "event_name": "LeadSubmitted",
  "event_time": <segundos Unix de eventTime, redondeado hacia abajo>,
  "event_id": "<leadId>:LeadSubmitted",
  "action_source": "business_messaging",
  "messaging_channel": "whatsapp",
  "user_data": { "whatsapp_business_account_id": "<META_WABA_ID>", "ctwa_clid": "<lastCtwaClid>" }
} ] }
```
   Nada más: sin teléfono, nombre ni `custom_data`.
- **IMPL LISTO C1, desvío aprobado por el Arquitecto:** `placeInFunnel` exige `upsertedId` además de `upsertedCount === 1`, para tener el `leadId`. Con Mongo real siempre viene, así que el comportamiento no cambia en producción.
- **Bordes fijados por Tests (aprobados por el Arquitecto):**
  1. **Códigos guardados:** `NETWORK` (red o timeout) e `INVALID_RESPONSE` (un 2xx con otra forma). Un 2xx con `events_received: 0` es `FAILED` con `INVALID_RESPONSE`: Meta no recibió nada, y reintentar daría lo mismo.
  2. **Vencimiento estricto:** con exactamente 7 días todavía se manda; con 7 días + 1 ms, `EXPIRED`. Si Meta lo rechaza por el borde, queda `FAILED`, sin daño.
  3. **Orden de arranque:** el worker arranca después del barrido de atención y antes de crear la app.

## ✅ C1 PASA FINAL del Revisor (2026-12-08)
- **Resultados:** 3253/3253 ×3; typecheck, tsc, deps, types y build en 0. Sin dependencias ni rutas nuevas; `.env*` sin tocar.
- **Falta (WD):**
  - poner las 3 variables en `.env` y Render;
  - desplegar;
  - verificar en el Administrador de eventos.
- **Siguiente:** C2 (Aprobado para medir, Purchase semanal con producto y monto, renovación, diario), en su propio spec.

## C1b: saber exactamente qué evento falló y de quién (aprobado por WD, 2026-12-08)
**Lo que dijo WD:** "necesito poder identificar si fue exactamente de los evntos o NO, de que me sirve saber que algo que meta mando salio mal si ni si quiera s e que fue lo que no se mando bien". Sobre la propuesta del Arquitecto (logs en rojo con evento, lead, código explicado y fbtrace, más un renglón en la ficha): "si, asi, mandalo".

### 1. Logs (Render)
- **`FAILED` → `log.error`**: "Evento a Meta rechazado". Campos:
  - `eventName`;
  - `leadId`;
  - `attempt` y `maxAttempts`;
  - `errorCode`;
  - `errorMeaning`: la explicación en español;
  - `fbtraceId`.
- **Reintento programado → `log.warn`**: "Evento a Meta falló; se reintenta", con los mismos campos y `nextAttemptAt`.
- **`EXPIRED` → `log.warn`**: "Evento a Meta vencido (más de 7 días)", con `eventName` y `leadId`.
- **`SENT` → `log.info`**: "Evento a Meta enviado", con `eventName`, `leadId` y `fbtraceId`.
- **Nunca** van en un log: el `waId`, el nombre, el `ctwa_clid`, el token, la URL, el cuerpo ni el mensaje crudo de Meta (puede repetir datos enviados). Solo el código y nuestra explicación.

### 2. Qué se guarda (modelo `MetaConversionEvent`)
- Se suman `leadId` (explícito, ya no solo dentro de `dedupeKey`), `lastFbtraceId` y `sentAt`.
- `fbtrace_id` se lee de la respuesta (éxito o error) con el schema Zod que ya existe, ampliado. Es un id de Meta, no PII.

### 3. Explicación de códigos (una sola tabla, `shared/metaEvents.constants.ts`)
| Código | Explicación |
|---|---|
| 190 | El token no es válido o expiró |
| 100 | Meta rechazó un dato del evento (parámetro inválido) |
| 10 y 200–299 | Al token le falta un permiso |
| 4, 17, 32, 613 | Demasiadas peticiones a Meta; se reintenta solo |
| `NETWORK` | Meta no respondió (red o tiempo de espera) |
| `INVALID_RESPONSE` | Meta respondió algo inesperado o no recibió el evento |
| otro | Error de Meta sin explicación conocida (código N) |

La traducción de código a explicación es una función pura con TSDoc, y el panel la reutiliza a través del DTO, sin repetir la tabla en el cliente (§6).

### 4. Panel: renglón en la ficha
- La ficha (`GET /api/funnel/conversation/:conversationId`, ya detrás de `requireAuth`) suma `metaEvents: { eventName, status, at, attempts, errorCode, errorMeaning }[]` del lead.
  - Es **una** lectura por `leadId`.
  - `at` es `sentAt` si se envió, si no `updatedAt`.
  - Nada de `ctwaClid` ni `fbtraceId` en el DTO.
- Se muestra en la ficha, debajo de "Datos del prospecto". Si no hay eventos (no llegó por anuncio), no se muestra nada.
- **Textos** (las dos primeras formas las aprobó WD; las demás siguen ese patrón):
  - `SENT`: "Meta · Solicitud enviada: ✅ Enviado el 8 dic, 10:42"
  - `FAILED`: "Meta · Solicitud enviada: ❌ Rechazado: {explicación} (código N)"
  - `PENDING` sin intentos: "Meta · Solicitud enviada: ⏳ Pendiente de enviar"
  - `PENDING` con intentos: "Meta · Solicitud enviada: ⏳ Reintentando (intento N de 5)"
  - `EXPIRED`: "Meta · Solicitud enviada: ⌛ No se envió: pasaron más de 7 días"
- El nombre de cada evento en español va en una constante del panel: `LeadSubmitted` → "Solicitud enviada". C2 suma los suyos.
- §24: todo se pinta como texto de React.

### Orden
1. Tests fija lo actual del worker, los logs y la ficha.
2. El Revisor manda "foto lista".
3. El Implementador manda su inventario.
4. El Arquitecto da el OK.
5. IMPL LISTO → TESTS LISTOS → veredicto. Verificación en el navegador de los 5 estados.

### C1b: precisiones (Arquitecto, a pregunta de Tests)
- **`HTTP_<n>` sin `error.code`:**
  - 5xx → "Meta tuvo una falla de su lado; se reintenta solo (HTTP n)";
  - 4xx → "Meta rechazó la petición (HTTP n)".
  - Solo un **código numérico de Meta desconocido** usa "Error de Meta sin explicación conocida (código N)", con N el número.
  - En el renglón de la ficha, "(código N)" muestra el código guardado tal cual (`190`, `HTTP_503`, `NETWORK`).
- **Las dos fichas** (`/conversation/:conversationId` y `/:id`, que comparten el DTO) suman `metaEvents`.
- Sin lead, o sin eventos, `metaEvents` es `[]`: siempre viene, así el guard del panel valida un solo tipo.

### C1b: decisiones del Arquitecto sobre el inventario (2026-12-08)
Se aprueba el inventario como se propuso. Además:
1. **`maxAttempts` va en el DTO** (opción b): una sola fuente, sin copiar el límite en el panel.
2. **Orden de los renglones:** `createdAt` ascendente.
3. **C1 puede estar ya desplegado.** WD puso las variables y pidió desplegar, así que pueden existir documentos sin `leadId`.
   - Los logs llevan también `dedupeKey`, que contiene el `leadId`.
   - Un documento sin `leadId` no rompe ni el worker ni los logs.
   - En la ficha simplemente no aparece: la lectura es por `leadId`.
   - No hace falta migración, porque el volumen es mínimo.
4. **Log de arranque positivo** (porque WD desplegó C1 y no vio nada): si la configuración está completa, el worker loguea una vez `log.info("Eventos a Meta activados")`, sin valores. Así el arranque siempre dice "activados" o "desactivados", nunca nada.
5. **Al pasar a `SENT`, `lastErrorCode` se limpia** (`null`). Así un evento enviado no carga el error de un intento anterior en el DTO (`errorCode` y `errorMeaning` quedan null). `lastFbtraceId` guarda el del envío exitoso.

### C1b: textos corregidos (Arquitecto, a hallazgo del Revisor)
- **Las explicaciones no llevan número.** El número lo pone una sola vez el renglón, como en el ejemplo que aprobó WD ("… (código 190)"). Por eso cambian:
  - HTTP 5xx → "Meta tuvo una falla de su lado; se reintenta solo";
  - HTTP 4xx → "Meta rechazó la petición";
  - código desconocido → "Error de Meta sin explicación conocida".
  - El renglón queda "❌ Rechazado: {explicación} (código {lastErrorCode})", y el log lleva `errorCode` y `errorMeaning` por separado.
  - El texto que aprobó WD no cambia.
- **"Reintentando (intento N de 5)":** N es el intento que **sigue** (`attempts + 1`, con tope en `maxAttempts`). Con 1 fallido dice "intento 2 de 5".

## ✅ C1b PASA FINAL del Revisor (2026-12-08)
- **Resultados:** 3294/3294 ×3; typecheck, deps y build en 0. Sin rutas nuevas; `.env*` sin tocar.
- **Falta:** que WD lo despliegue y lo pruebe.
- **Nota del Arquitecto para WD:** un evento `FAILED` no se reintenta, y por `dedupeKey` ese lead ya no vuelve a mandar `LeadSubmitted`. Por eso no se prueba el rechazo con un token inválido sobre un lead real.
- **Deuda:** un reenvío manual de eventos fallidos (en C2 o después).
