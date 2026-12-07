# Spec 07 — El webhook procesa todos los mensajes de cada envío de Meta

**Origen:** rareza encontrada al caracterizar el webhook (spec-06 E1b). **Estado:** ✅ aprobado WD (2026-12-03: "vamos con los mensajes de meta ?"). **✅ CERRADO (2026-12-03): PASA del Revisor en ronda 2** (ronda 1: id de mensaje y número del negocio como texto suelto → `WhatsAppMessageId` y `BusinessPhoneNumberId` en `shared/whatsapp.types.ts`). tsc/typecheck/lint/deps 0; vitest 1595/1595 (también en orden aleatorio); ninguna librería nueva; `context.service.ts` sin tocar. Prueba manual de WD antes del deploy: mandar 3 mensajes muy rápido (texto, texto, foto) y ver que el bot responde a los 3 en orden. Se hace después del PASA de spec-06 (cerrado 2026-12-03).

## Problema (verificado en el código)
`controllers/webhookController.ts` lee solo `entry[0].changes[0].value.messages[0]`. Meta puede juntar varios mensajes en un solo envío (varios `entry`, varios `changes` o varios `messages`), sobre todo cuando el cliente escribe rápido o manda varias fotos. **Hoy solo se encola el primero; los demás se pierden** y el bot nunca los ve. (Los avisos de entrega/lectura sí se leen de todas las entradas.)

## Comportamiento propuesto
1. Se recorren **todos** los `entry` → `changes` → `messages`. Cada mensaje toma su `phone_number_id` del `metadata` de su propio `change`.
2. Se ordenan por la hora de Meta (`timestamp`) y, a igual hora, por su posición en el envío; se encolan en ese orden. El worker ya procesa cada teléfono en orden de llegada (`claimNextEvent` ordena por `_id`), así que el cliente recibe las respuestas en el orden en que escribió.
3. **Cada mensaje es idempotente por su `messageId`** (como hoy): si Meta reenvía el mismo envío, los que ya estaban se ignoran uno por uno y solo entran los que faltan.
4. **Nada se pierde ante una falla:** si un mensaje no se puede encolar por un error que no es "ya existía", el webhook responde 500 → Meta reintenta el envío completo → los ya encolados se ignoran por idempotencia y entra el que faltaba.
5. Se programa el procesamiento **una vez por teléfono** distinto del envío, después de encolar todos sus mensajes.
6. Mensajes sin remitente (`from`): se ignoran, como hoy (decisión WD, spec-06 rareza 2). Mensajes sin `id`: **corrección del Arquitecto (2026-12-03, señalada por Revisor e Implementador):** hoy **sí se encolan**, con `messageId` vacío y sin llave de idempotencia (fijado en `webhookController.test.ts` y `webhookPayload.mapper.test.ts`). **Decisión WD (2026-12-03): se ignoran** (no se encolan ni se responden): Meta siempre manda `id`, así que uno sin `id` puede ser un ataque. Cambia el esperado de esos dos tests (cambio aprobado, declarado).
7. Respuesta rápida intacta (§7): solo inserta y programa; el trabajo pesado sigue en el worker.

## Qué ve el cliente
Si manda "hola", "quiero un crédito" y una foto casi al mismo tiempo, el bot ahora atiende los tres, en ese orden, como si hubieran llegado separados.

## Diseño
- `mappers/` (el mapper del payload creado en spec-06 E1b): función pura que devuelve **la lista** de mensajes `{ waId, messageId, phoneNumberId, timestamp, raw }` ordenada.
- `controllers/webhookController.ts`: encola la lista (un `WebhookEvent` por mensaje, en orden) y programa una vez por `waId`.
- Verificar antes de implementar que el worker no procese dos mensajes del mismo teléfono a la vez (`drainWaId`); si pudiera, se reporta antes de seguir.

## Tests
- El test de la rareza "solo se encola el primero" cambia su esperado (cambio aprobado, declarado).
- Nuevos: 3 mensajes del mismo teléfono en un envío → 3 eventos en orden; mensajes de 2 teléfonos → los dos programados una vez cada uno; varios `entry`/`changes` → todos; un duplicado entre 3 → entran los otros 2; falla a la mitad → 500 y, al reintentar, solo entra el que faltaba; orden por `timestamp`.

## Criterios de PASA
Reglas duras de siempre · firma HMAC, `VERIFY_TOKEN` y respuesta rápida intactos (§7, §23, §24) · idempotencia por mensaje · cero esperados cambiados fuera del de la rareza · tsc/typecheck/lint/deps 0 · vitest verde.

## Hallazgos del paso 0 y decisiones pendientes (2026-12-03)
**Paso 0 del Implementador (sin tocar código):** con **una sola instancia** del servidor, el worker nunca procesa dos mensajes del mismo teléfono a la vez (`scheduleProcessing` + `activeWaIds` + `drainWaId` secuencial por `_id`). No hace falta tocar el worker. **Condición de despliegue:** una sola instancia; con 2+ instancias podrían correr en paralelo y fuera de orden (ya pasa hoy; spec-07 no lo empeora) → deuda registrada.

**Decisiones WD (2026-12-03):** "Mensajes que llegan sin identificador se bloquea o no se responde, puede ser un ataque o algo por que eso no pasaria con meta, 2.- lo arreglamos ahora. 3.- si, 4.- me parece bien."
1. **Mensajes sin `id` → se ignoran** (no se encolan, no se responden). Esperados que cambian (declarados): `webhookController.test.ts` "mensaje sin id → se encola con messageId undefined" y su equivalente en `webhookPayload.mapper.test.ts`.
2. ~~Avisos de entrega/lectura solo avanzan, se arregla en esta tarea~~ → **REABIERTA Y CAMBIADA (WD, 2026-12-03: "vamos a dejarlo de momento, como deuda"):** Tests y Revisor verificaron que `updateMessageStatusByWamid` (`services/context.service.ts:117`) **ya** solo deja avanzar el estado (un aviso viejo no regresa "leído" → "entregado"); la premisa del Arquitecto era falsa. Lo único que falta es atomicidad (`findOne` + `save()`: dos avisos simultáneos podrían pisarse), y arreglarlo mete `context.service.ts` completo al alcance. **Sale de spec-07: no se toca esa función ni `context.service.ts`; sin tests nuevos de esa función.** Queda como deuda.
3. **Se encolan uno por uno, en orden** (el orden de atención sale del `_id`).
4. **Falla a la mitad → detenerse:** no se encolan los siguientes, se programan los teléfonos ya encolados y se responde 500 para que Meta reintente.

**Esperados que cambian en total (declarados):** la rareza "solo se encola el primero" (y su caso "mensaje que no es el primero"), y "mensaje sin id se encola", en `webhookController.test.ts` y sus equivalentes en `webhookPayload.mapper.test.ts`. Ningún otro.
**Precisiones del Arquitecto (2026-12-03, a partir del check de Tests):** (a) el mapper pasa a devolver una **lista** (vacía si no hay mensajes) en lugar de un sobre o `null`: es parte del cambio aprobado; se declara en la entrega y los valores de cada caso no cambian. (b) El test "sin id ni metadata" se separa: "sin metadata → `phoneNumberId` undefined" queda como caso propio con `id`, sin cambiar su esperado; "sin id → se descarta" es el esperado que cambia.

**Bordes del mensaje (WD, 2026-12-03: "me parece bien"; preguntas del Implementador y de Tests):** regla única — *si a un mensaje le falta algo que Meta siempre manda, se ignora; si llega como número en vez de texto, se convierte.*
1. **Hora (`timestamp`) como número entero → se acepta** y se usa para ordenar (mismo criterio que el borde (b) de spec-06 para `from`, `id` y `phone_number_id`).
2. **Hora ausente o ilegible** (p. ej. `"abc"`, `-5`) → **el mensaje se ignora** (no se encola). Reemplaza la opción (a) que dejó el Implementador como pendiente.
3. **`id` vacío (`""`) → se ignora**, igual que sin `id` (no sirve como llave contra duplicados). Esperado que cambia (declarado): antes se encolaba con `messageId ""`.
