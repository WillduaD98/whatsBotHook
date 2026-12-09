# spec-29 — Eventos a Meta: volver a mandar el rechazado y guardar el motivo

**Estado:** aprobado por WD y despachado (2026-12-09).

## Por qué

La ficha del embudo mostraba: "Meta · Solicitud enviada: ❌ Rechazado: Meta rechazó un dato del evento (parámetro inválido) (código 100)".

- **Causa encontrada con WD (2026-12-09):** `META_DATASET_ID` en Render no era el conjunto de datos conectado a la cuenta de WhatsApp. WD consultó `GET {WABA_ID}/dataset` en el Graph API Explorer, vio que era distinto y ya lo cambió en Render. No hubo cambio de código: el cuerpo del evento coincide con el ejemplo oficial de Meta para Click-to-WhatsApp.
- **Problema 1:** un evento rechazado bloquea a esa persona para siempre. `dedupeKey` es único "de por vida" (`models/MetaConversionEvent.ts:17`), así que volver a pasarla a "Solicitud completa" no manda nada. Pero un evento rechazado nunca contó en Meta.
- **Problema 2:** de un rechazo solo se guarda el código general (100), no qué dato rechazó Meta. Sin eso no se puede diagnosticar.

## Aprobado por WD

WD (2026-12-09): "pues no es mejor que si trae un error, no lo cuente? por que nunca lo enviamos realmente? no es lo mas inteligente?". Ante la propuesta de las dos partes, WD respondió: **"si, apruebo las dos"**.

## Parte 1 — Volver a mandar un evento que nunca llegó a Meta

- Cuando la persona vuelve a entrar a "Solicitud completa", mismo disparador de hoy: `isLeadSubmittedEntry` en `services/funnel.service.ts:47`.
- **Si su evento anterior quedó `FAILED` o `EXPIRED`** (nunca contó en Meta), se **reactiva** el mismo registro, en una sola operación atómica (§12) sobre `{ dedupeKey, status ∈ {FAILED, EXPIRED} }`. Se deja así:
  - `status: PENDING`;
  - `eventTime` = el momento de la nueva entrada;
  - `attempts: 0`;
  - `nextAttemptAt` = ahora;
  - `ctwaClid` = el `lastCtwaClid` actual de su `AdReferral`;
  - `lastErrorCode`, `lastFbtraceId`, `sentAt` y los campos nuevos de la parte 2 en `null`.
- **Si quedó `SENT` (Meta sí lo contó), `PENDING` o se está mandando, no se toca.** Sigue la regla de "una vez por persona" para lo que Meta sí recibió (Meta no quita duplicados en este canal).
- Si la persona no tiene `AdReferral`, no hay evento, igual que hoy.
- Se sigue usando el mismo `dedupeKey`. Es seguro: Meta nunca recibió el anterior.
- La lista "estados que nunca llegaron a Meta" (`FAILED`, `EXPIRED`) es una constante con nombre en `shared/metaEvents.constants.ts`, derivada de `META_EVENT_STATUSES` (patrón de `META_EVENT_PENDING_STATUS`).
- **Log:** "Evento a Meta reactivado", con `eventName`, `leadId` y `dedupeKey`. Sin `waId`, sin `ctwa_clid` y sin cuerpo (§22).
- Si la reactivación falla, se loguea sin PII y no rompe el movimiento del embudo, igual que `enqueueLeadSubmittedSafely` hoy.
- El TSDoc y el comentario de arriba de `models/MetaConversionEvent.ts` y de `services/metaEventsOutbox.service.ts` se corrigen. Ya no dicen "una sola vez en la vida", sino "una sola vez **contado por Meta**".

## Parte 2 — Guardar qué rechazó Meta

- `schemas/metaErrorResponse.schema.ts` lee además `error_subcode` (número), `error_user_title` y `error_user_msg` (texto), todos opcionales.
- En el evento se guardan dos campos nuevos:
  - `lastErrorSubcode`: número o `null`;
  - `lastErrorDetail`: texto o `null`. Es el texto de Meta para el usuario: `error_user_title` + `error_user_msg`; si no vienen, el `message` del error. Se recorta a un límite nuevo en `shared/limits.constants.ts` (nombre y valor los propone el inventario; sugerencia: 300 caracteres).
- Se limpian (`null`) cuando el evento se manda bien y cuando se reactiva (parte 1).
- **Ficha del embudo** (`FunnelMetaEvents.tsx`, DTO del evento, schema y types del panel): debajo del rechazo sale "Detalle de Meta: <texto>" y, si hay, "(subcódigo N)". Las rutas siguen con `requireAuth`.
- **Logs:** solo `errorSubcode`, el número. El texto de Meta **no** va a los logs (§22), porque podría repetir valores que mandamos. Esto cambia la decisión de spec-17 ("nunca el mensaje crudo") **solo para la ficha**, que está detrás de login, por la aprobación de WD.
- Para la explicación en español por subcódigo, por ahora basta el texto de Meta. Una tabla nuestra de subcódigos queda fuera de este spec.

## Librerías evaluadas (Arquitecto, 2026-12-09)

- **Leer la respuesta de error de Meta:** con **Zod**, ya instalado (4.6.7), extendiendo `metaErrorResponse.schema.ts`. Nada nuevo.
- **Recortar el texto al límite:** se reusa **`truncateText`** de `utils/normalize.ts:72`. No se escribe otro recorte; duplicarlo es bloqueante (§6).
- **Reactivación atómica:** `findOneAndUpdate` de Mongoose, ya instalado. Nada nuevo.
- Conclusión: **ninguna librería nueva**. No hace falta consultar al especialista.

## Aclaración: "PENDING o se está mandando" (Arquitecto, 2026-12-09, a pregunta del Revisor)

No existe un estado "mandando". La frase quiere decir `PENDING`, incluido el que el worker tiene reclamado en ese momento. El filtro atómico `{ dedupeKey, status ∈ {FAILED, EXPIRED} }` lo cubre: solo reactiva lo que ya quedó `FAILED` o `EXPIRED`.

## Fuera de alcance

- El botón "Reenviar" en la ficha. La parte 1 lo cubre al volver a pasar a la persona por "Solicitud completa".
- Otros eventos además de `LeadSubmitted`.

## Reglas (recordatorio)

- Types solo en `types/metaEvents.types.ts` (servidor) y `client/src/types/<dominio>.types.ts` (panel).
- `*Input` en toda función nueva o tocada; sin `any`, `as` ni `interface`; TSDoc; límites en los archivos de límites; Zod en la frontera.
- Archivo tocado = corregido completo.
- Nada de PII en logs.
- Tests con esperados literales:
  - reactiva `FAILED` y `EXPIRED`;
  - **no** toca `SENT` ni `PENDING`;
  - guarda subcódigo y detalle recortado al límite;
  - limpia ambos al mandar bien;
  - el log no lleva el texto.

## Prueba manual de WD (después del deploy)

1. En el embudo, mover a la persona del evento rechazado a otra etapa y regresarla a "Solicitud completa".
2. En 1 o 2 minutos, su tarjeta debe decir "Enviado". Si dice "Rechazado", ahora también debe mostrar "Detalle de Meta: …" con el motivo.

## Aclaraciones para Tests (Arquitecto, 2026-12-09)

- **(a) Cómo se arma el detalle:**
  - si vienen `error_user_title` y `error_user_msg`: `"<title>: <msg>"`;
  - si viene solo uno de los dos: ese solo;
  - si no viene ninguno: el `message` del error;
  - si tampoco viene `message`: `null`.
- **(b) Límite:** `300` caracteres (nombre a proponer en el inventario, en `limits.constants.ts`). El recorte es el de `truncateText`: los primeros 300 más "…", contados por code points.
- **(c) `error_subcode` que no es número:** se comporta igual que `code` hoy. El schema no pasa, el error se guarda como `HTTP_<estado>` y no hay subcódigo ni detalle. Es falla ruidosa, como pide §17 regla 11; no se ignora en silencio.

## Decisiones del inventario (Arquitecto, 2026-12-09)

- **Se aprueba el diseño del inventario:**
  - se intenta `create`; si da duplicado (11000), `updateOne` atómico sobre `{dedupeKey, status ∈ META_EVENT_NEVER_COUNTED_STATUSES}`; el log sale solo si `modifiedCount === 1`;
  - constantes privadas `CLEARED_META_ERROR` y `NO_META_ERROR_DETAIL` para no repetir campos;
  - `META_ERROR_DETAIL_MAX_LENGTH = 300`;
  - el recorte se hace en `readMetaError`;
  - el log de falla solo suma `errorSubcode`.
- **Types de la reactivación:** se **derivan** del lean, no se reescriben campos sueltos. Se usa `Pick<MetaConversionEventLean, "dedupeKey">` y `Pick<MetaConversionEventLean, "eventTime" | "ctwaClid" | "nextAttemptAt">`, sin `string`/`Date` sueltos (§2).
- **Línea de detalle en la ficha:** solo en `FAILED`.
  - Con texto: "Detalle de Meta: <texto>", más " (subcódigo N)" si lo hay.
  - Con subcódigo sin texto: "Detalle de Meta: subcódigo N".
  - Sin ninguno de los dos: no sale.
- **(d) Textos vacíos o en blanco** (Arquitecto, 2026-12-09, a pregunta de Tests): un `title`, `msg` o `message` vacío o solo con espacios cuenta como que no vino. Se usa recortado (trim). Ejemplo: title "  " y msg "X" da "X".

## ✅ PASA FINAL (Revisor, 2026-12-09)

- Pasó en una sola ronda, sin hallazgos.
- Pruebas: 3828 tests (antes 3812). En el servidor, tsc, typecheck, deps y lint en 0. En el panel, tsc, lint y build en 0.
- **Deploy:** servidor y panel **juntos**: el panel exige `errorSubcode` y `errorDetail` en cada evento. No hay migración.
- **Prueba de WD:** con el `META_DATASET_ID` correcto ya en Render, sacar a la persona de "Solicitud completa" y regresarla.
