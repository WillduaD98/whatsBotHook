// Schema Zod de la frontera de "Recordatorios no enviados" de la Cartera (spec-50 E3, §17): el día que pide el panel.
// Solo pasa la llave listada (whitelist, §23).
import { z } from "zod";

/** Consulta de la lista: el día "YYYY-MM-DD" (opcional; sin él, hoy). Otra llave → 400. Que exista lo revisa el mapper. */
export const notSentRemindersQuerySchema = z.strictObject({
  day: z.iso.date().optional()
});
