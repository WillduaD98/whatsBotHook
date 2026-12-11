# spec-45 — Regresar una cita agendada y "Reagendar" con aviso

**Estado:** aprobado por WD (2026-12-10). WD: "me parece bien", sobre la propuesta completa (puntos 1 a 3 y el texto).

## Por qué

WD (2026-12-10): "al momento de que un cliente lo agendamos… lo regresé a solicitud completa y luego lo quise pasar a agendado o agendarle nuevamente pero no me aparece el panel, se queda atorado porque 'ya tiene una cita' pero al regresarlo no se la quitaron, o que en citas agendadas me den una opción de reagendar si ya la tienen y que al momento de reagendarla mande el mensaje automático de la nueva fecha".

**Causa (lectura del código):**
- "Cita confirmada" (`confirmProspectVisit`) deja el Prospect en `CITA_CONFIRMADA` con `visitDate`.
- Mover la tarjeta de vuelta en el embudo solo cambia el FunnelLead. El Prospect sigue con su cita.
- Por eso:
  - la ficha ya no muestra "Por confirmar", porque eso pide POR_CONFIRMAR;
  - confirmar de nuevo da 409 "ya fue atendida";
  - mover a "Cita agendada" a mano da `CITA_SOLO_CONFIRMANDO`;
  - si el cliente escribe, el bot le reenvía C2 con la fecha **vieja** (`resentUpcomingVisit`).

## Propuesta

1. **Regresar quita la cita.** Mover la tarjeta desde CITA_AGENDADA a una etapa anterior (como Solicitud completa) regresa el Prospect a POR_CONFIRMAR y borra `visitDate`, `confirmedBy` y `confirmedAt`.
   - Es una escritura condicional, con el mismo patrón que la reversa de spec-12 (`undoVisitConfirmation`).
   - Vuelve a salir "Por confirmar" en la ficha y se puede agendar de nuevo.
   - El bot ya no manda la fecha vieja.
   - Al cliente no se le avisa nada; el equipo le agenda la nueva fecha.
2. **"Reagendar" en las tarjetas de Cita agendada:**
   - un botón con el mismo selector de día;
   - cambia `visitDate` (escritura condicional a CITA_CONFIRMADA con la fecha anterior) y deja registro de quién y cuándo;
   - **manda el aviso automático con la fecha nueva**, que siempre se intenta, aunque hayan pasado 24 h (el criterio de WD en spec-44), y si no llega queda el rastro con su porqué (spec-40);
   - el panel dice qué pasó, con la forma `notice` de spec-44, reusada.
3. **Texto del aviso (aprobado por WD):**
   > "📅 Cambiamos tu visita para el *{día}*. Te visitaremos en tu negocio ese día."

## Librerías evaluadas

Ninguna.

## Pendiente antes del OK DE EDICIÓN
- El inventario del Implementador (solo lectura).
- La foto del Revisor.

## Decisiones con el inventario del Implementador y los bordes del Revisor (2026-12-10)

**Regresar**
- La rama corre en `syncProspectWithPanelMove`, solo con CITA_AGENDADA → SOLICITUD_COMPLETA (el único paso atrás que permite `isAllowedManualMove`).
- `undoScheduledVisit({ waId })` es una escritura condicional `{ waId, step DONE, outcome CITA_CONFIRMADA }`. Comparte el update con `revertConfirmedVisit` (una sola constante, §6).
- Aplica aunque la fecha ya haya pasado.
- Sin Prospect, no hace nada. Una falla de la BD después del movimiento → 500 (el patrón de spec-44).
- Volver a confirmar sigue pidiendo la ventana de 24 h (spec-12, sin cambio).
- **Con spec-44 (borde 1 del Revisor):** salir de Perdido regresa el outcome previo (R1 de spec-44), y la tarjeta vuelve a su `stageBeforeLost`. Si era CITA_AGENDADA, la cita se queda con su fecha, que es coherente. Si después la regresan a SOLICITUD_COMPLETA, la rama de arriba la quita. No hace falta un orden especial.
- **Evento a Meta (borde 3):** volver a confirmar después de regresar **no** encola un segundo evento de conversión. El Implementador verifica la idempotencia del outbox de spec-17. Si no la cubre, se salta el encolado cuando ya existe uno para ese waId y ese evento.

**Reagendar**
- Ruta `POST /api/prospects/:id/reschedule` con requireAuth y asyncHandler.
  - Schema propio: `prospectConfirmBodySchema.strict()` derivado. No se cambia `/confirm`.
  - Responde la ficha más `notice`.
- Validaciones:
  - día pasado → 400 DIA_PASADO;
  - mismo día → 400 MISMO_DIA, sin escribir ni avisar;
  - el FunnelLead tiene que estar en CITA_AGENDADA y el Prospect en CITA_CONFIRMADA; si no, 409.
- Escritura condicional con la `visitDate` leída. Si pierde → 409 CITA_YA_CAMBIO (código nuevo), y un doble clic no avisa dos veces.
- El aviso:
  - se manda **después** de escribir; la fecha nueva se queda aunque el aviso falle;
  - no pide la ventana de 24 h; la ventana solo decide el `reason`.
- Pieza compartida: el envío de spec-44 sale a `panelNotice.service.ts` (`{ waId, text }` → notice), usado por "No cumplió" y por Reagendar. `LostNotice` se renombra a `PanelNotice`, sin restos de nombres viejos.
- Texto: `buildVisitRescheduledText({ visitDayText })` junto a `buildVisitConfirmedText`, con `formatSpanishDay`; la constante va en `prospectApplicationMessages.constants`.
- Registro: la colección nueva `ProspectVisitChange` `{ waId, prospectId, fromDay, toDay, actor (buildChangeActorSchema), at }`.
  - Solo se crea, nunca se cambia. Índice `{ waId, at: -1 }`.
  - Entra en la purga de spec-34.
- Panel:
  - `canReschedule` en la ficha;
  - el día con `min = hoy`, sin el bloqueo de la ventana de `ConfirmVisitForm`.

**Datos ya atorados (P1):** un script único y aparte, con modo de prueba. Pasa a POR_CONFIRMAR los Prospect en CITA_CONFIRMADA cuyo lead está en SOLICITUD_COMPLETA. Lo corre WD.

**Textos del panel:** pendientes de WD.
- **✅ WD aprobó (2026-12-10) el script y los textos del panel.** WD: "enterado, dale".
  - Botón: "Reagendar".
  - Notices (`{día}` con `formatSpanishDay`):
    - SENT → "Cita cambiada al {día} · aviso enviado";
    - SENT + WINDOW_CLOSED → "Cita cambiada al {día} · aviso enviado, pero pasaron 24 h desde su último mensaje: WhatsApp puede no entregarlo (revisa su estado en el chat)";
    - META_REJECTED → "Cita cambiada al {día} · el aviso no se envió · {code}: {título}";
    - SEND_FAILED → "Cita cambiada al {día} · el aviso no se pudo enviar; escríbele desde el chat".
  - MISMO_DIA → "Ya tiene la visita ese día."
  - CITA_YA_CAMBIO → "La cita cambió mientras la editabas. Recarga la ficha."
  - DIA_PASADO → el texto que ya existe.
- El script de los datos atorados es una tarea aparte, **spec-45b**, después del PASA de esta.

**OK DE EDICIÓN (2026-12-10)**, con la foto base-spec45 (= 5e2b92a).
- **El lead fuera de CITA_AGENDADA o el Prospect fuera de CITA_CONFIRMADA → 409 CITA_YA_CAMBIO.** Se reusa el texto aprobado: el estado ya no es el que vio el panel.
- **Evento a Meta:** ya lo cubre el outbox (dedupeKey `{leadId}:LeadSubmitted`; solo se reactiva un FAILED o EXPIRED, regla de spec-29). Sin código nuevo.
- **Precisiones para Tests:**
  - **Evento a Meta:** se queda la regla de spec-17/29, opción (b). FAILED o EXPIRED se reactiva al regresar, porque nunca contó en Meta. SENT o PENDING no hace nada.
  - **Reagendar a hoy es válido;** solo ayer o antes da DIA_PASADO.
  - **El orden es:** escritura condicional de la fecha → `ProspectVisitChange` → aviso. El registro se crea aunque el aviso falle.
  - **Bloqueado:** no aplica. Un bloqueado pasa a Perdido y sale de CITA_CONFIRMADA (spec-35); si llegara, da 409 CITA_YA_CAMBIO.
- **IMPL LISTO, decisiones:** (1) reusar `VISIT_CONFIRMED_SUFFIX` y (3) `FunnelRescheduleDialog` + `PanelNoticeBanner` compartido, aceptadas. (2) `longSpanishDay`, aceptada si comparte con `shortWeekDay` la lectura del día y el `formatToParts` en una sola pieza privada (§6); hoy repite su estructura.

## ✅ PASA FINAL (Revisor, 2026-12-10)

- **Rondas:** R1 sin bloqueantes, con 1 menor (`calendarDayParts`) ya corregido.
- **Resultados:** 4528/4528 en dos corridas, el toolchain en 0 y `npm audit` en 0.
- **Deploy:** el servidor y el panel van juntos, sin migración.
- **Evento a Meta:** el Revisor verificó las dos ramas (FAILED/EXPIRED se reactiva; SENT/PENDING no hace nada).
