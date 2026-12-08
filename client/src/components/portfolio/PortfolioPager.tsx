// Paginador de la Cartera: "Anterior" / "Siguiente" y en qué página va. No se muestra si todo cabe en una página.
import React from 'react';
import { BUTTON_BASE_CLASS } from '../../lib/buttons';
import type { PortfolioPagerProps } from '../../types/portfolio.types';

/** Botón del paginador. */
const PAGER_BUTTON_CLASS = `${BUTTON_BASE_CLASS} tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-4 tw:text-sm tw:text-ink tw:disabled:opacity-50`;

/** Los dos botones con la página en medio. */
export const PortfolioPager: React.FC<PortfolioPagerProps> = ({ list }) => {
  if (!list.data) return null;
  const { page, pageSize, total } = list.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1) return null;
  return (
    <nav aria-label="Páginas de la cartera" className="tw:flex tw:items-center tw:justify-center tw:gap-3 tw:text-sm tw:text-muted">
      <button type="button" disabled={page <= 1} onClick={() => list.selectPage({ page: page - 1 })} className={PAGER_BUTTON_CLASS}>
        Anterior
      </button>
      <span>Página {page} de {pages}</span>
      <button type="button" disabled={page >= pages} onClick={() => list.selectPage({ page: page + 1 })} className={PAGER_BUTTON_CLASS}>
        Siguiente
      </button>
    </nav>
  );
};
