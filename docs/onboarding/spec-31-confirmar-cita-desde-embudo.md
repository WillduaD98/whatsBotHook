# spec-31 — Confirmar la cita desde el embudo (paso 1 de unificar paneles)

**Estado:** aprobado por WD y despachado (2026-12-09), después del PASA de spec-30.

## Por qué

WD (2026-12-09): "debemos de unificar esos paneles, no tiene sentido […] tener que revisar los que están en el panel pero en otro panel con un estilo totalmente diferente confirmarlo".

Hoy hay dos caminos que hacen cosas distintas:

- **"Solicitudes por confirmar"** (`client/src/components/prospects/`, `POST /api/prospects/:id/confirm`, `flows/prospectVisitConfirmation.flow.ts`): eliges el día, el cliente recibe C2 ("✅ Tu visita está confirmada para el…") y la tarjeta pasa sola a "Cita agendada".
- **Arrastrar en el embudo a "Cita agendada":** solo cambia la etapa. No guarda el día ni avisa al cliente.

## Aprobado por WD

WD (2026-12-09): **"si, me parece bien, apruebo"**, sobre esta propuesta del Arquitecto (paso 1):

1. La ficha de una persona en "Solicitud completa" muestra lo que hoy solo tiene "Solicitudes por confirmar": **nombre completo, fotos del negocio, comprobante de domicilio y marcas** (p. ej. "Foto repetida en otra solicitud", "Ubicación fuera de su ciudad").
2. En esa ficha, un botón **"Confirmar cita"**: eliges el día y al cliente le llega el mismo C2 de hoy.
3. **Arrastrar a "Cita agendada"** ya no mueve en silencio: abre esa misma ventana para elegir el día. **Sin día, no se mueve.**
4. El servidor usa exactamente lo que ya existe para confirmar, incluido el aviso de la ventana de 24 h de WhatsApp. No se duplica nada.

**Paso 2** (otro spec, cuando WD confirme que el paso 1 le funciona): quitar "Solicitudes por confirmar" del menú y borrar su código.

Esto revierte la minimización de la ficha que decidió el Arquitecto en spec-14 (`spec-14-embudo-crm.md:566`: "ni nombre completo, ni fotos, ni comprobante, ni marcas internas"), igual que spec-28 lo hizo con la ubicación. La ficha sigue detrás de `requireAuth`.

## Qué hace

**Servidor**

- **Ficha** (`GET /api/funnel/:id`, `services/funnelDetail.service.ts`, `mappers/funnelDetail.mapper.ts`, `types/funnelDetail.types.ts`) suma, solo si la persona tiene una solicitud de prospecto:
  - el id de la solicitud, que se necesita para confirmar;
  - si se puede confirmar, porque está `POR_CONFIRMAR` (`PROSPECT_AWAITING_CONFIRMATION`);
  - el nombre completo;
  - las fotos del negocio y el comprobante de domicilio, en la **misma forma** que ya manda `GET /api/prospects` (reusar su mapper o DTO; no armar otro);
  - las marcas (`flags`).
- **Confirmar:** se reusa `POST /api/prospects/:id/confirm` tal cual (`confirmProspectVisitAndNotify`). No hay ruta nueva para confirmar.
- **Movimiento manual a "Cita agendada"** (`isAllowedManualMove` / ruta de mover del embudo): el servidor **rechaza** mover a mano a `CITA_AGENDADA`, con un `DomainError` 409 y un mensaje seguro (texto en el inventario; sugerencia: "Para agendar la cita usa 'Confirmar cita' y elige el día"). Esa etapa solo se alcanza confirmando la cita. `allowedManualMoves` deja de ofrecerla. Así no queda un camino silencioso, aunque alguien llame la API directo.
  - Cambia una regla de spec-14 (el panel podía mover a cualquier etapa hacia adelante). El inventario lista los tests que fijaban eso.

**Panel**

- **Ficha del embudo:** sección nueva con nombre completo, fotos y comprobante, y las marcas.
  - Se reusan `ProspectFiles.tsx`, `AuthedMedia` y `flagsLabel` de `lib/prospect.ts`, con el estilo del embudo (Tailwind `tw:`).
  - Si hace falta mover un componente de `components/prospects/` a un lugar compartido, el inventario lo propone; no se copia.
- **"Confirmar cita"** en la ficha cuando se puede confirmar. Abre una ventana con el día, reusando la lógica de `useVisitConfirmation.ts` y `ConfirmVisitForm.tsx`: el mismo día mínimo, los mismos mensajes de error y el aviso de 24 h (`WINDOW_CLOSED_TEXT`). Si el diseño de la ventana cambia al estilo del embudo, la lógica (hook y lib) **no** se duplica.
- **Arrastrar a "Cita agendada"** (`useFunnelDrag.ts` / `useFunnelMove.ts`): si se puede confirmar, abre esa misma ventana; al confirmar, el tablero se recarga. Si no se puede confirmar (no tiene solicitud `POR_CONFIRMAR`), no se mueve y sale el mensaje del servidor.
- La pantalla "Solicitudes por confirmar" **se queda** igual en este paso.

## Librerías evaluadas (Arquitecto, 2026-12-09)

- Se reusan el formulario, el hook y la ruta que ya existen. Nada nuevo.
- Conclusión: ninguna librería nueva.

## Reglas (recordatorio)

- Types solo en `types/`.
- `*Input` en toda función nueva o tocada; sin `any`, `as` ni `interface`; TSDoc; límites en los archivos de límites.
- Archivo tocado = corregido completo.
- Nada de PII en logs: ni nombre, ni teléfono, ni fotos.
- Sin `dangerouslySetInnerHTML`.
- Las rutas que cambian siguen con `requireAuth`.
- Tests del servidor, con esperados literales:
  - la ficha manda los campos nuevos solo con solicitud;
  - mover a mano a `CITA_AGENDADA` da 409 y no cambia nada;
  - `allowedManualMoves` ya no ofrece `CITA_AGENDADA`;
  - confirmar sigue igual.
- Panel: sin tests automáticos. Verificación con tsc, lint y build.

## Prueba manual de WD

1. Abrir en el embudo a alguien en "Solicitud completa": deben verse su nombre completo, fotos, comprobante y marcas.
2. "Confirmar cita" → elegir el día → al cliente le llega "✅ Tu visita está confirmada para el …" y la tarjeta pasa a "Cita agendada".
3. Arrastrar otra tarjeta de "Solicitud completa" a "Cita agendada": se abre la ventana del día. Si se cierra sin confirmar, la tarjeta no se mueve.
4. "Solicitudes por confirmar" sigue funcionando igual.

## Decisiones del inventario (Arquitecto, 2026-12-09)

- **(a)** Una sola lectura de `Prospect`: se amplía la proyección que ya existe. Los types `Lean` de respuestas y de solicitud son `Pick` separados del mismo `ProspectLean`.
- **La solicitud en la ficha:** `application` sale si existe `Prospect`, con `canConfirm` (`true` solo en `POR_CONFIRMAR`), y en `null` si no hay. Su forma se deriva de `PendingProspectDto` (`Pick` + `canConfirm`), con `toProspectFileDto` y `toIsoOrNull` exportados de `prospectPanel.mapper.ts`.
- **(c) Estilo: opción A.** `ProspectFiles.tsx` y `ConfirmVisitForm.tsx` pasan a Tailwind `tw:`, con el estilo del embudo. "Solicitudes por confirmar" cambia de aspecto, pero funciona igual. Sus props se estrechan a `Pick` de lo que usan. **Se quedan en `components/prospects/`** en este paso; se mueven en el paso 2.
- **(d) "No se puede confirmar": opción (i).** El diálogo intenta el movimiento y muestra el texto del 409 del servidor, para que el texto viva en un solo lugar.
- **Arrastre:** si la tarjeta ya tiene `CITA_AGENDADA` en `allowedMoves` (los regresos, si WD elige el alcance A de abajo), se mueve normal. Si no, al soltar en "Cita agendada" se abre "Confirmar cita". La etapa sale de su constante.
- **(b) Alcance de la regla y texto del 409:** pendiente de WD.

**WD (2026-12-09): "me parece bien"** a las dos recomendaciones pendientes. Después el Arquitecto le dijo cómo las había entendido y WD no lo corrigió.
- **(b) Alcance: opción A.** Solo se bloquea **avanzar** a `CITA_AGENDADA` desde NUEVO, CALIFICANDO o SOLICITUD_COMPLETA. Los regresos de hoy siguen permitidos: de PERDIDO a la etapa en que estaba, y un paso atrás desde EN_ANALISIS. Esas personas ya tenían su cita confirmada.
- **Texto del 409** (código nuevo `CITA_SOLO_CONFIRMANDO` en `errors/FunnelErrores.ts`): "Para agendar la cita usa 'Confirmar cita' y elige el día."
- **Orden de los chequeos** (Arquitecto, a pregunta de Tests): primero va el 409 de "la etapa ya cambió" (vista vieja), porque la tarjeta que vio el panel ya no es la real, y después la regla de la cita.

## ✅ PASA FINAL (Revisor, 2026-12-09)

- **Rondas:**
  - 1: NO PASA, por B1 (§6: `toFunnelApplicationDto` repetía campos; se resolvió con `toProspectApplicationFields`) y R1 (textos sueltos a `lib/funnelLabels.ts`);
  - 2: PASA.
- **Corrección pedida por el Arquitecto:** cerrar "Confirmar cita" antes de que llegue la ficha ya no la reabre.
- **Pruebas y toolchain:** 3865 tests (antes 3840); servidor y panel en 0.
- **Deploy:** servidor y panel **juntos**; no hay migración.
- **Pendiente:** el paso 2 (quitar "Solicitudes por confirmar" y su código, incluido `ProspectDetails.tsx`).
