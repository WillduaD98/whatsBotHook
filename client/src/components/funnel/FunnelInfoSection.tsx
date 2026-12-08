// Sección de la ficha con ícono y subtítulo ("Ubicación", "Negocio", "Historial", spec-14 A5b): el mismo marco para
// todas (§6).
import React from 'react';
import type { FunnelInfoSectionProps } from '../../types/funnelDetail.types';

/** Subtítulo pequeño en mayúsculas con su ícono; debajo, el contenido. */
export const FunnelInfoSection: React.FC<FunnelInfoSectionProps> = ({ icon: Icon, title, children }) => (
  <section className="tw:flex tw:flex-col tw:gap-3">
    <h3 className="tw:m-0 tw:flex tw:items-center tw:gap-2 tw:text-xs tw:font-semibold tw:uppercase tw:tracking-wide tw:text-muted">
      <Icon size={14} aria-hidden="true" />
      {title}
    </h3>
    {children}
  </section>
);
