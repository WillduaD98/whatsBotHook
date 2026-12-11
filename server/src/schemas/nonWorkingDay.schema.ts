// Schemas Zod de la frontera de "Días inhábiles" de la Cartera (spec-50 E1, §17): el año que pide la lista y el día
// que se agrega (body) o se quita (ruta). Solo pasan los campos listados (whitelist, §23); el actor sale del token.
import { z } from "zod";
import { NON_WORKING_DAYS_MAX_YEAR, NON_WORKING_DAYS_MIN_YEAR } from "../shared/limits.constants.js";

/** Consulta de la lista: el año (opcional; sin él, el de hoy), entero entre los topes. Otra llave → 400. */
export const nonWorkingDaysQuerySchema = z.strictObject({
  year: z.coerce.number().int().min(NON_WORKING_DAYS_MIN_YEAR).max(NON_WORKING_DAYS_MAX_YEAR).optional()
});

/**
 * El día "YYYY-MM-DD" que se agrega (body de POST) o se quita (`:day` de DELETE). Otra llave → 400. Que exista lo
 * revisa el mapper.
 */
export const nonWorkingDaySchema = z.strictObject({
  day: z.iso.date()
});
