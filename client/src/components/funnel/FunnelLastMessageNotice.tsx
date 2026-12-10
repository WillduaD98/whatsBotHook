// Aviso de quién mandó el último mensaje en la tarjeta del embudo (spec-30): el cliente espera respuesta (rojo) o
// nosotros llevamos más de 24 h sin respuesta del cliente (gris). Solo en "Solicitud completa" y "Cita agendada" (el
// servidor manda `null` en las demás). Usa la misma etiqueta que el estado de atención. Todo es texto de React (§24).
import React from 'react';
import { FUNNEL_TAG_CLASS, lastMessageNotice } from '../../lib/funnelLabels';
import type { FunnelLastMessageNoticeProps } from '../../types/funnelBoardProps.types';

/** La etiqueta del aviso; nada si no hay aviso. */
export const FunnelLastMessageNotice: React.FC<FunnelLastMessageNoticeProps> = ({ lastMessage }) => {
  const notice = lastMessageNotice({ lastMessage, now: new Date() });
  if (!notice) return null;
  return <span className={`tw:w-fit tw:max-w-full ${FUNNEL_TAG_CLASS} ${notice.toneClass}`}>{notice.text}</span>;
};
