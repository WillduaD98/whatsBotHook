// Aviso del Embudo de la limpieza de prospectos inactivos (spec-34), bajo el encabezado: cuántos se borrarán en los
// próximos días (o se borrarían, si está apagada) y por etapa. Si no cargó o no hay nadie, no se muestra.
import React from 'react';
import { Trash2 } from 'lucide-react';
import { funnelPurgeByStageText, funnelPurgeSummary } from '../../lib/funnelPurge';
import type { FunnelPurgeNoticeProps } from '../../types/funnelPurge.types';

/** Recuadro de aviso con el resumen y el conteo por etapa. */
export const FunnelPurgeNotice: React.FC<FunnelPurgeNoticeProps> = ({ preview }) => {
  if (!preview || preview.total === 0) return null;
  return (
    <div
      role="status"
      className="tw:flex tw:items-start tw:gap-3 tw:rounded-xl tw:border tw:border-warning/40 tw:bg-warning/10 tw:px-4 tw:py-3 tw:text-sm"
    >
      <Trash2 size={18} aria-hidden="true" className="tw:mt-0.5 tw:shrink-0 tw:text-warning" />
      <div>
        <p className="tw:m-0 tw:text-ink">{funnelPurgeSummary({ preview })}</p>
        <p className="tw:m-0 tw:mt-1 tw:text-muted">{funnelPurgeByStageText({ preview })}</p>
      </div>
    </div>
  );
};
