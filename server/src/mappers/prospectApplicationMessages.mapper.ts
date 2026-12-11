// Mensajes de la parte 2 del bot de prospectos que llevan datos (spec-12): cuántas fotos lleva (F-faltan), la
// solicitud recibida con su nombre (C1, o C1-finde con el próximo día hábil), la visita confirmada con el día (C2) y
// el aviso de "Reagendar" con el día nuevo (spec-45).
// Puro (la hora entra como dato): los textos fijos vienen de shared/prospectApplicationMessages.constants.ts.
import { PROSPECT_PHOTO_COUNT } from "../shared/limits.constants.js";
import type { NowInput } from "../types/date.types.js";
import {
  PHOTOS_MISSING_PREFIX,
  PHOTOS_MISSING_SUFFIX,
  PHOTOS_NOTICE_MISSING_PREFIX,
  PHOTOS_NOTICE_PREFIX,
  SUBMITTED_GREETING_PREFIX,
  SUBMITTED_NON_WORKING_DAY_PREFIX,
  SUBMITTED_NON_WORKING_DAY_SUFFIX,
  SUBMITTED_WEEKDAY_TEXT,
  VISIT_CONFIRMED_PREFIX,
  VISIT_CONFIRMED_SUFFIX,
  VISIT_RESCHEDULED_PREFIX
} from "../shared/prospectApplicationMessages.constants.js";
import type {
  PhotosMissingTextInput,
  PhotosNoticeTextInput,
  SubmittedTextInput,
  VisitConfirmedTextInput
} from "../types/prospectApplication.types.js";
import { formatSpanishDay, isBusinessDayInMexico, nextBusinessDayInMexico, todayInMexico } from "../utils/fecha.js";
import { splitWords } from "../utils/normalize.js";

/** Aviso del barrido de fotos (spec-20): "Recibí 2 de 3 fotos. Te falta 1 foto." / "… Te falta 2 fotos.". */
export function buildPhotosNoticeText(input: PhotosNoticeTextInput): string {
  const missing = PROSPECT_PHOTO_COUNT - input.received;
  const missingText = missing === 1 ? "1 foto" : `${missing} fotos`;
  return `${PHOTOS_NOTICE_PREFIX} ${input.received} de ${PROSPECT_PHOTO_COUNT} fotos. ${PHOTOS_NOTICE_MISSING_PREFIX} ${missingText}.`;
}

/** F-faltan: "Llevamos 1 de 3 fotos 📸. Mándanos las que faltan para seguir." */
export function buildPhotosMissingText(input: PhotosMissingTextInput): string {
  return `${PHOTOS_MISSING_PREFIX} ${input.received} de ${PROSPECT_PHOTO_COUNT} ${PHOTOS_MISSING_SUFFIX}`;
}

/**
 * Para C1-finde: si hoy es día no hábil en México (fin de semana o festivo), el próximo día hábil escrito en español
 * ("lunes 7 de diciembre"); en día hábil, `null` (va el C1 normal).
 */
export function nextBusinessDayTextIfClosed(input: NowInput): string | null {
  if (isBusinessDayInMexico({ day: todayInMexico(input) })) return null;
  return formatSpanishDay({ day: nextBusinessDayInMexico(input) });
}

/**
 * C1: "✅ ¡Gracias, Ana! Recibimos tu solicitud…". Si se manda en un día no hábil (`nextBusinessDayText` no es
 * `null`), va C1-finde con el próximo día hábil. Se saluda con el primer nombre de lo que escribió en D1.
 */
export function buildSubmittedText(input: SubmittedTextInput): string {
  const { fullName, nextBusinessDayText } = input;
  const [firstName = ""] = splitWords({ text: fullName });
  const body =
    nextBusinessDayText === null
      ? SUBMITTED_WEEKDAY_TEXT
      : `${SUBMITTED_NON_WORKING_DAY_PREFIX} *${nextBusinessDayText}* ${SUBMITTED_NON_WORKING_DAY_SUFFIX}`;
  return `${SUBMITTED_GREETING_PREFIX} ${firstName}! ${body}`;
}

/** C2: "✅ Tu visita está confirmada para el *jueves 10 de diciembre*. Te visitaremos en tu negocio ese día." */
export function buildVisitConfirmedText(input: VisitConfirmedTextInput): string {
  return `${VISIT_CONFIRMED_PREFIX} *${input.visitDayText}*. ${VISIT_CONFIRMED_SUFFIX}`;
}

/** Aviso de "Reagendar" (spec-45): "📅 Cambiamos tu visita para el *jueves 10 de diciembre*. Te visitaremos en …". */
export function buildVisitRescheduledText(input: VisitConfirmedTextInput): string {
  return `${VISIT_RESCHEDULED_PREFIX} *${input.visitDayText}*. ${VISIT_CONFIRMED_SUFFIX}`;
}
