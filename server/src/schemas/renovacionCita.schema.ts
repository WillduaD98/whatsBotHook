// Schema de Zod del filtro `?status=` de la lista de citas de renovación del panel (spec-08, decisión WD).
import { z } from "zod";
import { MAX_APPOINTMENT_STATUS_QUERY_LENGTH } from "../shared/limits.constants.js";
import { RENEWAL_APPOINTMENT_STATUS } from "../shared/renovacion.constants.js";

/**
 * `status` del query: ausente o vacío (= todas) o uno de los estados de cita, sin espacios a los lados. Cualquier otra
 * cosa (otro texto, `?status` repetido, un objeto) no pasa.
 */
export const appointmentStatusQuerySchema = z
  .string()
  .max(MAX_APPOINTMENT_STATUS_QUERY_LENGTH)
  .trim()
  .pipe(z.union([z.literal(""), z.enum(RENEWAL_APPOINTMENT_STATUS)]))
  .optional();
