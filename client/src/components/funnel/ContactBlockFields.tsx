// Campos del diálogo "Bloquear" / "Desbloquear" (spec-35): al bloquear, los motivos como radios (uno se elige); en los
// dos, la nota interna opcional con su tope de largo. La nota no la ve el cliente ni sale en los logs.
import React from 'react';
import { CONTACT_BLOCK_NOTE_LABEL, CONTACT_BLOCK_REASON_LABELS, CONTACT_BLOCK_REASON_OPTIONS } from '../../lib/contactBlock';
import { radioOptionClass } from '../../lib/funnelContact';
import { CONTACT_BLOCK_NOTE_MAX_LENGTH } from '../../lib/limits';
import type { ContactBlockFieldsProps } from '../../types/contactBlock.types';

/** Radios de motivo (solo al bloquear) y la caja de la nota. */
export const ContactBlockFields: React.FC<ContactBlockFieldsProps> = ({ pending, chooseReason, writeNote }) => (
  <>
    {pending.action === 'block' && (
      <fieldset className="tw:m-0 tw:flex tw:flex-col tw:gap-2 tw:border-0 tw:p-0">
        <legend className="tw:mb-2 tw:text-sm tw:text-muted">Motivo</legend>
        {CONTACT_BLOCK_REASON_OPTIONS.map((reason) => (
          <label key={reason} className={radioOptionClass({ checked: pending.reason === reason })}>
            <input
              type="radio"
              name="contact-block-reason"
              checked={pending.reason === reason}
              onChange={() => chooseReason({ reason })}
              className="tw:accent-accent"
            />
            {CONTACT_BLOCK_REASON_LABELS[reason]}
          </label>
        ))}
      </fieldset>
    )}
    <label className="tw:flex tw:flex-col tw:gap-1.5 tw:text-sm tw:text-muted">
      {CONTACT_BLOCK_NOTE_LABEL}
      <textarea
        value={pending.note}
        maxLength={CONTACT_BLOCK_NOTE_MAX_LENGTH}
        rows={3}
        onChange={(event) => writeNote({ note: event.target.value })}
        className="tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:p-2.5 tw:text-sm tw:text-ink tw:focus-visible:outline-2 tw:focus-visible:outline-accent"
      />
    </label>
  </>
);
