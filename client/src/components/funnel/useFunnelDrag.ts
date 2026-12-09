// Arrastre de tarjetas entre columnas (spec-14, @dnd-kit/core): con el puntero (empieza tras moverlo unos píxeles,
// para que un clic siga siendo clic) o con el teclado. Soltar no mueve nada: abre el mismo "Mover a…" ya con la etapa
// o, en "Cita agendada" cuando solo se llega confirmando, la ventana "Confirmar cita" (spec-31).
import { useCallback } from 'react';
import { KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { toDropConfirmVisit, toDropMove } from '../../lib/funnel';
import { FUNNEL_DRAG_ACTIVATION_DISTANCE_PX } from '../../lib/limits';
import type { FunnelDragHookInput, FunnelDragState } from '../../types/funnel.types';

/**
 * Sensores del tablero y qué hacer al soltar: si la columna es una etapa permitida, `onDrop` con la tarjeta y la
 * etapa; si es "Cita agendada" y solo se llega confirmando, `onDropConfirmVisit` con la tarjeta.
 */
export function useFunnelDrag(input: FunnelDragHookInput): FunnelDragState {
  const { columns, onDrop, onDropConfirmVisit } = input;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: FUNNEL_DRAG_ACTIVATION_DISTANCE_PX } }),
    useSensor(KeyboardSensor)
  );

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      const dropped = { activeId: event.active.id, overId: event.over?.id ?? null, columns };
      const move = toDropMove(dropped);
      if (move) {
        onDrop(move);
        return;
      }
      const confirm = toDropConfirmVisit(dropped);
      if (confirm) onDropConfirmVisit(confirm);
    },
    [columns, onDrop, onDropConfirmVisit]
  );

  return { sensors, onDragEnd };
}
