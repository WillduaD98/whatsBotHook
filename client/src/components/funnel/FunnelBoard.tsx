// Tablero del embudo: las columnas en una rejilla que baja de fila cuando no caben (scroll solo vertical; en el
// celular, una debajo de otra) y el contexto de arrastre. Soltar una tarjeta abre "Mover a…" (o "Confirmar cita" en
// "Cita agendada", spec-31), no la mueve.
import React from 'react';
import { DndContext } from '@dnd-kit/core';
import type { FunnelBoardProps } from '../../types/funnel.types';
import { FunnelColumn } from './FunnelColumn';
import { useFunnelDrag } from './useFunnelDrag';

/** Las columnas de la pestaña con sus tarjetas. */
export const FunnelBoard: React.FC<FunnelBoardProps> = ({ columns, onOpenDetail, onOpenMove, onOpenAttended, onDropConfirmVisit }) => {
  const drag = useFunnelDrag({ columns, onDrop: onOpenMove, onDropConfirmVisit });

  return (
    <DndContext sensors={drag.sensors} onDragEnd={drag.onDragEnd}>
      <div className="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(240px,1fr))] tw:items-start tw:gap-4">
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
    </DndContext>
  );
};
