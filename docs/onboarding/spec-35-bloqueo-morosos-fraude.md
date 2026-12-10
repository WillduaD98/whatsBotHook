# spec-35 — Bloqueo de morosos y sospecha de fraude

**Estado:** aprobado por WD y despachado (2026-12-09), después del commit de spec-34.

## Por qué

WD (2026-12-09): "pensaba meter una opción de crédito o qué hacer cuando nos hablan personas y nos damos cuenta que: 1.- ya eran clientes nuestros y nunca nos pagaron, es un moroso buscando estafar. 2.- sospecha de estafa. ¿Qué recomiendas hacer aquí? Tengo uno ahorita que está en estatus visita y ahí nos dimos cuenta de ello."

## Aprobado por WD (2026-12-09)

Respuestas de WD: "1.- mensaje neutro. 2.- me gustan esas dos opciones. 3.- si. 4.- de forma manual".

1. **Botón "Bloquear"** en la ficha del embudo, con dos motivos: **"Cliente moroso"** y **"Sospecha de fraude"**, más una nota interna opcional.
2. **Al bloquear:**
   - la tarjeta pasa a Perdido con ese motivo;
   - si tenía visita o solicitud por confirmar, se cancela y sale de "Por confirmar";
   - se muestra un sello rojo **"🚫 Bloqueado · <motivo>"** en la tarjeta, la ficha y el chat.
3. **Si un bloqueado vuelve a escribir,** el bot no lo avanza en la solicitud y le contesta un **mensaje neutro**. Nunca dice "estafa" ni "moroso".
4. **No se manda a Meta:** ningún evento de conversión sale para un bloqueado. Si hay uno PENDING, se cancela; uno ya enviado no se puede borrar (no hay forma documentada, búsqueda del 2026-12-09).
5. **No entra al borrado de 30 días** (spec-34): se conserva como evidencia.
6. **Detección automática de morosos ("3.- si"):** si alguien escribe desde un número que ya está en la Cartera con pagos atrasados, el sistema lo marca solo como "Cliente moroso" y avisa en el panel.
7. **Desbloqueo manual ("4.- de forma manual"):** un botón "Desbloquear" en la ficha. Lo deja registrado en el historial (quién, cuándo y por qué).

**Fuera de alcance:** los eventos "Aprobado" y "Crédito colocado" a Meta. Son la parte C2 de spec-17, aprobada y en otra tarea.

## Reglas de seguridad del Arquitecto

- **Un moroso sigue pudiendo pagar.** El bloqueo solo frena el **flujo de solicitud de crédito**: cobranza, mandar comprobantes de pago y la atención con asesor siguen funcionando. Un cliente que escribe para pagar no puede recibir "no podemos continuar".
- **Auditoría:** cada bloqueo y desbloqueo guarda quién (del token, nunca del cliente), cuándo, el motivo y la nota (§18, §21).
- **La nota interna no sale en logs**, porque puede traer datos personales. Los logs solo llevan ids y el motivo.
- **Rutas nuevas con `requireAuth`**, y la identidad del actor sale del token (§23).
- **Escritura con whitelist:** solo el motivo y la nota; sin `req.body` crudo.

## Confirmaciones pendientes de WD

1. **El texto del mensaje neutro.** Propuesta: "Por el momento no podemos continuar con tu solicitud. Gracias por tu interés."
2. **Detección automática:** "pagos atrasados" son los que salen en la pestaña "Atrasados" de la Cartera. Propuesta: cuando un número con pagos atrasados **empieza una solicitud nueva**, queda marcado "Cliente moroso" en ese momento. Si solo escribe para pagar, no se le bloquea nada.

## Librerías evaluadas (Arquitecto, 2026-12-09)

- Es lógica de negocio sobre modelos y flujos que ya existen (FunnelLead, Conversation y la Cartera).
- Conclusión: ninguna librería nueva.

## Reglas (recordatorio)

- Types solo en `types/`.
- `*Input` en toda función nueva o tocada; sin `any`, `as` ni `interface`; TSDoc.
- Límites en los archivos de límites; regex en `utils/`.
- Archivo tocado = corregido completo.
- Tests con esperados literales:
  - bloquear → Perdido, motivo, visita cancelada y sin evento a Meta;
  - un bloqueado que escribe → mensaje neutro y no avanza;
  - un moroso que paga → cobranza normal;
  - detección automática;
  - desbloquear → historial;
  - excluido del borrado;
  - 401 sin token.

## Prueba manual de WD

1. Bloquea al prospecto de hoy como "Sospecha de fraude": pasa a Perdido con el sello rojo.
2. Si escribe, recibe el mensaje neutro.
3. Desbloquéalo y vuelve a bloquearlo: queda en el historial.

## Confirmaciones de WD (2026-12-09)

WD: "1.- si, 2.- si".
- **Mensaje neutro:** "Por el momento no podemos continuar con tu solicitud. Gracias por tu interés."
- **La detección automática** actúa cuando un número con pagos atrasados **empieza una solicitud nueva**. Un moroso que escribe para pagar sigue con la cobranza normal.

**Diseño (Arquitecto, 2026-12-09):** "Cliente moroso" y "Sospecha de fraude" son motivos de Perdido, pero **solo entran con el botón Bloquear**, que hace la auditoría y cancela la visita y lo de Meta. No se aceptan en "Mover a…". **Pendiente de WD:** si el mensaje neutro sale en cada mensaje del bloqueado o con un límite.

## Decisiones del inventario (Arquitecto, 2026-12-09)

- **Diseño aprobado.**
  - **Dónde vive:** `ContactBlock`, uno por `waId`, con su historial inmutable en `ContactBlockChange`. Un moroso casi nunca tiene `FunnelLead` y la `Conversation` se puede borrar (spec-34), así que el bloqueo no puede vivir ahí.
  - **Motivos de Perdido:** grupo `FUNNEL_BLOCK_LOST_REASONS`, fuera de "Mover a…" y del bot.
  - **Prospect:** outcome nuevo `BLOQUEADO`.
  - **Meta:** estado nuevo `CANCELLED`, que nunca se reactiva.
  - **Bot:** una sola guarda `isContactBlocked`, en las 3 funciones de entrada del flujo de solicitud y **antes** del reenvío del día confirmado.
  - **Detección automática:** solo en la rama que reinicia la solicitud. Reusa `buildPortfolioRowStages` (tab `late`, que pasa a constante) con `waIdVariants`.
  - **Rutas:** las de bloquear y desbloquear por lead y por conversación, con `requireAuth`, Zod y el `waId` sacado del documento.
- **Si ya estaba en Perdido con otro motivo:** el motivo cambia al de bloqueo (queda otra entrada en el historial) y se conserva `stageBeforeLost`.
- **Evento a Meta en vuelo:** el worker revisa el bloqueo antes de enviar. Es una consulta más por evento, y se acepta.
- **Borrado (spec-34):** solo protege a los bloqueados **activos**. Un desbloqueado vuelve a la regla normal; su historial en `ContactBlockChange` sobrevive aparte.
- **Aviso del moroso detectado:** el sello "Cliente moroso · detectado automáticamente" y un aviso en el tablero, como `FunnelPurgeNotice`. Lo aprobado decía que "te avisa".
- **El sello en la tarjeta** va en `FunnelCardHeader.tsx`; `FunnelCard.tsx` no se toca.
- **Riesgo aceptado:** si un bloqueado escribe la palabra de campaña "ASESOR", entra al flujo de solicitud y recibe el mensaje neutro. "Atención personalizada" le sigue funcionando.
- **Pendientes de WD (CERRADOS el 2026-12-09: ver "Decisiones de WD (2026-12-09)", justo abajo):**
  - si el mensaje neutro se repite o se manda una vez al día;
  - si se le avisa al cliente cuando se cancela una visita que ya estaba confirmada.

## Decisiones de WD (2026-12-09)

WD: "1.- A, 2.- A. Un mensaje genérico, no importa, el que tú elijas. Mándalo".

1. **El mensaje neutro sale como máximo una vez cada 24 h por contacto.** Lo controla un campo `lastNeutralReplyAt` en `ContactBlock`, con escritura condicional atómica para que dos mensajes a la vez no manden dos respuestas. El plazo va en `limits.constants.ts`. Los mensajes que llegan dentro de esas 24 h no se contestan y no avanzan.
2. **Si se cancela una visita que ya estaba confirmada (`CITA_CONFIRMADA`),** al bloquear se le manda al cliente el **mismo** mensaje neutro, una sola vez, y cuenta para el límite de 24 h. Texto elegido por el Arquitecto: el mismo aprobado, "Por el momento no podemos continuar con tu solicitud. Gracias por tu interés.". Si el envío falla, se loguea sin PII y el bloqueo **no** se revierte.

## Conductas declaradas por el Implementador (Arquitecto, 2026-12-09)

1. **Desbloquear deja la tarjeta en Perdido.** Se acepta: el texto del diálogo lo dice y WD lo mueve con "Mover a…". La aprobación del texto está pendiente de WD.
2. **Solo se cancela una `CITA_CONFIRMADA` con fecha de hoy en adelante.** Una visita pasada ya no está "por venir", así que no hay nada que cancelar ni avisar. Se acepta.
3. **El mensaje neutro tras bloquear desde el panel** sale por el **mismo número del negocio con el que habló el cliente** (el que guarda su conversación), igual que el resto de los envíos. Solo si no se conoce, sale por el número por omisión. **Se corrige:** el Implementador lo manda hoy siempre por el de omisión.
4. **Los textos de los 409** están pendientes de WD (ver la tabla de textos).
5. **Moroso detectado automáticamente:** recibe el mensaje neutro en ese momento y cuenta para las 24 h. Se confirma.
- **El punto 3 se retira (Arquitecto, 2026-12-09):** la conversación no guarda el número del negocio y todos los envíos del panel salen por el número por omisión, así que la premisa de "igual que el resto" era falsa. Se queda como lo hizo el Implementador: el número **por omisión** (opción C). Si WD usa más de un número de WhatsApp, se abre una tarea aparte para todos los envíos del panel (opción A: `lastBusinessPhoneNumberId` en `Conversation`).

**Bordes de Tests (Arquitecto, 2026-12-09):**
- **"Mover a…" con un motivo de bloqueo** → 400 `MOVIMIENTO_NO_PERMITIDO`. Es correcto: el motivo existe, lo que no se permite es moverlo así.
- **El aviso de morosos detectados** muestra los de los últimos 7 días. El plazo va en `limits.constants.ts`.
- **Al volver a bloquear,** se conserva `lastNeutralReplyAt`, para que desbloquear y volver a bloquear no se salte el límite de 24 h.
- **El worker de Meta revisa el bloqueo antes que el vencimiento de 7 días:** un evento de un bloqueado queda en CANCELLED, no en EXPIRED.

## Ronda 1 del Revisor: NO PASA (2026-12-09)

- **Bloqueantes de duplicación (§6), sin fallas de lógica ni de seguridad:**
  - B1: el actor repite `FunnelActor` → se reusa;
  - B2: el DTO del actor está inline y repetido;
  - B3: el panel repite el schema y el enum del actor;
  - B4: `ContactBlockHistory` copia la línea "actor · fecha".
- **Menores:** los literales BLOCK/UNBLOCK, "today"/"current" en `portfolioPipeline` y `{kind:"PANEL",username}`. Se corrigen todos.
- **Falla a medias (Arquitecto, se acepta):** si se crea el bloqueo pero falla un paso posterior (por ejemplo, mover a Perdido), reintentar da 409 "ya bloqueado". El bot lo frena igual, porque la guarda lee `ContactBlock`. La tarjeta se corrige a mano con "Mover a…". Si pasa seguido, se abre una tarea para reaplicar la cascada.
- **Pendientes de WD (CERRADOS el 2026-12-10: ver "Decisiones de WD sobre la detección automática" y "Textos aprobados por WD"):**
  - el rebloqueo automático después de un desbloqueo manual;
  - los días mínimos de atraso para la detección automática;
  - los textos.

## ✅ PASA del Revisor (ronda 2, 2026-12-09), código según lo escrito

- **Pruebas y toolchain:** 4131 tests (antes 4027). Servidor y panel en 0.
- **Antes del deploy faltaban decisiones de WD (CERRADAS el 2026-12-10, ronda 3 y tabla de textos):**
  - los textos (el diálogo de bloquear todavía dice "el bot deja de atenderlo");
  - el rebloqueo automático después de un desbloqueo manual;
  - los días mínimos de atraso.

  Si WD elige la A en alguna de las dos reglas, o cambia textos, hay una ronda 3 corta.
- **Deploy:** servidor y panel juntos; no hay migración.
- **Deuda:** `flows/prospectVisitConfirmation.flow.ts:57` tiene `{ kind: "PANEL", username }` literal. Hay que pasarlo a `panelActor` en su próxima tarea.

## Decisiones de WD sobre la detección automática (2026-12-10), ronda 3

WD: "1.- Si, me parece bien que ya no lo vuelva a bloquear solo, pero que de alguna forma deje como una marca en ese cliente, que hay que ponerle atención o en una base de datos. 2.- Eso ya lo habíamos planteado... revisa lo que planteamos y la respuesta que haya sido."

1. **El desbloqueo manual gana.** Si alguien del equipo desbloqueó a un contacto, la detección automática ya no lo vuelve a bloquear, aunque siga en "Atrasados". Si alguien lo vuelve a bloquear a mano y después lo desbloquea, la regla aplica igual.
   - **Marca de atención:** si ese contacto empieza una solicitud nueva mientras sigue en "Atrasados", el sistema no lo bloquea, pero:
     - (a) se guarda un registro en su historial de bloqueos (`ContactBlockChange`, con una acción nueva de "atención", actor BOT);
     - (b) su tarjeta y su ficha muestran un sello de atención (texto en la tabla de textos);
     - (c) sale en el aviso de morosos detectados, distinguido como "no bloqueado".
   - La marca no cambia nada del flujo: el bot sigue normal con él.
2. **Días de atraso:** se queda como WD lo aprobó el 2026-12-09 ("2.- sí", sobre la propuesta de usar la pestaña "Atrasados" de la Cartera). La pestaña "Atrasados" es "su fecha ya pasó y no se cumplió" (spec-18), así que basta 1 día de atraso. No hay cambio de código. Se cierra el riesgo 2 del Revisor.
- **Tests** fijan:
  - desbloqueado + atrasado + solicitud nueva → no se bloquea; queda un registro de atención; el sello está en la tarjeta y en la ficha; sale en el aviso.
  - nunca bloqueado + atrasado → se bloquea, como hoy.
- **Marca duplicada (Arquitecto, 2026-12-10):** si llegan dos mensajes juntos, la marca se registra una sola vez. Se usa un reclamo atómico, como `claimNeutralReply`: como mucho un registro de atención por contacto cada 24 h, con el mismo límite que ya existe. No se agrega un límite nuevo.
- **Bordes de la ronda 3 (Arquitecto, 2026-12-10):**
  1. **Duración del sello:** se ve mientras el registro más reciente de su historial sea de atención. Un bloqueo manual posterior lo reemplaza por el sello de bloqueo, y un desbloqueo posterior lo quita. No vence solo: la idea es que alguien lo atienda.
  2. **Dos solicitudes o dos mensajes juntos:** un solo registro cada 24 h, con el reclamo atómico de arriba.
  3. **Aviso:** usa la misma ventana de 7 días. Cada elemento lleva la acción del historial (`BLOCK` o `ATTENTION`), así que "no bloqueado" = `ATTENTION`. No hay un campo nuevo aparte.
  4. **Forma en el servidor:**
     - acción `ATTENTION` (constante junto a BLOCK/UNBLOCK);
     - `reason` CLIENTE_MOROSO, actor BOT, `note` null;
     - en la tarjeta y la ficha, campo `attention: { at: string (ISO) } | null` junto a `block`.
  5. **Si sale de Atrasados y vuelve a caer:** la regla sigue igual, porque el desbloqueo manual gana mientras no haya un bloqueo manual posterior.
  6. **Solo cuenta como manual un desbloqueo con actor PANEL.** Hoy no existe otro desbloqueo.
  7. **`source` del registro ATTENTION:** `AUTO`, porque lo genera la detección automática. Se reusa `CONTACT_BLOCK_AUTO_SOURCE`. El TSDoc del modelo ("`source` solo existe al bloquear") se corrige a "al bloquear y en la atención". `attention.at` es la fecha del registro ATTENTION más reciente.
  8. **Nombres (Arquitecto, 2026-12-10):**
     - **El campo se llama `blockAttention: { at: string (ISO) } | null`**, no `attention`, porque la tarjeta ya tiene `attention` (spec-14, "Atención personalizada").
     - **El aviso:** `items: { action: 'BLOCK' | 'ATTENTION'; card: FunnelCardDto }[]`.
     - **El reclamo:** va sobre el `ContactBlock` existente (`active:false` = desbloqueado a mano), con `lastAttentionAt` y escritura condicional. Reusa `CONTACT_BLOCK_NEUTRAL_REPLY_INTERVAL_MS`, por la decisión de "el mismo límite".
  9. **`lastAttentionAt` se reinicia (null) con cada desbloqueo manual** (Arquitecto, 2026-12-10). El desbloqueo quita el sello, así que si sigue atrasado y vuelve a pedir crédito, tiene que volver a salir la marca. Ejemplo: atención 10:00, bloqueo 11:00, desbloqueo 12:00, solicitud 13:00 → hay registro nuevo y sello. El límite de 24 h solo evita registros repetidos dentro del mismo periodo desbloqueado. `lastNeutralReplyAt` sí se conserva, porque protege al cliente de recibir mensajes de más.
- **IMPL LISTO ronda 3 (2026-12-10):**
  - Bloquear también borra `lastAttentionAt`. Es inofensivo, porque el sello de bloqueo reemplaza al de atención, así que se acepta.
  - Los textos provisionales de atención están en `lib/contactBlock.ts` (`CONTACT_BLOCK_ATTENTION_TEXTS`).
  - El resumen del aviso pasa de "El sistema bloqueó N…" a "El sistema detectó N…".
  - Todo eso queda pendiente de WD, junto con la tabla de textos.

## ✅ Textos aprobados por WD (2026-12-10)

WD: "okay, me parece bien las opciones que me das". Aprueba la tabla completa:
- los textos del bloqueo, incluidos el diálogo de bloquear y el de desbloquear corregidos;
- los textos de atención provisionales de `CONTACT_BLOCK_ATTENTION_TEXTS`;
- el resumen "El sistema detectó N…".

Lo aprobado:

| Dónde | Texto |
|---|---|
| Sello | "🚫 Bloqueado · <motivo>" (+ "· detectado automáticamente") |
| Sello de atención | "⚠️ Atención · moroso desbloqueado volvió a pedir crédito" |
| Historial de atención | "Atención: volvió a pedir crédito con pagos atrasados (no se bloqueó porque lo habían desbloqueado)" |
| Aviso | "El sistema detectó N…", y "· no bloqueado" para la atención |
| Diálogo bloquear | "Pasa a Perdido con este motivo y ya no puede pedir crédito: si lo intenta, recibe un mensaje neutro como mucho una vez al día. Se cancela su cita si tenía y no se le mandan eventos a Meta. Si ya es cliente, puede seguir pagando y mandando comprobantes." |
| Diálogo desbloquear | "Ya puede volver a pedir crédito. Sigue en Perdido: si hace falta, muévelo con "Mover a…"." |
| 409 CONTACTO_BLOQUEADO | "Este contacto está bloqueado. Desbloquéalo antes de moverlo." |
| 409 ya bloqueado | "Este contacto ya está bloqueado. Recarga la ficha." |
| 409 ya desbloqueado | "Este contacto ya no está bloqueado. Recarga la ficha." |
| Meta | "🚫 No se envió: el contacto está bloqueado" |

## ✅ PASA FINAL (Revisor, 2026-12-10)

- **Revisión:** está hecha sobre el estado con los textos aprobados por WD, la marca de atención y los menores corregidos. Los 3 409 van fijados con su texto literal.
- **Toolchain:** 4160 tests; servidor y panel en 0. Lo único que falla es el flake de `app.webhook`, ajeno a este cambio.
- **Deploy:** servidor y panel juntos; no hay migración.
