// Ventana "Capturar crédito nuevo" (spec-55 E3b-3), en lugar de la confirmación la primera vez que una cita pasa a
// "Renovado": el NumeroCredito nuevo dos veces, la fecha de desembolso, el monto y el plazo, la cuota y el primer pago
// que calcula el servidor, y "Guardar y marcar Renovado". Los textos son los aprobados por WD; los rechazos, del servidor.
import React, { useId } from 'react';
import { RENEWAL_CAPTURE_TEXTS, RENEWAL_TERM_WEEKS, renewalQuoteLines, toRenewalTermWeeks } from '../../lib/renewalCapture';
import type { RenewalCaptureDialogProps, RenewalCaptureFieldsProps, RenewalQuoteLinesProps } from '../../types/piloto.types';
import { PortfolioField } from '../portfolio/PortfolioField';
import { Dialog } from '../ui/Dialog';
import { DialogActions } from '../ui/DialogActions';

/** El selector del plazo con los plazos de la lista. */
const TermWeeksField: React.FC<RenewalCaptureFieldsProps> = ({ form, setForm }) => {
  const id = useId();
  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5 tw:text-sm">
      <label htmlFor={id} className="tw:text-muted">{RENEWAL_CAPTURE_TEXTS.termWeeks}</label>
      <select id={id} className="tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-bg tw:px-3 tw:text-base tw:text-ink"
        value={form.termWeeks} onChange={(e) => setForm({ termWeeks: toRenewalTermWeeks({ weeks: Number(e.target.value) }) })}>
        {RENEWAL_TERM_WEEKS.map((weeks) => <option key={weeks} value={weeks}>{weeks}</option>)}
      </select>
    </div>
  );
};

/** Los cinco campos, en el orden aprobado. */
const RenewalCaptureFields: React.FC<RenewalCaptureFieldsProps> = ({ form, setForm }) => (
  <>
    <PortfolioField label={RENEWAL_CAPTURE_TEXTS.creditNumber} type="text" value={form.creditNumber} onChange={({ text }) => setForm({ creditNumber: text })} />
    <PortfolioField label={RENEWAL_CAPTURE_TEXTS.creditNumberConfirmation} type="text" value={form.creditNumberConfirmation}
      onChange={({ text }) => setForm({ creditNumberConfirmation: text })} />
    <PortfolioField label={RENEWAL_CAPTURE_TEXTS.disbursementDay} type="date" value={form.disbursementDay} onChange={({ text }) => setForm({ disbursementDay: text })} />
    <PortfolioField label={RENEWAL_CAPTURE_TEXTS.amount} type="number" value={form.amount} onChange={({ text }) => setForm({ amount: text })} />
    <TermWeeksField form={form} setForm={setForm} />
  </>
);

/** "Cuota semanal" y "Primer pago" cuando llegan; si la cotización falla, su texto. */
const RenewalQuoteLinesView: React.FC<RenewalQuoteLinesProps> = ({ quote }) => {
  const lines = quote.quote ? renewalQuoteLines({ quote: quote.quote }) : null;
  return (
    <>
      {lines && <p className="tw:m-0 tw:text-sm">{lines.weeklyPayment}</p>}
      {lines && <p className="tw:m-0 tw:text-sm">{lines.firstPayment}</p>}
      {quote.error && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{quote.error}</p>}
    </>
  );
};

/** La ventana, abierta solo mientras hay una cita en captura. */
export const RenewalCaptureDialog: React.FC<RenewalCaptureDialogProps> = ({ capture }) => (
  <Dialog open={capture.draft !== null} title={RENEWAL_CAPTURE_TEXTS.title} onClose={capture.close}>
    <div className="tw:flex tw:flex-col tw:gap-4">
      <p className="tw:m-0 tw:text-sm tw:text-muted">{RENEWAL_CAPTURE_TEXTS.note}</p>
      {capture.draft && <RenewalCaptureFields form={capture.draft.form} setForm={capture.setForm} />}
      <RenewalQuoteLinesView quote={capture.quote} />
      {capture.mismatch && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{capture.mismatch}</p>}
      {capture.error && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{capture.error}</p>}
      <DialogActions confirmLabel={RENEWAL_CAPTURE_TEXTS.submit} savingLabel="Guardando…" saving={capture.saving}
        disabled={!capture.canSubmit} onCancel={capture.close} onConfirm={capture.submit} />
    </div>
  </Dialog>
);
