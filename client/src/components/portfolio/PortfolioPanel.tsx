// Pantalla "Cartera" (spec-18 B1): el pago que toca de cada crédito activo, por pestaña (Vence hoy, Atrasados, Al
// corriente), con "Comprobantes" (spec-37: verlos y revisarlos aquí), "Pago físico", "Actualizar monto" y
// "Recordatorio", y las ventanas "Días inhábiles" (spec-50 E1) y "Recordatorios no enviados" (E3). Solo arma las
// piezas; el estado vive en los hooks de esta carpeta y las llamadas en lib/portfolio, lib/paymentProof, lib/calendar
// y lib/paymentReminderLog. Mismo diseño que el Embudo (Tailwind, `tw:`).
import React, { useCallback } from 'react';
import '../../styles/funnel.css';
import { formatPesos } from '../../lib/pilotoPanel';
import type { AdminPanelProps } from '../../types/api.types';
import { NonWorkingDaysDialog } from './calendar/NonWorkingDaysDialog';
import { useNonWorkingDays } from './calendar/useNonWorkingDays';
import { NotSentRemindersDialog } from './reminders/NotSentRemindersDialog';
import { useNotSentReminders } from './reminders/useNotSentReminders';
import { PortfolioAgreementDialog } from './PortfolioAgreementDialog';
import { PortfolioAmountDialog } from './PortfolioAmountDialog';
import { PortfolioPhoneDialog } from './PortfolioPhoneDialog';
import { PortfolioCards } from './PortfolioCards';
import { PortfolioHeader } from './PortfolioHeader';
import { PortfolioPager } from './PortfolioPager';
import { PortfolioPhysicalDialog } from './PortfolioPhysicalDialog';
import { PortfolioReminderDialog } from './PortfolioReminderDialog';
import { PortfolioTable } from './PortfolioTable';
import { PortfolioTabs } from './PortfolioTabs';
import { PaymentProofsDialog } from './proofs/PaymentProofsDialog';
import { usePaymentProofsDialog } from './proofs/usePaymentProofsDialog';
import { usePortfolioActions } from './usePortfolioActions';
import { usePortfolioList } from './usePortfolioList';

/** Encabezado (con los contadores de comprobantes), pestañas, lo pendiente, la lista, el paginador y los diálogos. */
export const PortfolioPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const list = usePortfolioList({ authToken, onUnauthorized });
  const reload = list.reload;
  const reloadList = useCallback(() => void reload(), [reload]);
  const actions = usePortfolioActions({ authToken, onUnauthorized, onSaved: reloadList });
  const proofs = usePaymentProofsDialog();
  const calendar = useNonWorkingDays({ authToken, onUnauthorized });
  const notSent = useNotSentReminders({ authToken, onUnauthorized });
  const rows = list.data?.items ?? [];

  return (
    <div className="stats-panel dark-screen tw:gap-6 tw:bg-bg tw:p-4 tw:font-sans tw:text-ink tw:md:p-8">
      <PortfolioHeader
        list={list}
        proofs={proofs}
        onOpenCalendar={calendar.show}
        onOpenNotSent={notSent.show}
        onBack={() => onNavigate('/')}
      />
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
          <PortfolioTable rows={rows} actions={actions} proofs={proofs} />
        </div>
      )}
      <PortfolioCards rows={rows} actions={actions} proofs={proofs} />
      <PortfolioPager list={list} />
      <PortfolioPhysicalDialog actions={actions} />
      <PortfolioAmountDialog actions={actions} />
      <PortfolioPhoneDialog actions={actions} />
      <PortfolioAgreementDialog actions={actions} />
      <PortfolioReminderDialog actions={actions} />
      <PaymentProofsDialog proofs={proofs} authToken={authToken} onUnauthorized={onUnauthorized} onReviewed={reloadList} />
      <NonWorkingDaysDialog calendar={calendar} />
      <NotSentRemindersDialog reminders={notSent} />
    </div>
  );
};
