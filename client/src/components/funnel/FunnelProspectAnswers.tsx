// "Datos del prospecto" en la ficha (spec-14 A5b): lo que contestó, para no leer todo el chat. El crédito como lista
// tipo recibo (A6a), "Ubicación" (estado, ciudad y la cobertura) y "Negocio" (sus 5 datos). Solo sale si fue prospecto.
import React from 'react';
import { MapPin, Store } from 'lucide-react';
import { businessRows, FUNNEL_ANSWERS_TITLE, FUNNEL_SECTION_TITLES, loanRows, locationRows } from '../../lib/funnelContact';
import type { FunnelProspectAnswersProps } from '../../types/funnelDetail.types';
import { FunnelAnswerRows } from './FunnelAnswerRows';
import { FunnelCoverageChip } from './FunnelCoverageChip';
import { FunnelInfoSection } from './FunnelInfoSection';
import { FunnelLoanReceipt } from './FunnelLoanReceipt';

/** Título del bloque, el recibo del crédito y las dos secciones. */
export const FunnelProspectAnswers: React.FC<FunnelProspectAnswersProps> = ({ answers }) => (
  <section aria-label={FUNNEL_ANSWERS_TITLE} className="tw:flex tw:flex-col tw:gap-5">
    <h3 className="tw:m-0 tw:text-sm tw:font-semibold tw:text-ink">{FUNNEL_ANSWERS_TITLE}</h3>
    <FunnelLoanReceipt rows={loanRows({ answers })} />
    <FunnelInfoSection icon={MapPin} title={FUNNEL_SECTION_TITLES.location}>
      <FunnelAnswerRows rows={locationRows({ answers })} />
      <FunnelCoverageChip kind={answers.coverageKind} />
    </FunnelInfoSection>
    <FunnelInfoSection icon={Store} title={FUNNEL_SECTION_TITLES.business}>
      <FunnelAnswerRows rows={businessRows({ answers })} />
    </FunnelInfoSection>
  </section>
);
