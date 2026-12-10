// Textos de los renglones "Meta · …" de la ficha del embudo (spec-17 C1b): el nombre de cada evento en español y la
// frase de su estado (enviado, rechazado con su explicación, pendiente, reintentando, vencido o cancelado por bloqueo,
// spec-35) y, debajo de un rechazo,
// el "Detalle de Meta" (spec-29). La explicación de cada código la manda el servidor; aquí no se repite la tabla (§6).
import type { MetaEventLabels, MetaEventLineInput } from '../types/metaEvents.types';
import { shortDateTime } from './chatDates';

/** Nombre en español de cada evento a Meta (C2 suma los suyos). Uno desconocido se muestra tal cual. */
const META_EVENT_LABELS: MetaEventLabels = {
  LeadSubmitted: 'Solicitud enviada'
};

/** Etiqueta del renglón con el texto que mandó Meta en un rechazo (spec-29). */
const META_DETAIL_LABEL = 'Detalle de Meta';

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
    case 'CANCELLED':
      return '🚫 No se envió: el contacto está bloqueado';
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

/**
 * El renglón de debajo de un rechazo (spec-29), solo en `FAILED`: "Detalle de Meta: <texto>" más " (subcódigo N)" si
 * hay; con subcódigo sin texto, "Detalle de Meta: subcódigo N"; sin ninguno (u otro estado), `null` y no se pinta.
 */
export function metaEventDetailLine(input: MetaEventLineInput): string | null {
  const { event } = input;
  if (event.status !== 'FAILED') return null;
  const subcode = event.errorSubcode === null ? null : `subcódigo ${event.errorSubcode}`;
  if (event.errorDetail === null) return subcode === null ? null : `${META_DETAIL_LABEL}: ${subcode}`;
  const suffix = subcode === null ? '' : ` (${subcode})`;
  return `${META_DETAIL_LABEL}: ${event.errorDetail}${suffix}`;
}
