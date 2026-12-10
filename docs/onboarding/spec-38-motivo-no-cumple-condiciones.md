# spec-38 — Motivo de perdido "No cumplió condiciones"

**Estado:** aprobado por WD (2026-12-10: "sí, me sirve ese nombre"). OK DE EDICIÓN el 2026-12-10, en la misma tanda que spec-36 (WD: "vamos con el punto 2…").

## Por qué

WD (2026-12-10): "necesito uno que haya pasado la solicitud pero se le rechazó, no cumplía condiciones (no por buró, ya que el producto diario no checa buró)".

## Qué se agrega

1. **Un motivo de perdido nuevo, `NO_CUMPLE_CONDICIONES`, con la etiqueta "No cumplió condiciones".** Va en `FUNNEL_PANEL_LOST_REASONS`: lo pone el equipo desde "Mover a…", igual que "Rechazado en Buró", "Desistió" y "No contesta".
2. **Su columna en Perdido,** como los demás motivos.
3. **Nada más cambia:**
   - "Rechazado en Buró" se queda para el producto que sí revisa buró;
   - no se manda mensaje al cliente;
   - no se manda evento a Meta (en spec-17, Perdido no manda nada).

## Reglas

- La lista sale de la constante: servidor `shared/funnel.constants.ts`; panel `schemas/funnel.schema.ts` y `lib/funnelLabels.ts`. Si el panel repite la lista a mano, se corrige para que no se duplique.
- Archivo tocado = corregido completo. `lib/funnelLabels.ts` está cerca de las 300 líneas: si las pasa, se parte.
- **Tests:** "Mover a…" con el motivo nuevo → Perdido con ese motivo y `stageBeforeLost`. Las columnas de Perdido suben de 9 a 10.

## Librerías evaluadas (Arquitecto, 2026-12-10)

Ninguna: es un valor nuevo en una lista que ya existe.

## Prueba manual de WD

En una tarjeta en "Solicitud completa" (o cualquier etapa), "Mover a…" → Perdido → "No cumplió condiciones". La tarjeta queda en la columna "No cumplió condiciones" de Perdido.

## Bordes (Arquitecto, 2026-12-10)

1. **Orden:** va justo después de "Rechazado en Buró", porque los dos son rechazos. La constante queda `["RECHAZADO_BURO", "NO_CUMPLE_CONDICIONES", "DESISTIO", "NO_CONTESTA"]` y las columnas siguen ese orden.
2. **Si vuelve a escribir,** el bot **no** lo regresa a CALIFICANDO, igual que los demás motivos del panel ("igual que Rechazado en Buró").
3. **Limpieza de 30 días (spec-34):** se purga igual que RECHAZADO_BURO, según la etapa de la que venía. No hay regla nueva.
