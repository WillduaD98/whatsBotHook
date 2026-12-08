// Pestañas "Ficha" / "Chat" de "Detalles del contacto" en el celular (spec-14 A5b): fijas arriba al bajar; en
// escritorio no salen porque las dos columnas se ven juntas.
import React from 'react';
import { BUTTON_BORDERLESS_CLASS } from '../../lib/buttons';
import { FUNNEL_CONTACT_PANES } from '../../lib/funnelContact';
import type { FunnelContactTabsProps } from '../../types/funnelDetail.types';

/** Dos pestañas; la elegida, resaltada. */
export const FunnelContactTabs: React.FC<FunnelContactTabsProps> = ({ pane, onSelect }) => (
  <div role="tablist" className="tw:sticky tw:top-0 tw:z-10 tw:grid tw:grid-cols-2 tw:gap-1 tw:rounded-xl tw:border tw:border-line tw:bg-column tw:p-1 tw:md:hidden">
    {FUNNEL_CONTACT_PANES.map((option) => {
      const selected = option.pane === pane;
      return (
        <button
          key={option.pane}
          type="button"
          role="tab"
          aria-selected={selected}
          onClick={() => onSelect({ pane: option.pane })}
          className={`${BUTTON_BORDERLESS_CLASS} tw:min-h-11 tw:rounded-lg tw:text-sm tw:font-semibold tw:focus-visible:outline-2 tw:focus-visible:outline-accent ${selected ? 'tw:bg-surface-2 tw:text-ink' : 'tw:bg-transparent tw:text-muted'}`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
