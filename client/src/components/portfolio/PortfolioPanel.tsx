// Pantalla "Cartera" (spec-18 B1): el pago que toca de cada crédito activo, por pestaña (Vence hoy, Atrasados, Al
// corriente), con "Pago físico", "Actualizar monto" y "Recordatorio". Solo arma las piezas; el estado vive en los
// hooks de esta carpeta y las llamadas en lib/portfolio. Mismo diseño que el Embudo (Tailwind, `tw:`).
import React from 'react';
import '../../styles/funnel.css';
import { formatPesos } from '../../lib/pilotoPanel';
import type { AdminPanelProps } from '../../types/api.types';
import { PortfolioAmountDialog } from './PortfolioAmountDialog';
import { PortfolioCards } from './PortfolioCards';
import { PortfolioHeader } from './PortfolioHeader';
import { PortfolioPager } from './PortfolioPager';
import { PortfolioPhysicalDialog } from './PortfolioPhysicalDialog';
import { PortfolioReminderDialog } from './PortfolioReminderDialog';
import { PortfolioTable } from './PortfolioTable';
import { PortfolioTabs } from './PortfolioTabs';
import { usePortfolioActions } from './usePortfolioActions';
import { usePortfolioList } from './usePortfolioList';

/** Encabezado, pestañas, lo pendiente de los atrasados, la lista, el paginador y los diálogos. */
export const PortfolioPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const list = usePortfolioList({ authToken, onUnauthorized });
  const actions = usePortfolioActions({ authToken, onUnauthorized, onSaved: () => void list.reload() });
  const rows = list.data?.items ?? [];

  return (
    <div className="stats-panel dark-screen tw:gap-6 tw:bg-bg tw:p-4 tw:font-sans tw:text-ink tw:md:p-8">
      <PortfolioHeader list={list} onBack={() => onNavigate('/')} />
      <PortfolioTabs list={list} />
      {list.data && list.data.tabCounts.late > 0 && (
        <p className="tw:m-0 tw:text-sm tw:text-muted">
          Por cobrar en atrasados: <b className="tw:font-display tw:text-ink">{formatPesos({ monto: list.data.latePending })}</b>
        </p>
      )}
      {list.error && <p className="tw:m-0 tw:text-danger">{list.error}</p>}
      {list.loading && !list.data && <p className="tw:m-0 tw:text-muted">Cargando…</p>}
      {list.data && rows.length === 0 && <p className="tw:m-0 tw:text-muted">No hay créditos en esta pestaña.</p>}
      {rows.length > 0 && (
        <div className="tw:hidden tw:shrink-0 tw:overflow-hidden tw:rounded-2xl tw:bg-column tw:md:block">
          <PortfolioTable rows={rows} actions={actions} />
        </div>
      )}
      <PortfolioCards rows={rows} actions={actions} />
      <PortfolioPager list={list} />
      <PortfolioPhysicalDialog actions={actions} />
      <PortfolioAmountDialog actions={actions} />
      <PortfolioReminderDialog actions={actions} />
    </div>
  );
};
