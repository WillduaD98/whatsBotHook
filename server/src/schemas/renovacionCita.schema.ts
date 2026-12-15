// Schemas de Zod de las citas de renovación del panel: el filtro `?status=` de la lista (spec-08, decisión WD) y el
// cambio de estado de una cita (su id en la ruta y el body, spec-55 E3a, con la captura del crédito nuevo, E3b), el
// de su fecha (spec-55 E3c) y la cotización de la captura (spec-55 E3b).
import { z } from "zod";
import { PLAZOS_SEMANAS } from "../shared/clienteCredito.constants.js";
import { CREDIT_NUMBER_MAX_LENGTH, MAX_APPOINTMENT_STATUS_QUERY_LENGTH } from "../shared/limits.constants.js";
import { RENEWAL_APPOINTMENT_STATUS } from "../shared/renovacion.constants.js";
import { objectIdStringSchema } from "./common.schema.js";

/** Parámetros de `PATCH /piloto/citas/:id/status` y `/date`: el id de la cita, válido como id de Mongo. */
export const appointmentParamsSchema = z.strictObject({ id: objectIdStringSchema });

/**
 * El crédito nuevo que se captura al marcar "Renovado" por primera vez (spec-55 E3b): el NumeroCredito tal como lo
 * escribió el operador (de 4 a 10 dígitos lo revisa el mapper, con el texto aprobado), el día del desembolso
 * (`YYYY-MM-DD`; que sea de lunes a viernes es regla nuestra, en el mapper), el monto (mayor que 0 y finito; su tope
 * real es el límite del perfil, que el service revisa antes de escribir) y el plazo (uno de los plazos; que sea de los
 * del cliente también lo revisa el service). Estricto.
 */
export const renewalCaptureSchema = z.strictObject({
  creditNumber: z.string().trim().max(CREDIT_NUMBER_MAX_LENGTH),
  disbursementDay: z.iso.date(),
  amount: z.number().positive().finite(),
  termWeeks: z.literal(PLAZOS_SEMANAS)
});

/**
 * Body del cambio de estado: `status`, uno de los estados de cita (lista blanca, §23 API3), y `capture`, el crédito
 * nuevo que pide entrar a "Renovado" la primera vez (spec-55 E3b). Estricto: otra llave o un estado desconocido no
 * pasan.
 */
export const appointmentStatusBodySchema = z.strictObject({
  status: z.enum(RENEWAL_APPOINTMENT_STATUS),
  capture: renewalCaptureSchema.optional()
});

/**
 * Query de la cotización (`GET /piloto/citas/:id/renewal-quote`, spec-55 E3b): monto, plazo y día del desembolso, como
 * texto de la URL convertido a su tipo, con las mismas reglas que la captura. Estricto.
 */
export const renewalQuoteQuerySchema = z.strictObject({
  amount: z.coerce.number().positive().finite(),
  termWeeks: z.coerce.number().pipe(z.literal(PLAZOS_SEMANAS)),
  disbursementDay: z.iso.date()
});

/**
 * Body de "Reagendar" una cita (`PATCH /piloto/citas/:id/date`, spec-55 E3c): solo `day`, un día ISO sin hora
 * (`YYYY-MM-DD`). Estricto: otra llave no pasa. Que el día no haya pasado es regla nuestra y vive en el service.
 */
export const appointmentDateBodySchema = z.strictObject({ day: z.iso.date() });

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
