// Elección del beneficio de la plantilla del piloto de 2 días antes (spec-27, WD: "que de a elegir las 2 opciones"):
// dos opciones fijas tipo radio, sin texto libre. Hasta elegir una, "Enviar" queda deshabilitado (lo decide el diálogo).
import React from 'react';
import { PILOTO_REMINDER_BENEFITS } from '../../lib/portfolioReminder';
import type { PortfolioDialogProps } from '../../types/portfolio.types';

/** Las 2 opciones del beneficio; la elegida queda marcada en el estado de las acciones. */
export const PortfolioBenefitChoice: React.FC<PortfolioDialogProps> = ({ actions }) => (
  <fieldset className="tw:m-0 tw:flex tw:flex-col tw:gap-2 tw:border-0 tw:p-0">
    <legend className="tw:mb-1 tw:p-0 tw:text-sm tw:font-semibold">¿Qué beneficio puede desbloquear?</legend>
    {PILOTO_REMINDER_BENEFITS.map((benefit) => (
      <label key={benefit} className="tw:flex tw:min-h-11 tw:cursor-pointer tw:items-center tw:gap-2 tw:rounded-lg tw:border tw:border-line-strong tw:px-3 tw:text-sm">
        <input
          type="radio"
          name="portfolio-reminder-benefit"
          value={benefit}
          checked={actions.benefit === benefit}
          onChange={() => actions.chooseBenefit({ benefit })}
        />
        {benefit}
      </label>
    ))}
  </fieldset>
);
