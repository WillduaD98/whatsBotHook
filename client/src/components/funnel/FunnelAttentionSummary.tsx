// Resumen de la solicitud en la tarjeta de atención (spec-14 A6c, maqueta aprobada por WD): "Pidió:" con el motivo en
// 3 líneas y, si hay mensajes sin responder, "Después escribió:" con el más nuevo en 2 líneas y una raya gris a la
// izquierda. La cola vieja sin motivo solo muestra "Después escribió:". Todo es texto del cliente: se pinta como texto
// de React (§24).
import React from 'react';
import { FUNNEL_ATTENTION_SUMMARY_TITLES, pendingMessageText } from '../../lib/funnelLabels';
import type { FunnelAttentionSummaryProps } from '../../types/funnelBoardProps.types';

/** Lo que pidió y, debajo, lo último que escribió sin respuesta (cada uno solo si existe). */
export const FunnelAttentionSummary: React.FC<FunnelAttentionSummaryProps> = ({ attention }) => {
  const last = attention.pending ? pendingMessageText({ message: attention.pending.last }) : null;
  return (
    <>
      {attention.reason && (
        <p title={attention.reason} className="tw:m-0 tw:line-clamp-3 tw:text-[13px] tw:leading-snug tw:text-ink">
          <b className="tw:mr-1 tw:font-medium tw:text-muted">{FUNNEL_ATTENTION_SUMMARY_TITLES.asked}:</b>
          {attention.reason}
        </p>
      )}
      {last && (
        <p title={last} className="tw:m-0 tw:line-clamp-2 tw:border-l-2 tw:border-line-strong tw:pl-2.5 tw:text-[13px] tw:leading-snug tw:text-ink">
          <b className="tw:mr-1 tw:font-medium tw:text-muted">{FUNNEL_ATTENTION_SUMMARY_TITLES.wroteAfter}:</b>
          {last}
        </p>
      )}
    </>
  );
};
