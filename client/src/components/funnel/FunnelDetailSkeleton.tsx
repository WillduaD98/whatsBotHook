// Ficha mientras carga (spec-14 A5b): siluetas grises con la forma del encabezado, los cuadros y las secciones.
import React from 'react';

/** Bloques grises que laten; para el lector de pantalla, "Cargando…". */
export const FunnelDetailSkeleton: React.FC = () => (
  <div aria-busy="true" className="tw:flex tw:animate-pulse tw:flex-col tw:gap-5">
    <span className="tw:sr-only">Cargando…</span>
    <div className="tw:flex tw:items-center tw:gap-4">
      <div className="tw:size-14 tw:rounded-full tw:bg-surface-2" />
      <div className="tw:flex tw:flex-1 tw:flex-col tw:gap-2">
        <div className="tw:h-5 tw:w-1/2 tw:rounded tw:bg-surface-2" />
        <div className="tw:h-4 tw:w-1/3 tw:rounded tw:bg-surface-2" />
      </div>
    </div>
    <div className="tw:grid tw:grid-cols-3 tw:gap-2">
      <div className="tw:h-16 tw:rounded-xl tw:bg-surface-2" />
      <div className="tw:h-16 tw:rounded-xl tw:bg-surface-2" />
      <div className="tw:h-16 tw:rounded-xl tw:bg-surface-2" />
    </div>
    <div className="tw:h-28 tw:rounded-xl tw:bg-surface-2" />
    <div className="tw:h-40 tw:rounded-xl tw:bg-surface-2" />
  </div>
);
