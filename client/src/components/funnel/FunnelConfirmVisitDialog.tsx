// Ventana "Confirmar cita" del embudo (spec-31): la misma confirmación de "Solicitudes por confirmar" (día, aviso de
// 24 horas y mensaje C2 al cliente), dentro del diálogo del embudo. Al soltar en "Cita agendada", mientras se pide la
// solicitud dice "Cargando…"; si no se puede confirmar, sale el texto del servidor. Cerrar no mueve nada.
import React from 'react';
import { cardTitle } from '../../lib/funnelLabels';
import type { FunnelConfirmVisitDialogProps } from '../../types/funnel.types';
import { ConfirmVisitForm } from '../prospects/ConfirmVisitForm';
import { useNow } from '../prospects/useNow';
import { Dialog } from '../ui/Dialog';

/** El día y "Cita confirmada", el texto del servidor si no se puede, o "Cargando…" mientras llega la solicitud. */
export const FunnelConfirmVisitDialog: React.FC<FunnelConfirmVisitDialogProps> = ({ confirmVisit, authToken, onUnauthorized }) => {
  const { pending, error, close, done } = confirmVisit;
  const now = useNow();
  const application = pending?.application ?? null;

  return (
    <Dialog open={pending !== null} title={pending ? `Confirmar cita de ${cardTitle({ card: pending.card })}` : 'Confirmar cita'} onClose={close}>
      {error && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{error}</p>}
      {!error && !application && pending && <p className="tw:m-0 tw:text-sm tw:text-muted">Cargando…</p>}
      {application && (
        <ConfirmVisitForm key={application.id} prospect={application} now={now} authToken={authToken} onUnauthorized={onUnauthorized} onConfirmed={done} />
      )}
    </Dialog>
  );
};
