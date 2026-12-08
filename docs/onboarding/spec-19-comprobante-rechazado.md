# spec-19: comprobante rechazado con botón de Atención personalizada — APROBADO, se despacha al terminar spec-18 B1

**Pedido de WD (2026-12-08, por su otra sesión):** cuando se rechace un comprobante, al cliente se le da la opción de "por favor llámanos hoy" o de pedir atención personalizada, y esa opción lo manda a la cola de Atención personalizada.

**Aprobación de WD:**
- "aprueba el mensaje al cliente con el botón 'Atención personalizada', con sus dos variantes";
- "sí, va como tarea chica aparte justo después de la Cartera".

## Hoy
- `notifyReviewResult` (services/paymentProof.service.ts) manda un texto con `buildRejectedMessage`: "❌ Tu comprobante de pago fue rechazado. Por favor comunícate al {tel} para más información."
- Luego regresa la conversación al inicio con `releasePendingReceipt`.

## Mensaje aprobado (texto exacto)
> ❌ Tu comprobante del pago del {lun 7 dic} no pudo validarse.
> Por favor llámanos hoy al {tel}, o toca el botón para recibir atención personalizada por aquí.
>
> [ Atención personalizada ]

**Variantes aprobadas:**
- **Sin crédito o pago ligado:** "❌ Tu comprobante de pago no pudo validarse." y el resto igual.
- **Sin `CONTACTO_TEL`:** "Por favor llámanos hoy, o toca el botón para recibir atención personalizada por aquí."

## Funcionamiento
- Es un mensaje interactivo con **un** botón de respuesta. WhatsApp no deja que un botón de respuesta haga una llamada, por eso el teléfono va en el texto.
- **Al tocar el botón:** la conversación entra **directo** a Atención personalizada, sin preguntar nombre ni motivo.
  - El motivo queda escrito: "Comprobante rechazado del pago del {fecha}", o "Comprobante rechazado" sin pago ligado.
  - Mientras esté en la cola, el bot se queda callado, como en toda atención, hasta "Atendido" o el barrido.
- **Botones:** se usa el mecanismo que ya existe (`ButtonId` y `MenuButton` en `types/whatsapp.types.ts`, la escalera de pasos). No se toca `router.service.ts` (legado).
- **La fecha del pago** sale del pago al que se aplicó o del que tocaba (spec-18).
- **Ventana de 24 h:** fuera de la ventana, el mensaje no sale, igual que hoy con el texto; se loguea sin PII. Una plantilla de Meta para ese caso queda como deuda.
- **Sin nombre:** la tarjeta muestra el nombre del CSV o el número (spec-16).

## Orden
Igual que siempre: Tests fija lo actual, el Revisor manda "foto lista", el Implementador manda su inventario, el Arquitecto da el OK, y luego IMPL LISTO → TESTS LISTOS → veredicto.

## Precisiones (Arquitecto, a pregunta de Tests)
- **Reconocimiento:** el botón se reconoce por **su id**, antes de la entrada por texto a la atención. El id lleva el id del comprobante (`PROOF_REJECTED:<proofId>`): es un id interno, no PII. Así la fecha del pago se puede leer siempre, aunque se toque días después.
- **(a) Si ya está en la cola** (ASESOR por cualquier solicitud): no cambia la atención ni el motivo. El toque queda como un mensaje entrante más: cuenta como "sin responder" y el bot sigue callado, como con todo lo que llega en ASESOR.
- **(b) Si toca el botón después de que venció la cola o de "Atendido":** vuelve a entrar directo, con el motivo armado desde el comprobante del id ("Comprobante rechazado del pago del {fecha}", o "Comprobante rechazado" si no hay pago ligado). Un id que no corresponde a un comprobante rechazado → "Comprobante rechazado", sin fecha.
- **(c) `attention.name` = null.** WD no quiere usar como nombre lo que no está verificado (spec-16). La tarjeta muestra el nombre del CSV o el número.

## Inventario: decisiones del Arquitecto (2026-12-08)
Se aprueba el inventario como se propuso: `sendButtonsAndLog`, `buildRejectedMessage` reescrita, la regla del botón en `attention.step.ts` antes de `isAttentionEntry`, `startQueuedAttention` y `enterAttentionForRejectedProof`. Sin tocar router, whatsapp.service, webhookWorker, rateLimit ni context.service. Además:
1. **`PaymentProof.rejectedPaymentDay`** (`CalendarDay | null`): **aprobado**. Se calcula antes del `findByIdAndUpdate` y va en el mismo `$set` del rechazo. Si falla, es `null`, con un `log.warn` sin PII.
2. **`formatShortWeekDay`** en `utils/fecha.ts`: **aprobado**. Servidor y panel se construyen por separado, así que cada lado tiene el suyo (como los límites). Da el mismo formato que el `shortWeekDay` del panel ("lun 7 dic").
3. **`ATTENTION_QUEUED_TEXT`** se manda al tocar el botón. Es un texto que ya existe y está aprobado.
4. **El título del botón:** Meta permite 20 caracteres y "Atención personalizada" tiene 22. **Pendiente de WD:** la propuesta es "Atención personal" (17), el mismo título que el botón que ya existe. Se construye con esa constante, y no hay PASA FINAL sin su respuesta.
- **Título del botón aprobado por WD (2026-12-08):** "el boton si es atencion personal". Queda **"Atención personal"**.
- **NO PASA spec-19 (Revisor): decisiones del Arquitecto.**
  - **Bloqueante (§23, BOLA), aprobado como lo pidió el Revisor:** el `proofId` del botón llega del cliente. La lectura filtra por `{ _id, waId del remitente, status: RECHAZADO }`. Si el comprobante no es de ese waId, el motivo sale sin fecha ("Comprobante rechazado") y no se lee nada más. Lleva un test con el id de un comprobante de otro waId.
  - **Formato de fecha:** el Implementador comprobó que el panel (Intl es-MX en Chrome y en Node) y el servidor (date-fns es) dan "sep". No hay diferencia. Algún navegador con otros datos podría dar "sept" en el panel; **se acepta** esa variación, y no se toca.
- **Doble punto en `ATTENTION_QUEUED_TEXT` (hallazgo de Tests): se corrige en spec-19,** porque este flujo lo manda.
  - `CLIENTE_CONTACT_HOURS` ya termina en "p.m.", así que la plantilla de `shared/attentionMessages.constants.ts:23` quita el "." final. El texto queda: "Listo ✅ Alguien del equipo te escribe por aquí de lunes a viernes de 8:30 a.m. a 5:30 p.m.". Es el único uso con ese doble punto (grep).
  - Es la corrección de un error de dedo, sin cambio de redacción. Se le avisa a WD.
  - El esperado de `attention.flow.test` (spec-14) cambia citando esta línea.
- **Nota:** el título "Atención personal" ya lo aprobó WD (ver arriba). Tests lo tenía como pendiente.

## ✅ PASA FINAL del Revisor (2026-12-08)
- **Resultados:** 3522/3522 ×3 en orden aleatorio; typecheck, deps y build en 0. router.service, el panel y los .env* sin tocar.
- **Pruebas manuales para WD:**
  1. rechazar un comprobante: llega el texto con la fecha y el botón "Atención personal";
  2. tocar el botón: llega "Listo ✅…" con un solo punto, entra a Atención personalizada con el motivo y el bot se queda callado;
  3. si el cliente no escribió en más de 24 h, el aviso no sale.
- **Deuda:** una plantilla de Meta para el aviso fuera de las 24 h.
