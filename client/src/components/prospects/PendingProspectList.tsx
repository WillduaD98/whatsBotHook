// Lista de solicitudes por confirmar: una tarjeta por solicitud (datos, archivos y "Cita confirmada").
import React from 'react';
import type { PendingProspectCardProps, PendingProspectListProps } from '../../types/prospect.types';
import { ConfirmVisitForm } from './ConfirmVisitForm';
import { ProspectDetails } from './ProspectDetails';
import { ProspectFiles } from './ProspectFiles';

/** Una solicitud: sus datos, sus archivos y la confirmación de la visita. */
const PendingProspectCard: React.FC<PendingProspectCardProps> = (props) => (
  <div className="stats-section">
    <ProspectDetails prospect={props.prospect} />
    <ProspectFiles prospect={props.prospect} authToken={props.authToken} onUnauthorized={props.onUnauthorized} />
    <ConfirmVisitForm {...props} />
  </div>
);

/** Las solicitudes, las más viejas primero; sin ninguna, un aviso. */
export const PendingProspectList: React.FC<PendingProspectListProps> = ({ list, now, authToken, onUnauthorized }) => {
  if (!list.loading && list.items.length === 0 && !list.error) {
    return <div className="stats-subtitle">No hay solicitudes por confirmar.</div>;
  }
  return (
    <>
      {list.items.map((prospect) => (
        <PendingProspectCard
          key={prospect.id}
          prospect={prospect}
          now={now}
          authToken={authToken}
          onUnauthorized={onUnauthorized}
          onConfirmed={list.reload}
        />
      ))}
    </>
  );
};
