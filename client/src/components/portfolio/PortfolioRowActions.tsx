// Botones de un renglón de la Cartera: "Comprobantes" (spec-37; ámbar con cuántos hay por revisar), "Actualizar monto"
// (solo atrasados; ámbar si hoy falta), "Pago físico", "Teléfono" (corregirlo, spec-41), "Recordatorios" ("Con
// acuerdo" y el beneficio, spec-50 E2; ámbar si el acuerdo está activo) y "Recordatorio" (si tiene teléfono;
// deshabilitado con aviso si faltan más de 2 días, spec-27). Un crédito liquidado (spec-42) no tiene pago por cobrar:
// no lleva "Pago físico", "Recordatorios" ni "Recordatorio".
// Cada uno abre su diálogo; nada se manda sin confirmar.
import React from 'react';
import { BUTTON_BASE_CLASS, BUTTON_FILLED_CLASS } from '../../lib/buttons';
import { portfolioRowName, reminderLabel } from '../../lib/portfolio';
import type { PortfolioDialogBodyProps, PortfolioRowProps } from '../../types/portfolio.types';

/** Borde y texto de un botón secundario. */
const SECONDARY_CLASS = `${BUTTON_BASE_CLASS} tw:min-h-11 tw:rounded-lg tw:border tw:bg-transparent tw:px-3 tw:text-sm tw:whitespace-nowrap`;

/** Los botones que aplican a ese renglón, en una fila que se acomoda en el celular. */
export const PortfolioRowActions: React.FC<PortfolioRowProps> = ({ row, actions, proofs }) => (
  <div className="tw:flex tw:flex-wrap tw:gap-1.5 tw:md:justify-end">
    <button
      type="button"
      onClick={() => proofs.open({ scope: { kind: 'credit', numeroCredito: row.numeroCredito }, title: `Comprobantes · ${portfolioRowName({ row })}` })}
      className={`${SECONDARY_CLASS} ${row.pendingProofs > 0 ? 'tw:border-warning/50 tw:text-warning' : 'tw:border-line-strong tw:text-ink'}`}
    >
      {row.pendingProofs > 0 ? `Comprobantes (${row.pendingProofs} por revisar)` : 'Comprobantes'}
    </button>
    {row.tab === 'late' && (
      <button
        type="button"
        onClick={() => actions.open({ kind: 'amount', row })}
        className={`${SECONDARY_CLASS} ${row.needsAmountUpdate ? 'tw:border-warning/50 tw:text-warning' : 'tw:border-line-strong tw:text-ink'}`}
      >
        Actualizar monto
      </button>
    )}
    {row.tab !== 'settled' && (
      <button type="button" onClick={() => actions.open({ kind: 'physical', row })} className={`${SECONDARY_CLASS} tw:border-line-strong tw:text-ink`}>
        Pago físico
      </button>
    )}
    <button type="button" onClick={() => actions.open({ kind: 'phone', row })} className={`${SECONDARY_CLASS} tw:border-line-strong tw:text-ink`}>
      Teléfono
    </button>
    {row.tab !== 'settled' && (
      <button
        type="button"
        onClick={() => actions.open({ kind: 'agreement', row })}
        className={`${SECONDARY_CLASS} ${row.reminderPrefs.withAgreement ? 'tw:border-warning/50 tw:text-warning' : 'tw:border-line-strong tw:text-ink'}`}
      >
        Recordatorios
      </button>
    )}
    {row.waId && row.tab !== 'settled' && <PortfolioReminderButton row={row} actions={actions} />}
  </div>
);

/**
 * "Recordatorio": deshabilitado si faltan más de 2 días para el pago (spec-27) o si hoy no es día hábil (spec-50); el
 * aviso visible es la etiqueta del renglón (`reminderLabel`) y va también como `title`. El servidor también lo rechaza.
 */
const PortfolioReminderButton: React.FC<PortfolioDialogBodyProps> = ({ row, actions }) => {
  const blocked = row.reminder.kind === 'NOT_YET' || row.reminder.kind === 'DIA_INHABIL';
  return (
    <button
      type="button"
      disabled={blocked}
      title={blocked ? reminderLabel({ row }) : undefined}
      onClick={() => actions.open({ kind: 'reminder', row })}
      className={`${BUTTON_FILLED_CLASS} tw:min-h-11 tw:rounded-lg tw:bg-accent tw:px-3 tw:text-sm tw:font-semibold tw:text-bg tw:whitespace-nowrap tw:disabled:opacity-50`}
    >
      Recordatorio
    </button>
  );
};
