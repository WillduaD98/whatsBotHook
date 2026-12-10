# spec-40 — Descartar comprobantes sin avisar y el estado de entrega de los recordatorios

**Estado:** aprobado por WD (2026-12-10). Va primero en la cola: es lo más urgente para limpiar la Cartera.

## Por qué

WD (2026-12-10):
- "como nunca se abre el chat no sabemos si llegó o no, tenía el número mal y no me daba cuenta hasta que lo revisé manual… hay que tenerlo y generar el código exacto del error, no uno genérico".
- "me salen un montón viejos atrasados que faltan validar… si le doy 'validar pago'… le manda el mensaje de confirmación… una opción de eliminar el comprobante de pago sin mandarle el mensaje de pago rechazado… con confirmación doble para evitar dedazo". Sobre la propuesta: "1.- descartar".

## Parte A: "Descartar" comprobante

1. **Estado nuevo `DESCARTADO`** en `PAYMENT_PROOF_STATUS`.
   - **No le manda nada al cliente.**
   - **No mueve la cartera ni la racha:** no pasa por `applyReviewToPortfolio`.
   - Deja de contar en "por revisar" y en "Sin crédito ligado".
   - Se guardan quién lo descartó (del token) y cuándo. El comprobante y su imagen **se conservan**, para auditoría.
2. **Solo se descarta un comprobante PENDIENTE.** Uno ya validado o rechazado se corrige como hoy. Si se intenta con otro estado → 409, con un code propio.
3. **Panel:**
   - botón "Descartar" en cada comprobante pendiente (ventana del cliente y "Sin crédito ligado");
   - **doble confirmación:** el botón abre una ventana "¿Descartar este comprobante? El cliente no recibirá ningún mensaje y no se aplicará ningún pago." con "Sí, descartar" y "Cancelar";
   - los descartados se ven al final de la lista del cliente, con "Descartado · {quién} · {fecha}".
4. **Ruta:** se reusa PATCH `/api/payment-proofs/:id`, o una ruta nueva si el inventario lo justifica. Lleva `requireAuth`, la lista blanca de Zod y el actor del token.

## Parte B: estado de entrega de los recordatorios en la Cartera

1. **Dos momentos de error** (Meta: [Status messages webhook](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/status), [Error codes](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes)):
   - **(a) Al enviar:** la Graph API responde con error. Hoy el panel muestra el texto genérico de `useDialogSubmit`. Desde ahora, la ventana muestra **el code de Meta y su título**. Es un error de proveedor, así que se traduce a un error que lleve el `code` de Meta, sin el token ni la PII.
   - **(b) Después:** el webhook `statuses` llega con `status: failed` y `errors[]`. Hoy `webhookPayload.mapper` lee solo `{wamid, status}` y **tira `errors`**. Desde ahora se lee y se guarda el primer error: `code`, `title` y `error_data.details` (texto de Meta, sin PII nuestra), **validado con Zod** (§17).
2. **Dónde se guarda:** en el `Message` saliente del recordatorio, buscado por su wamid, como ya se hace con el estatus. Lleva el último estatus (sent, delivered, read o failed) y, si falló, su error.
   - **Orden de llegada:** Meta puede mandar `delivered` y después `failed`. El estatus no retrocede: `read` > `delivered` > `sent`. `failed` siempre se guarda con su error.
3. **Tarjeta de la Cartera:** al lado del último recordatorio de ese crédito:
   - "Recordatorio · Enviado / Entregado / Leído · {fecha}";
   - o "⚠ No entregado · {code}: {título} · {fecha}".

   El dato sale en la **misma lectura de la página**, nunca con una consulta por fila.
4. **Solo para los recordatorios de la Cartera** (plantillas de cobranza). Mostrar el estatus en el chat es otra tarea.

## Reglas

- Types en `types/`, `*Input`, TSDoc, límites en los archivos de límites, regex en `utils/`.
- No hay PII en los logs: el wamid sí, el teléfono no.
- Un archivo tocado se corrige completo.
- **Tests:**
  - descartar: pendiente → DESCARTADO sin mensaje ni cartera; validado → 409; sin token → 401;
  - webhook `failed` con `errors` → se guarda el code;
  - `delivered` después de `read` no lo regresa;
  - `failed` después de `delivered` se guarda;
  - la página de la Cartera trae el estado con una sola lectura.

## Librerías evaluadas (Arquitecto, 2026-12-10)

Ninguna. Zod ya está y es lógica del negocio.

## Pendiente para el inventario

- Cómo se guarda hoy el Message de un recordatorio y su wamid.
- Dónde se actualiza el estatus que llega por `statuses`.
- Qué devuelve hoy el envío cuando Meta responde error.

## Decisiones con el inventario de Tests (Arquitecto, 2026-12-10)

1. **Orden de los estatus (corrige "failed siempre se guarda"):**
   - **Se queda la matriz de hoy.** `read` no se pisa con `failed`: si el cliente lo leyó, llegó. `delivered` + `failed` → `failed` con su error. Un `delivered` o `read` posterior sí pisa un `failed`, y **borra el error** guardado.
   - El error se guarda **solo cuando se guarda el `failed`**. La forma es `error: { code: number, title: string, details: string | null } | null`, y es `null` en todo estatus sin error. `readStatusUpdates` suma `error` a cada estatus (los esperados cambian a propósito).
2. **Error al enviar (B(a)):**
   - responde **502** con code `META_SEND_FAILED` y el cuerpo `{ message, code, metaCode, metaTitle }`;
   - aplica a **las dos rutas** (la Cartera y el chat), porque comparten el service;
   - el `message` sigue la tabla de textos de WD;
   - el token, el teléfono y el cuerpo de la petición nunca salen en el error ni en los logs.
3. **Descartar:**
   - el valor es `descartado`, en minúsculas como los demás de `PAYMENT_PROOF_STATUS`;
   - se reusa PATCH;
   - descartar algo que no está pendiente (validado, rechazado o regresado_por_cliente) → **409** con `COMPROBANTE_NO_PENDIENTE`;
   - **un descartado es final:** no vuelve a pendiente ni a validado con el PATCH (→ 409 con el mismo code). Por eso lleva doble confirmación;
   - el DTO suma `discardedBy` y `discardedAt` (null si no está descartado).

## Textos para WD

| Dónde | Texto |
|---|---|
| Botón | "Descartar" |
| Confirmación | "¿Descartar este comprobante? El cliente no recibirá ningún mensaje y no se aplicará ningún pago." · "Sí, descartar" · "Cancelar" |
| En la lista | "Descartado · {quién} · {fecha}" |
| 409 | "Este comprobante ya no está pendiente. Recarga la lista." |
| Recordatorio | "Recordatorio · Enviado / Entregado / Leído · {fecha}" · "⚠ No entregado · {code}: {título} · {fecha}" |
| Error al enviar | "WhatsApp no aceptó el mensaje · {code}: {título}" |
4. **Envío que falla sin respuesta de Meta** (timeout, red o DNS): es una falla nuestra o de la red (§9). **Sigue el 500 genérico de hoy**, sin envolverlo. Solo una respuesta de error de la Graph API con su `code` da 502 `META_SEND_FAILED`.

## Decisiones con el inventario del Implementador (Arquitecto, 2026-12-10). Corrigen lo anterior donde choca

1. **Descartar va por una ruta nueva, `POST /api/payment-proofs/:id/discard`** (corrige "se reusa PATCH"):
   - lleva `requireAuth`, el body vacío estricto y el actor del token;
   - es **una sola escritura atómica** condicionada a `status: pendiente`. Si no escribe: 404 si no existe, y si no, 409 `COMPROBANTE_NO_PENDIENTE`;
   - no aplica nada a la cartera, no avisa al cliente y no toca la racha.

   **El PATCH de revisión no acepta `descartado`:** usa su propia lista de estados de revisión, así que su 400 literal no cambia. **Un PATCH sobre un descartado → 409 `COMPROBANTE_NO_PENDIENTE`:** el descartado es final.
2. **Code del error de Meta: `META_SEND_FAILED`.** Es el que ya se le pasó a Tests; no va `META_ENVIO_FALLIDO`. El cuerpo es `{ message, code, metaCode, metaTitle }` y el mensaje sigue la tabla de textos de WD. El cuerpo de Graph se valida con Zod en el adapter, y **solo** se convierte ese `AxiosError` (§9). El log lleva el code y el subcode, nunca `details`.
3. **Un envío que Meta rechaza deja un `Message` `failed` con su error**, en las dos rutas, para que la tarjeta muestre "⚠ No entregado" y quede rastro en el chat. Se lleva igual el 502 a la ventana.
4. **Liga del recordatorio al crédito:** `Message.numeroCredito` (solo en los que se mandan desde la Cartera) y `deliveryError`. Índice parcial `{ numeroCredito: 1, createdAt: -1 }`. Un `$lookup` en el facet de items **después de skip/limit**. En el DTO, `lastReminder: { status, at, error: { code, title } | null } | null`. Los recordatorios viejos no muestran estado.
5. **`updateMessageStatusByWamid` pasa a un `updateOne` atómico condicionado (§12).** Los estatus siguen procesándose en la respuesta del webhook, como en spec-07, y no se mueven al worker en esta tarea.
6. **`Message.ts` se corrige completo al tocarlo:** el estilo y `metadata` tipado.
7. **Deuda que se anota y no entra aquí:** que el PATCH acepte `regresado_por_cliente`.
8. **Un timeout, falla de red o de DNS no deja un `Message`**, igual que hoy: no se sabe si Meta lo recibió, y guardar `failed` podría ser falso. Solo una respuesta de error de Graph deja el `Message` `failed`.

**✅ Textos aprobados por WD (2026-12-10):** "los textos te dije que sí". Aprueba la tabla "Textos para WD" tal cual. **OK DE EDICIÓN** el 2026-12-10, sobre el commit d50e49f (spec-39 subido por WD).
9. **El piloto y dónde se convierte el error (Arquitecto, 2026-12-10):**
   - **(A)** El `PilotoError` 409 se queda como está: ya muestra el código de Meta con sus textos. Cuando Meta lo rechaza y viene de la Cartera (con `numeroCredito`), solo se suma guardar el `Message` `failed` con su error. `META_SEND_FAILED` 502 es solo para `sendPaymentReminder` (la Cartera con atraso y el chat).
   - La conversión va **solo en `paymentReminder.service`**, no en `postWhatsAppMessage`, que comparten todos los envíos. Reusa `metaErrorResponseSchema`, que ya existe. `metaTitle = error_user_title ?? message`.
10. **Lo que dejó abierto el IMPL LISTO (Arquitecto, 2026-12-10):**
   - `MESSAGE_DELIVERY_ERROR_TEXT_MAX_LENGTH = 300` **aceptado**. Es un tope técnico para lo que Meta manda y se guarda, no una regla del negocio. El esperado va literal en el test.
   - **Bordes de texto:** son la tabla aprobada por WD sin la parte que no existe, no textos nuevos:
     - `failed` sin un error legible → "⚠ No entregado · {fecha}";
     - sin estatus → "Recordatorio · {fecha}".
   - **Con el 502, la Cartera también se recarga**, para que la tarjeta muestre "⚠ No entregado" en ese momento (`usePortfolioActions`). Si no, la tarjeta y la ventana dicen cosas distintas.
11. **El NO PASA de la ronda 1 (Arquitecto, 2026-12-10):**
   - **B1:** el índice parcial usa `{ numeroCredito: { $exists: true } }`, el caso documentado.
     - Además, el `$lookup` usa la sintaxis `localField`/`foreignField` + `pipeline` (5.0+), no `$expr $eq` dentro del pipeline. Con `$expr`, MongoDB no puede usar un índice parcial: el planificador no deduce que la consulta cae dentro del filtro.
     - El test del pipeline fija esa forma.
   - **Menores:** se corrigen los 3 (encabezados ≤120, la entrada de `discardedLine` y el error del DTO con `Pick`).
   - **Textos de estado del botón:** "Descartando…" y "No se pudo descartar el comprobante". Siguen el patrón que ya usan los botones del panel ("Guardando…" o "No se pudo…") y se aceptan como estados técnicos, no como textos nuevos del negocio. Los dos bordes del recordatorio ya están en el punto 10.
12. **Ronda 2 (Arquitecto, 2026-12-10):**
   - **B2:** `messages.controller.ts` se corrige **completo**, porque es un archivo tocado (regla de alcance). Los 4 handlers dejan el `try/catch` que atrapa todo (§9) y usan `asyncHandler`, y `errorHandler` responde:
     - un `DomainError` → su status (502 `META_SEND_FAILED` en el recordatorio del chat);
     - lo demás → 500 "Error interno del servidor".

     Por eso cambian a propósito los cuerpos de los 500 de esos 4 handlers ("Error fetching messages" y los demás). Los 400 de los mappers se quedan igual. El log de `errorHandler` debe seguir sin PII (el Revisor lo verifica).
   - **La Cartera se recarga con cualquier rechazo del recordatorio**, también con el `PilotoError` 409 del piloto, porque en los dos casos se guardó el `Message` `failed`. Solo un error de validación (400) no recarga, porque no guardó nada.

## ✅ PASA FINAL (Revisor, 2026-12-10)

- **Rondas:** R1 B1 (índice parcial con `$type`) y menores; R2 B2 (catch-all en `messages.controller`); R3 limpia.
- **Resultados:** 4277 tests. Toolchain del servidor y del panel en 0, y `npm audit` en 0. No hay dependencias nuevas.
- **Deploy:** el servidor y el panel van juntos. El índice nuevo de `Message` se crea al arrancar.
- **Anotado y no bloquea:** un segundo flake (incomingMessage.funnel "NUEVO, upsert por waId") que se suma al de app.webhook. La deuda de `regresado_por_cliente` en el PATCH.
