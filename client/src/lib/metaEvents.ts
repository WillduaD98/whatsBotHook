// Textos de los renglones "Meta · …" de la ficha del embudo (spec-17 C1b): el nombre de cada evento en español y la
// frase de su estado (enviado, rechazado con su explicación, pendiente, reintentando o vencido). La explicación de cada
// código la manda el servidor; aquí no se repite la tabla (§6).
import type { MetaEventLabels, MetaEventLineInput } from '../types/metaEvents.types';
import { shortDateTime } from './chatDates';

/** Nombre en español de cada evento a Meta (C2 suma los suyos). Uno desconocido se muestra tal cual. */
const META_EVENT_LABELS: MetaEventLabels = {
  LeadSubmitted: 'Solicitud enviada'
};

/** La frase del estado del evento, sin el prefijo "Meta · {nombre}: ". */
function metaEventStatusText(input: MetaEventLineInput): string {
  const { event } = input;
  switch (event.status) {
    case 'SENT':
      return `✅ Enviado el ${shortDateTime({ date: event.at })}`;
    case 'FAILED':
      return `❌ Rechazado: ${event.errorMeaning ?? 'sin explicación'} (código ${event.errorCode ?? '-'})`;
    case 'EXPIRED':
      return '⌛ No se envió: pasaron más de 7 días';
    case 'PENDING':
      return event.attempts === 0 ? '⏳ Pendiente de enviar' : `⏳ Reintentando (intento ${nextAttempt(input)} de ${event.maxAttempts})`;
  }
}

/** El intento que sigue (los ya hechos + 1), sin pasar del máximo: con 1 fallido, "intento 2 de 5". */
function nextAttempt(input: MetaEventLineInput): number {
  return Math.min(input.event.attempts + 1, input.event.maxAttempts);
}

/**
 * El renglón completo de un evento a Meta en la ficha (textos aprobados por WD en spec-17 C1b), p. ej. "Meta · Solicitud
 * enviada: ✅ Enviado el 8 dic, 10:42".
 */
export function metaEventLine(input: MetaEventLineInput): string {
  const name = META_EVENT_LABELS[input.event.eventName] ?? input.event.eventName;
  return `Meta · ${name}: ${metaEventStatusText(input)}`;
}
