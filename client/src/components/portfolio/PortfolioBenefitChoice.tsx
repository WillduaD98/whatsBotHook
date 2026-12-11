// "Beneficio del recordatorio de 2 días" (spec-27, spec-50 E2): las dos opciones fijas tipo radio, sin texto libre,
// con la guardada en el crédito marcada. Elegir otra la guarda; la usan el botón "Recordatorio" y el envío automático.
import React from 'react';
import { PILOTO_REMINDER_BENEFITS } from '../../lib/portfolioReminder';
import type { PortfolioBenefitChoiceProps } from '../../types/portfolio.types';

/** Las 2 opciones del beneficio; mientras se guarda, deshabilitadas. */
export const PortfolioBenefitChoice: React.FC<PortfolioBenefitChoiceProps> = ({ value, disabled, onChoose }) => (
  <fieldset disabled={disabled} className="tw:m-0 tw:flex tw:flex-col tw:gap-2 tw:border-0 tw:p-0">
    <legend className="tw:mb-1 tw:p-0 tw:text-sm tw:font-semibold">Beneficio del recordatorio de 2 días</legend>
    {PILOTO_REMINDER_BENEFITS.map((benefit) => (
      <label key={benefit} className="tw:flex tw:min-h-11 tw:cursor-pointer tw:items-center tw:gap-2 tw:rounded-lg tw:border tw:border-line-strong tw:px-3 tw:text-sm">
        <input
          type="radio"
          name="portfolio-reminder-benefit"
          value={benefit}
          checked={value === benefit}
          onChange={() => onChoose({ benefit })}
        />
        {benefit}
      </label>
    ))}
  </fieldset>
);
