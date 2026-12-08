// Cobertura en "Ubicación" (spec-14 A5b): la etiqueta con el texto y el color de cada tipo de zona del panel de
// Cobertura (verde, ámbar o rojo, lib/coverage.ts, §6); "Sin dato" si no la tiene.
import React from 'react';
import { kindStyle } from '../../lib/coverage';
import { FUNNEL_COVERAGE_LABEL, FUNNEL_NO_DATA } from '../../lib/funnelContact';
import type { FunnelCoverageChipProps } from '../../types/funnelDetail.types';

/** "Cobertura" y su etiqueta de color, o "Sin dato". */
export const FunnelCoverageChip: React.FC<FunnelCoverageChipProps> = ({ kind }) => {
  const style = kind ? kindStyle({ kind }) : null;
  return (
    <div className="tw:flex tw:items-center tw:justify-between tw:gap-4 tw:text-sm">
      <span className="tw:text-muted">{FUNNEL_COVERAGE_LABEL}</span>
      {style ? (
        <span
          style={{ color: style.color, borderColor: style.color }}
          className="tw:rounded-full tw:border tw:px-3 tw:py-1 tw:text-xs tw:font-semibold"
        >
          {style.label}
        </span>
      ) : (
        <span className="tw:text-muted/60">{FUNNEL_NO_DATA}</span>
      )}
    </div>
  );
};
