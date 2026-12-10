# spec-44 — Aviso al prospecto que pasa a Perdido por "No cumplió condiciones"

**Estado:** aprobado por WD (2026-12-10). Va después de spec-42 y spec-43.

## Por qué

WD (2026-12-10): "cuando mandamos a un prospecto a 'no cumplió requisitos', ¿se le envía un mensaje? Ya que él está esperando la confirmación de su cita… como de 'por el momento no podemos ofrecerte un crédito'". Ante la propuesta: "2.- Los de rechazados por buró, no. 3.- sí".

**Hoy:** mover a Perdido (`funnel.service`) no manda nada.

## Qué se agrega

1. **Solo con `NO_CUMPLE_CONDICIONES`:** al moverlo, el panel pregunta si quiere avisarle ("Avisarle por WhatsApp" o "Mover sin avisar"). Ningún otro motivo manda nada (`RECHAZADO_BURO` tampoco, por decisión de WD).
2. **Texto aprobado por WD:**
   > "Gracias por tu interés en Tanda Ya! 🙏 Revisamos tu solicitud y por el momento no podemos ofrecerte un crédito. Si más adelante cambia la situación de tu negocio, escríbenos y con gusto la revisamos de nuevo."
3. **La ventana de 24 h de WhatsApp:**
   - dentro de la ventana → texto libre;
   - fuera de la ventana → una plantilla de Meta con el mismo texto. WD la da de alta en Meta; el nombre y la categoría salen del inventario, con fuente oficial de Meta.
   - Si la plantilla todavía no existe en Meta, el panel lo dice y el prospecto se mueve igual.
4. **Se guarda como `Message` saliente** (se ve en el chat), con su estado de entrega (spec-40).
5. **El bot no lo reactiva:** se queda en Perdido. spec-43 le contesta su motivo si vuelve a escribir. Su texto para `NO_CUMPLE_CONDICIONES` es este mismo.

## Reglas

- Las de siempre. Sin PII en los logs.
- **Tests:**
  - solo `NO_CUMPLE_CONDICIONES` manda;
  - "Mover sin avisar" no manda;
  - dentro de la ventana → texto; fuera → plantilla;
  - Meta rechaza → el prospecto se mueve igual y se guarda `failed` (spec-40).

## Librerías evaluadas

Ninguna.

## Precisiones previas al inventario (Arquitecto, 2026-12-10, a partir de las notas del Revisor)

1. **Cómo llega spec-43 a `NO_CUMPLE_CONDICIONES`: (b).** E11b también lee el `FunnelLead`: stage PERDIDO + `lostReason` NO_CUMPLE_CONDICIONES cuenta como cerrado.
   - `Prospect.outcome` no cambia: si el lead sale de Perdido, deja de contar solo, sin deshacer nada.
   - **Sus medios tampoco se guardan** (la misma regla de spec-43), con la exclusión de cliente (`isKnownClient`) primero.
   - `RECHAZADO_BURO` **no** entra (WD: "los de rechazados por buró, no").
   - El texto en `CLOSED_REPLY_TEXTS` es el texto aprobado de este spec.
2. **Orden y respuesta:** primero el movimiento (la escritura condicional de siempre) y después el aviso. **El movimiento siempre responde 200** cuando se hizo. El cuerpo suma `notice: { status: "SENT" | "NOT_SENT" | "SKIPPED", metaCode: number | null, metaTitle: string | null }`, y el panel muestra:
   - enviado → "Movido a Perdido · aviso enviado";
   - rechazado por Meta → "Movido a Perdido · el aviso no se envió · {code}: {título}";
   - plantilla inexistente (132001, el `META_PLANTILLA_NO_EXISTE` de spec-29) → "Movido a Perdido · falta dar de alta la plantilla del aviso en Meta";
   - timeout o red → "Movido a Perdido · el aviso no se pudo enviar; escríbele desde el chat";
   - "Mover sin avisar" → `SKIPPED`, sin texto extra.
3. **La ventana de 24 h:** se reusa `isConfirmWindowOpen` / `PROSPECT_CONFIRM_WINDOW_MS` (spec-12) con `lastUserInteractionAt`, sin una copia nueva.
4. **El rechazo de Meta:** se reusa `metaTemplateError.mapper` (spec-29), y el `Message` `failed` usa `recordSendRejection` (spec-40), igual que siempre.
5. **Doble envío:** el aviso va **condicionado a que el movimiento ganó** la escritura condicional. Un doble clic no manda dos avisos (test).
6. **La plantilla:** `solicitud_no_aprobada`, es_MX, **sin variables**, con el texto aprobado exacto. La categoría la cita el Arquitecto de la documentación oficial de Meta cuando le pase a WD los pasos para darla de alta.
7. **Etiquetas** ("Avisarle por WhatsApp" y "Mover sin avisar") y los textos del punto 2: siguen la propuesta que aprobó WD ("el panel te pregunta si quieres avisarle") y van en su tabla de pruebas.
8. **Categoría de la plantilla: UTILITY**, con fuente: [Template categorization (Meta)](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization).
   - Es utility cuando no es promocional **y** es específica de algo que el usuario pidió. El resultado de **su** solicitud cumple las dos.
   - Lo que mezcla contenido promocional se clasifica como marketing. El texto aprobado no ofrece nada; solo invita a escribir si cambia su situación.
   - **Meta puede reclasificarla** según el texto exacto. Si la deja en MARKETING, igual funciona, con otra tarifa ([Pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)).

## Decisiones con el inventario del Implementador (Arquitecto, 2026-12-10). Corrigen lo anterior donde choca

- **(b) del Implementador, en lugar de leer el FunnelLead (corrige la precisión 1):**
  - un outcome nuevo del Prospect, `NO_CUMPLE_CONDICIONES`;
  - al mover a Perdido con ese motivo, el Prospect se cierra en la misma operación del service, condicional como `closeProspectForBlock`;
  - entra a `PROSPECT_CLOSED_OUTCOMES` (renombrado, junto con `ClosedOutcome`), con su texto en `CLOSED_REPLY_TEXTS`;
  - `FUNNEL_OUTCOME_PLACEMENT` lo lleva a PERDIDO/NO_CUMPLE_CONDICIONES;
  - así sale de "Por confirmar" y deja de recibir C-espera, y E11b, el tope de 24 h y los medios funcionan sin cambios;
  - ~~sacarlo de Perdido desde el panel no reabre el Prospect~~ **(reemplazado por R1, más abajo)**.
- **(c) Una palabra de campaña o "Solicitud" no lo reinicia:** recibe su motivo, porque el bot no reactiva motivos del panel (spec-38). Solo el panel lo reactiva. E11b excluye `NO_CUMPLE_CONDICIONES` de los detectores de reinicio.
- **(a) y la respuesta:** se queda la forma de la precisión 2, `notice: { status: SENT | NOT_SENT | SKIPPED, metaCode, metaTitle }`, siempre con 200 cuando el movimiento se hizo.
  - **Timeout o red → `NOT_SENT` con códigos null, no 500.** El movimiento ya se guardó, y un 500 haría creer que no.
  - El orquestador atrapa solo el envío y lo convierte en el outcome. El detalle va al log, sin PII.
- **(d)** sin `lastUserInteractionAt` → ventana cerrada → plantilla. OK.
- **Body:** `.strict()` + `notify: boolean` opcional, solo con to = PERDIDO y `lostReason` = NO_CUMPLE_CONDICIONES (si no → 400).
- **La ventana compartida:**
  - `isConfirmWindowOpen` → `isFreeTextWindowOpen`, y `PROSPECT_CONFIRM_WINDOW_MS` → `WHATSAPP_FREE_TEXT_WINDOW_MS`;
  - `findLastUserInteraction` se exporta;
  - una sola regla.
- **El rechazo compartido:** se extrae la pieza de `sendRecordingRejection`, que devuelve el rechazo como valor; `paymentReminder` sigue lanzando su 502 con ella.
- **La plantilla:** el nombre se queda en **`solicitud_no_aprobada`** (no `aviso_no_cumple_condiciones`), en `shared/whatsappTemplates.constants`. El texto aprobado entra tal cual como body (sin variables, dentro del tope de Meta). El "no existe" lo traduce `metaTemplateError.mapper` (spec-29).
- **Types:** van en su propio archivo (`types/lostNotice.types.ts`), porque `funnel.types` ya pasa de 300 líneas (deuda anotada).

**OK DE EDICIÓN** tras la foto del Revisor, sobre el árbol actual (d50e49f + specs 40–43 sin commit).
- **Respuestas a los mensajes cruzados (Arquitecto):**
  - Con el outcome nuevo del Prospect, el tope de 24 h (`closedReplyAt`), los medios y "Por confirmar" funcionan sin un campo nuevo en FunnelLead.
  - `enterProspectFlow`/`handleProspectFlow` ven el outcome cerrado (ya no POR_CONFIRMAR), así que no repiten C-espera. El botón "Quiero un crédito" de un NO_CUMPLE **no** reinicia: recibe su motivo, como la palabra de campaña.
  - **Lead sin Prospect:** no hay nada que cerrar. Solo sale el aviso, y sus mensajes siguientes siguen el camino normal.
  - **Excepción a §9, escrita aquí:** en el aviso, el error sin cuerpo de Graph (timeout o red) se atrapa y se convierte en `NOT_SENT`, con `log.warn` sin PII, porque el movimiento ya se guardó. Solo en este orquestador.
  - **Body:** `notify` (boolean, opcional, por omisión `false` = mover sin avisar). Con otro motivo → 400.
  - **Texto libre dentro de la ventana:** se guarda como `Message` saliente con su estado y con los mismos efectos de POST /messages/send (`markTeamMessage`).
  - **Perdido → Perdido** no está permitido hoy, así que no aplica.
- **R1 (Revisor), corrige "sacarlo de Perdido no reabre el Prospect":** al cerrar se guarda el outcome previo (`outcomeBeforeLost`, con el patrón de `stageBeforeLost`).
  - Mover desde PERDIDO/NO_CUMPLE_CONDICIONES a una etapa que no sea Perdido **regresa el outcome previo** y pone `closedReplyAt = null`, con la misma escritura condicional.
  - Así el bot ya no le niega el crédito a alguien que el equipo reactivó.
- **R2:** el outcome nuevo queda **fuera** de `PURGE_PROTECTED_PROSPECT_OUTCOMES`. La purga sigue igual que en spec-38: desde SOLICITUD_COMPLETA se purga como RECHAZADO_BURO, y desde EN_ANALISIS lo protege la etapa. Lleva test.

**OK DE EDICIÓN (2026-12-10)**, con la foto base-spec44.
- **Aclaraciones para Tests:**
  - **R1 es la vigente.** Si el outcome previo era POR_CONFIRMAR, vuelve a "Por confirmar" y recibe C-espera como antes.
  - **`notice` va en la respuesta de todo "Mover a…":** `null` cuando no aplica (otro motivo u otra etapa), y SKIPPED con NO_CUMPLE sin `notify`. Es un cambio declarado en los 200 de funnel.routes, funnelApplication y funnelStageChange.
- **⏸ La plantilla está EN PAUSA (2026-12-10).** WD: "no aprobé plantilla de Meta, ¿o sí?". Es cierto: se dio por aprobada sin que WD la contestara. Mientras WD decide entre A (sin plantilla; fuera de la ventana → NOT_SENT y el panel dice "ya no se le puede escribir") y B (con plantilla), el Implementador no hace `sendTemplate` ni la constante.
- **✅ Decisión de WD (2026-12-10): SIN plantilla (A).** WD: "no aprobé plantilla de Meta… si el cliente está en pendiente tenemos 24 horas para decirle" y "ya te dije que sin plantilla".
  - Dentro de la ventana → texto libre. **Fuera de la ventana → `NOT_SENT` sin llamar a Meta**, con `metaCode`/`metaTitle` null y `reason: "WINDOW_CLOSED"` en el notice.
  - El panel muestra: "Movido a Perdido · ya no se le puede escribir por WhatsApp (pasaron 24 h desde su último mensaje)".
  - No hay `sendTemplate` ni constante de plantilla. Se borra lo que haya de `solicitud_no_aprobada`.
  - La categoría citada en el punto 8 queda sin uso.
- **Forma exacta del `notice`** (siempre con las 4 llaves):
  - SENT → `{ status: "SENT", reason: null, metaCode: null, metaTitle: null }`;
  - SKIPPED → `{ status: "SKIPPED", reason: null, metaCode: null, metaTitle: null }`;
  - ventana cerrada → `{ status: "NOT_SENT", reason: "WINDOW_CLOSED", metaCode: null, metaTitle: null }`;
  - Meta rechaza → `{ status: "NOT_SENT", reason: "META_REJECTED", metaCode, metaTitle }`;
  - timeout o red → `{ status: "NOT_SENT", reason: "SEND_FAILED", metaCode: null, metaTitle: null }`;
  - otro movimiento → `notice: null`.
- **✅ Corrección de WD (2026-12-10), reemplaza "fuera de la ventana → no se llama a Meta":** WD: "que lo intente si ya pasaron las 24 horas; si no se le manda el mensaje, que quede el rastro de ello únicamente y el porqué".
  - **Siempre se intenta el texto libre**, dentro o fuera de la ventana. Sigue sin plantilla.
  - **Según Meta, fuera de la ventana el error es 131047**, "More than 24 hours have passed since the recipient last replied" ([error codes](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes)). Puede llegar de dos formas; las dos dejan el rastro con el código y su razón, sin código nuevo:
    - Graph lo rechaza al enviar → `recordSendRejection` guarda el `Message` `failed` con code y título;
    - Graph lo acepta y luego llega el estatus `failed` → spec-40 lo guarda en el `Message`, y el chat muestra "⚠ No entregado · 131047: …".
  - **El `notice`:**
    - rechazado al enviar → `{ NOT_SENT, reason: "META_REJECTED", metaCode, metaTitle }`;
    - aceptado con la ventana cerrada → `{ status: "SENT", reason: "WINDOW_CLOSED", metaCode: null, metaTitle: null }`. El panel muestra "Movido a Perdido · aviso enviado, pero pasaron 24 h desde su último mensaje: WhatsApp puede no entregarlo (revisa su estado en el chat)";
    - aceptado con la ventana abierta → `{ SENT, reason: null }`.
  - **Ya no existe** el caso `NOT_SENT` + `WINDOW_CLOSED`, ni el texto "ya no se le puede escribir".
- **El porqué en el chat (hueco del Revisor; opción a):** el `MessageDto` suma `deliveryError: { code, title } | null` (sin `details`), reusando la forma de `toLastReminderDto` (spec-40) sin copiarla.
  - La burbuja saliente del chat muestra "⚠ No entregado · {code}: {título}", el mismo formato de la tarjeta que WD aprobó en spec-40.
  - Sirve para todo mensaje saliente fallido, también para los recordatorios del chat.
  - Cumple "que quede el rastro… y el porqué".
- **IMPL LISTO (2026-12-10), decisiones aceptadas:** (1) el cierre no cambia el paso del flujo, para que reabrir lo deje igual; (2) se quitó el texto del 132001 (sin plantilla, sale como "no se envió · code: título"); (3) sin `outcomeBeforeLost`, reabrir no hace nada. También el callback compartido de FunnelPanel.
- **Ronda 1, NO PASA (Revisor):**
  - **B1:** el filtro "solicitud que todavía se puede cerrar" estaba copiado de `closeProspectForBlock`. Pasa a una sola pieza compartida, sin cambiar la consulta de spec-35.
  - **Punto 2 aceptado:** si Meta acepta pero falla una escritura nuestra después (el `Message`, `markPanelReply` o `markTeamMessage`), sale 500 (§9, falla nuestra). La excepción de este spec solo cubre el envío (timeout o red).
- **`sendNoticeSafely` atrapa solo el envío a Meta.** Un error de la BD al guardar el `failed` (`recordSendRejection`) **sube como 500**, igual que el punto 2 de la ronda 1: es una falla nuestra (§9), y la excepción cubre solo el envío.
- **Reacomodo de un Prospect `NO_CUMPLE_CONDICIONES` sin lead:** PERDIDO/NO_CUMPLE_CONDICIONES con `stageBeforeLost = SOLICITUD_COMPLETA`, porque es una solicitud ya entregada que no cumplió. Aceptado tal como lo hizo el Implementador; Tests lo fija literal.

## ✅ PASA FINAL (Revisor, 2026-12-10)

- **Rondas:** R1 B1 (un filtro copiado) y un resto del renombre; R2 limpia.
- **Resultados:** 4485/4485 en dos corridas, el toolchain en 0 y `npm audit` en 0.
- **Deploy:** el servidor y el panel van juntos, sin migración. Se sube junto con spec-40 a 43.
