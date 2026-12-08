// Columna "Ficha" de "Detalles del contacto" (spec-14 A5b): encabezado, el recuadro de atención primero (si está en
// atención), "Datos del prospecto" (si fue prospecto), sus eventos a Meta (si llegó por anuncio), su campaña y el
// historial. En el celular, "Atendido" va como
// botón grande al final. Mientras carga, siluetas; si falla, el error.
import React from 'react';
import type { FunnelContactBodyProps, FunnelContactFichaProps } from '../../types/funnelDetail.types';
import { FunnelAttendedButton } from './FunnelAttendedButton';
import { FunnelAttentionBox } from './FunnelAttentionBox';
import { FunnelCampaignChip } from './FunnelCampaignChip';
import { FunnelContactHeader } from './FunnelContactHeader';
import { FunnelDetailSkeleton } from './FunnelDetailSkeleton';
import { FunnelHistory } from './FunnelHistory';
import { FunnelMetaEvents } from './FunnelMetaEvents';
import { FunnelProspectAnswers } from './FunnelProspectAnswers';

/** Lo ya cargado de la ficha, de arriba a abajo en el orden aprobado por WD. */
const FunnelContactBody: React.FC<FunnelContactBodyProps> = ({ detail, onOpenAttended }) => {
  const { card, answers } = detail;
  const { attention } = card;
  return (
    <div className="tw:flex tw:flex-col tw:gap-6">
      <FunnelContactHeader card={card} />
      {attention && <FunnelAttentionBox attention={attention} />}
      {answers && <FunnelProspectAnswers answers={answers} />}
      <FunnelMetaEvents events={detail.metaEvents} />
      {card.campaignKeyword && <FunnelCampaignChip keyword={card.campaignKeyword} />}
      <FunnelHistory history={detail.history} />
      {attention && (
        <div className="tw:flex tw:flex-col tw:md:hidden">
          <FunnelAttendedButton card={{ ...card, attention }} onOpenAttended={onOpenAttended} />
        </div>
      )}
    </div>
  );
};

/** La ficha: el error, las siluetas mientras carga o lo ya cargado. */
export const FunnelLeadDetail: React.FC<FunnelContactFichaProps> = ({ detail, error, onOpenAttended }) => {
  if (error) return <p role="alert" className="tw:m-0 tw:text-danger">{error}</p>;
  if (!detail) return <FunnelDetailSkeleton />;
  return <FunnelContactBody detail={detail} onOpenAttended={onOpenAttended} />;
};
