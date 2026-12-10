// Tablero del embudo: las columnas en una sola fila (scroll horizontal), al alto de la pantalla, cada una con su
// propio scroll vertical (spec-36), y el contexto de arrastre. Mientras se arrastra, una copia de la tarjeta
// (DragOverlay) sigue al puntero por encima de las columnas; al acercarse a un borde, @dnd-kit desplaza el tablero
// solo. Soltar una tarjeta abre "Mover a…" (o "Confirmar cita" en "Cita agendada", spec-31), no la mueve.
import React from 'react';
import { DndContext, DragOverlay } from '@dnd-kit/core';
import type { FunnelBoardProps } from '../../types/funnelBoardProps.types';
import { FunnelCardPreview } from './FunnelCardPreview';
import { FunnelColumn } from './FunnelColumn';
import { useFunnelDrag } from './useFunnelDrag';

/** Las columnas de la pestaña con sus tarjetas. */
export const FunnelBoard: React.FC<FunnelBoardProps> = ({ columns, onOpenDetail, onOpenMove, onOpenAttended, onDropConfirmVisit }) => {
  const drag = useFunnelDrag({ columns, onDrop: onOpenMove, onDropConfirmVisit });

  return (
    <DndContext sensors={drag.sensors} onDragStart={drag.onDragStart} onDragCancel={drag.onDragCancel} onDragEnd={drag.onDragEnd}>
      <div className="tw:flex tw:min-h-80 tw:flex-1 tw:items-stretch tw:gap-4 tw:overflow-x-auto tw:pb-2">
        {columns.map((column) => (
          <FunnelColumn
            key={column.key}
            column={column}
            onOpenDetail={onOpenDetail}
            onOpenMove={onOpenMove}
            onOpenAttended={onOpenAttended}
          />
        ))}
      </div>
      <DragOverlay>{drag.activeCard && <FunnelCardPreview card={drag.activeCard} />}</DragOverlay>
    </DndContext>
  );
};
