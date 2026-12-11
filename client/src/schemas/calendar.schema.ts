// Schema de Zod de lo que manda el servidor en "Días inhábiles" de la Cartera (spec-50 E1): la lista de un año con
// hoy y cada día inhábil (festivo de ley, bancario o agregado a mano). Su type sale con `z.output` en
// types/calendar.types.ts. Sin topes `.max()`: lo que manda el servidor no se limita (CLAUDE.md §4).
import { z } from 'zod';

/** De dónde sale un día inhábil: festivo de ley, bancario o agregado a mano por WD. */
export const nonWorkingDaySourceSchema = z.enum(['LEY', 'BANCARIO', 'AGREGADO']);

/** Un día inhábil de la lista: "YYYY-MM-DD", su nombre (los agregados no tienen) y de dónde sale. */
export const nonWorkingDaySchema = z.object({
  day: z.iso.date(),
  name: z.string().nullable(),
  source: nonWorkingDaySourceSchema
});

/** La lista de un año, en orden de día, con hoy (antes de hoy no se puede cambiar nada). */
export const nonWorkingDaysSchema = z.object({
  year: z.number().int(),
  today: z.iso.date(),
  days: z.array(nonWorkingDaySchema)
});
