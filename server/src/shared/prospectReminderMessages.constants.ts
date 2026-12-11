// Textos de los recordatorios a prospectos atorados (spec-53, aprobados por WD): el primero cambia según el paso en
// que se quedó; el último es igual para todos. Texto libre, sin plantilla (solo dentro de las 24 h).
import type { ProspectReminderTextByStep } from "../types/prospectReminder.types.js";

/** Primero, en las preguntas iniciales (negocio, estado, ciudad, aviso de privacidad, ubicación, monto, plazo). */
const INITIAL_QUESTIONS_REMINDER_TEXT =
  "¿Seguimos con tu solicitud de crédito? 🙌 Te quedaste en una pregunta, contesta cuando puedas y continuamos.";

/** Primero, ya avanzado: qué vende, qué días abre o su nombre. */
const ADVANCED_REMINDER_TEXT = "Ya vas avanzado en tu solicitud 🙌. Contesta la última pregunta y seguimos.";

/** Primero, en las fotos del negocio. */
const PHOTOS_REMINDER_TEXT =
  "Te faltan las fotos de tu negocio para seguir con tu solicitud 📸. Cuando puedas, mándalas por aquí.";

/** Primero, en el comprobante de domicilio. */
const ADDRESS_PROOF_REMINDER_TEXT =
  "Ya casi terminas 🙌. Solo falta tu comprobante de domicilio para completar tu solicitud.";

/**
 * Texto del primer recordatorio por paso. `Record` exhaustivo: un paso nuevo con recordatorio rompe el typecheck hasta
 * que tenga su texto. `RESULT` (después de la calculadora) usa el de preguntas iniciales (decisión del Arquitecto).
 */
export const FIRST_REMINDER_TEXT_BY_STEP: ProspectReminderTextByStep = {
  HAS_BUSINESS: INITIAL_QUESTIONS_REMINDER_TEXT,
  BUSINESS_AGE: INITIAL_QUESTIONS_REMINDER_TEXT,
  MAIN_ACTIVITY: INITIAL_QUESTIONS_REMINDER_TEXT,
  STATE: INITIAL_QUESTIONS_REMINDER_TEXT,
  OTHER_STATE: INITIAL_QUESTIONS_REMINDER_TEXT,
  CITY: INITIAL_QUESTIONS_REMINDER_TEXT,
  OTHER_CITY: INITIAL_QUESTIONS_REMINDER_TEXT,
  PRIVACY: INITIAL_QUESTIONS_REMINDER_TEXT,
  LOCATION: INITIAL_QUESTIONS_REMINDER_TEXT,
  AMOUNT: INITIAL_QUESTIONS_REMINDER_TEXT,
  TERM: INITIAL_QUESTIONS_REMINDER_TEXT,
  RESULT: INITIAL_QUESTIONS_REMINDER_TEXT,
  BUSINESS_DESCRIPTION: ADVANCED_REMINDER_TEXT,
  OPEN_DAYS: ADVANCED_REMINDER_TEXT,
  FULL_NAME: ADVANCED_REMINDER_TEXT,
  PHOTOS: PHOTOS_REMINDER_TEXT,
  ADDRESS_PROOF: ADDRESS_PROOF_REMINDER_TEXT
};

/** Texto del último recordatorio, igual para todos los pasos. */
export const LAST_REMINDER_TEXT =
  "Te escribimos por última vez para recordarte tu solicitud de crédito. Si quieres continuar, contesta aquí y seguimos donde te quedaste 🙌.";
