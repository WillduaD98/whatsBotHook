// "Campaña:" en la ficha (spec-14 A5b): la frase de la última campaña con que llegó, como etiqueta.
import React from 'react';
import { Megaphone } from 'lucide-react';
import { FUNNEL_CAMPAIGN_LABEL } from '../../lib/funnelContact';
import type { FunnelCampaignChipProps } from '../../types/funnelDetail.types';

/** "Campaña:" y la frase en una etiqueta (cortada si es muy larga; completa al pasar el mouse). */
export const FunnelCampaignChip: React.FC<FunnelCampaignChipProps> = ({ keyword }) => (
  <div className="tw:flex tw:min-w-0 tw:items-center tw:gap-2 tw:text-sm">
    <span className="tw:shrink-0 tw:text-muted">{FUNNEL_CAMPAIGN_LABEL}</span>
    <span
      title={keyword}
      className="tw:flex tw:min-w-0 tw:items-center tw:gap-1 tw:rounded-full tw:border tw:border-line tw:bg-column tw:px-3 tw:py-1 tw:text-accent-light"
    >
      <Megaphone size={14} aria-hidden="true" className="tw:shrink-0" />
      <span className="tw:truncate">{keyword}</span>
    </span>
  </div>
);
