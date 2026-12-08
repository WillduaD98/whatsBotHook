// Recuadro de atención personalizada en la ficha (spec-14 A5b): va primero si la persona está en atención. Su estado
// con color (azul "En espera", gris "Escribiendo…", rojo "Sin contestar"), cuánto lleva esperando, sus mensajes sin
// responder (A6b) y el resumen (A6c): "Pidió" con el motivo completo y "Después escribió" con los mensajes sin
// responder, para no leer todo el chat. Texto del cliente: se pinta como texto de React (§24).
import React from 'react';
import { Hourglass } from 'lucide-react';
import { FUNNEL_ATTENTION_TONES } from '../../lib/funnelContact';
import { FUNNEL_ATTENTION_STATUS_LABELS, FUNNEL_ATTENTION_SUMMARY_TITLES, waitingLabel } from '../../lib/funnelLabels';
import type { FunnelAttentionBoxProps } from '../../types/funnelDetail.types';
import { FunnelPendingInfo } from './FunnelPendingInfo';
import { FunnelPendingMessages } from './FunnelPendingMessages';

/** Título pequeño de cada parte del resumen. */
const SUMMARY_TITLE = 'tw:m-0 tw:text-xs tw:font-semibold tw:uppercase tw:tracking-wide tw:text-muted';

/** Estado y espera arriba; luego los pendientes; abajo lo que pidió y lo que escribió después (cada uno si existe). */
export const FunnelAttentionBox: React.FC<FunnelAttentionBoxProps> = ({ attention }) => {
  const messages = attention.pending?.messages ?? [];
  return (
    <section
      aria-label={FUNNEL_ATTENTION_STATUS_LABELS[attention.status]}
      className={`tw:flex tw:flex-col tw:gap-2 tw:rounded-xl tw:border tw:border-l-4 tw:bg-surface tw:p-4 ${FUNNEL_ATTENTION_TONES[attention.status]}`}
    >
      <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2 tw:text-sm">
        <span className="tw:font-semibold">{FUNNEL_ATTENTION_STATUS_LABELS[attention.status]}</span>
        <span className="tw:flex tw:items-center tw:gap-1 tw:text-muted">
          <Hourglass size={14} aria-hidden="true" />
          {waitingLabel({ waitingSince: attention.waitingSince, now: new Date() })}
        </span>
      </div>
      <FunnelPendingInfo pending={attention.pending} size="box" />
      {attention.reason && (
        <>
          <h4 className={`tw:mt-2 ${SUMMARY_TITLE}`}>{FUNNEL_ATTENTION_SUMMARY_TITLES.asked}</h4>
          <p className="tw:m-0 tw:whitespace-pre-line tw:text-sm tw:text-ink">{attention.reason}</p>
        </>
      )}
      {messages.length > 0 && (
        <>
          <h4 className={`tw:mt-2 ${SUMMARY_TITLE}`}>{FUNNEL_ATTENTION_SUMMARY_TITLES.wroteAfter}</h4>
          <FunnelPendingMessages messages={messages} />
        </>
      )}
    </section>
  );
};
