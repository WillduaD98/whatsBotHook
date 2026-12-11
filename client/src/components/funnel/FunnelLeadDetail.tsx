// Columna "Ficha" de "Detalles del contacto" (spec-14 A5b): encabezado, el recuadro de atención primero (si está en
// atención), su solicitud con "Confirmar cita" o "Reagendar" (spec-45) y "Datos del prospecto" (si fue prospecto,
// spec-31), sus eventos a Meta (si llegó por anuncio), su campaña, el historial y sus bloqueos (si tuvo, spec-35). En
// el celular, "Atendido" va como botón grande al final. Mientras carga, siluetas; si falla, el error.
import React from 'react';
import type { FunnelContactBodyProps, FunnelContactFichaProps } from '../../types/funnelDetail.types';
import { ContactBlockHistory } from './ContactBlockHistory';
import { FunnelApplicationSection } from './FunnelApplicationSection';
import { FunnelAttendedButton } from './FunnelAttendedButton';
import { FunnelAttentionBox } from './FunnelAttentionBox';
import { FunnelCampaignChip } from './FunnelCampaignChip';
import { FunnelContactHeader } from './FunnelContactHeader';
import { FunnelDetailSkeleton } from './FunnelDetailSkeleton';
import { FunnelHistory } from './FunnelHistory';
import { FunnelMetaEvents } from './FunnelMetaEvents';
import { FunnelProspectAnswers } from './FunnelProspectAnswers';

/** Lo ya cargado de la ficha, de arriba a abajo en el orden aprobado por WD. */
const FunnelContactBody: React.FC<FunnelContactBodyProps> = ({ detail, onOpenAttended, authToken, onUnauthorized, open, openReschedule }) => {
  const { card, answers, application, placed } = detail;
  const { attention } = card;
  return (
    <div className="tw:flex tw:flex-col tw:gap-6">
      <FunnelContactHeader card={card} placed={placed} />
      {attention && <FunnelAttentionBox attention={attention} />}
      {application && (
        <FunnelApplicationSection
          card={card}
          application={application}
          authToken={authToken}
          onUnauthorized={onUnauthorized}
          open={open}
          openReschedule={openReschedule}
        />
      )}
      {answers && <FunnelProspectAnswers answers={answers} />}
      <FunnelMetaEvents events={detail.metaEvents} />
      {card.campaignKeyword && <FunnelCampaignChip keyword={card.campaignKeyword} />}
      <FunnelHistory history={detail.history} />
      <ContactBlockHistory changes={detail.blockHistory} />
      {attention && (
        <div className="tw:flex tw:flex-col tw:md:hidden">
          <FunnelAttendedButton card={{ ...card, attention }} onOpenAttended={onOpenAttended} />
        </div>
      )}
    </div>
  );
};

/** La ficha: el error, las siluetas mientras carga o lo ya cargado. */
export const FunnelLeadDetail: React.FC<FunnelContactFichaProps> = ({ detail, error, ...actions }) => {
  if (error) return <p role="alert" className="tw:m-0 tw:text-danger">{error}</p>;
  if (!detail) return <FunnelDetailSkeleton />;
  return <FunnelContactBody detail={detail} {...actions} />;
};
