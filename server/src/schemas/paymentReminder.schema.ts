// Schema de Zod del body del recordatorio de pago desde el panel (spec-08). Los datos obligatorios de cada tipo y
// los mensajes 400 son regla nuestra y viven en paymentReminder.mapper.
import { z } from "zod";
import { PAYMENT_REMINDER_KINDS } from "../shared/paymentReminder.constants.js";
import { trimmedTextOrNumberSchema } from "./common.schema.js";

/** Largo máximo de un dato del recordatorio (nombre, fecha, monto, CLABE, referencia). */
const MAX_REMINDER_FIELD_LENGTH = 200;

/** Largo máximo del `tipo` antes de compararlo con los tipos conocidos. */
const MAX_REMINDER_KIND_LENGTH = 20;

/** Un dato del recordatorio: texto o número, sin espacios a los lados. Objeto, lista o nada → `""` (faltante, borde WD). */
const reminderFieldSchema = trimmedTextOrNumberSchema({ maxLength: MAX_REMINDER_FIELD_LENGTH }).catch("");

/**
 * Tipo del recordatorio, sin distinguir mayúsculas ni espacios. Ausente, vacío, desconocido o que no es texto →
 * `undefined` (400 "Unknown reminder type", borde WD: ya no se manda "antes" en silencio).
 */
const reminderKindSchema = z
  .string()
  .max(MAX_REMINDER_KIND_LENGTH)
  .trim()
  .toLowerCase()
  .pipe(z.enum(PAYMENT_REMINDER_KINDS))
  .optional()
  .catch(undefined);

/** Body del POST del recordatorio. */
export const paymentReminderBodySchema = z.object({
  tipo: reminderKindSchema,
  nombre: reminderFieldSchema,
  fecha: reminderFieldSchema,
  monto: reminderFieldSchema,
  clabe: reminderFieldSchema,
  referencia: reminderFieldSchema
});
