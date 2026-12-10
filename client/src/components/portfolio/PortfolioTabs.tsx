// Pestañas de la Cartera (Vence hoy, Atrasados, Al corriente y Renovaciones, spec-42), cada una con cuántos créditos
// tiene.
import React from 'react';
import { BUTTON_BASE_CLASS } from '../../lib/buttons';
import { PORTFOLIO_TABS } from '../../lib/portfolio';
import type { PortfolioTabsProps } from '../../types/portfolio.types';

/** Una fila de pestañas; la abierta va resaltada con el acento. Sin contadores mientras carga la primera vez. */
export const PortfolioTabs: React.FC<PortfolioTabsProps> = ({ list }) => (
  <div role="tablist" aria-label="Pestañas de la cartera" className="tw:flex tw:flex-wrap tw:gap-2">
    {PORTFOLIO_TABS.map((option) => {
      const selected = option.tab === list.tab;
      return (
        <button
          key={option.tab}
          type="button"
          role="tab"
          aria-selected={selected}
          onClick={() => list.selectTab({ tab: option.tab })}
          className={`${BUTTON_BASE_CLASS} tw:flex tw:h-11 tw:items-center tw:gap-2 tw:rounded-xl tw:border tw:px-4 tw:text-sm tw:font-medium ${
            selected ? 'tw:border-accent tw:bg-stale tw:text-ink' : 'tw:border-line tw:bg-surface tw:text-muted tw:hover:text-ink'
          }`}
        >
          {option.label}
          {list.data && <span className="tw:rounded-full tw:bg-column tw:px-2 tw:py-0.5 tw:text-xs">{list.data.tabCounts[option.tab]}</span>}
        </button>
      );
    })}
  </div>
);
