// Arrastre de tarjetas entre columnas (spec-14, @dnd-kit/core): con el puntero (empieza tras moverlo unos píxeles,
// para que un clic siga siendo clic) o con el teclado. Soltar no mueve nada: abre el mismo "Mover a…" ya con la etapa
// o, en "Cita agendada" cuando solo se llega confirmando, la ventana "Confirmar cita" (spec-31). Desde spec-36 cada
// columna tiene su propio scroll, así que mientras se arrastra se guarda la tarjeta para que su copia (DragOverlay)
// siga al puntero por encima de las columnas sin quedar recortada.
import { useCallback, useState } from 'react';
import { KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { draggedCard, toDropConfirmVisit, toDropMove } from '../../lib/funnel';
import { FUNNEL_DRAG_ACTIVATION_DISTANCE_PX } from '../../lib/limits';
import type { FunnelCardDto, FunnelDragHookInput, FunnelDragState } from '../../types/funnel.types';

/**
 * Sensores del tablero, la tarjeta en arrastre y qué hacer al soltar: si la columna es una etapa permitida, `onDrop`
 * con la tarjeta y la etapa; si es "Cita agendada" y solo se llega confirmando, `onDropConfirmVisit` con la tarjeta.
 */
export function useFunnelDrag(input: FunnelDragHookInput): FunnelDragState {
  const { columns, onDrop, onDropConfirmVisit } = input;
  const [activeCard, setActiveCard] = useState<FunnelCardDto | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: FUNNEL_DRAG_ACTIVATION_DISTANCE_PX } }),
    useSensor(KeyboardSensor)
  );

  const onDragStart = useCallback(
    (event: DragStartEvent) => setActiveCard(draggedCard({ activeId: event.active.id, columns }) ?? null),
    [columns]
  );
  const onDragCancel = useCallback(() => setActiveCard(null), []);

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveCard(null);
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

  return { sensors, activeCard, onDragStart, onDragCancel, onDragEnd };
}
