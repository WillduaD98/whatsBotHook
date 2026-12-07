// Arrastre de tarjetas entre columnas (spec-14, @dnd-kit/core): con el puntero (empieza tras moverlo unos píxeles,
// para que un clic siga siendo clic) o con el teclado. Soltar no mueve nada: abre el mismo "Mover a…" ya con la etapa.
import { useCallback } from 'react';
import { KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { toDropMove } from '../../lib/funnel';
import { FUNNEL_DRAG_ACTIVATION_DISTANCE_PX } from '../../lib/limits';
import type { FunnelDragHookInput, FunnelDragState } from '../../types/funnel.types';

/** Sensores del tablero y qué hacer al soltar: si la columna es una etapa permitida, `onDrop` con la tarjeta y la etapa. */
export function useFunnelDrag(input: FunnelDragHookInput): FunnelDragState {
  const { columns, onDrop } = input;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: FUNNEL_DRAG_ACTIVATION_DISTANCE_PX } }),
    useSensor(KeyboardSensor)
  );

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      const drop = toDropMove({ activeId: event.active.id, overId: event.over?.id ?? null, columns });
      if (drop) onDrop(drop);
    },
    [columns, onDrop]
  );

  return { sensors, onDragEnd };
}
