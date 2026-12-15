// Schemas de Zod de lo que manda el servidor a la pantalla del piloto (spec-08): las citas de renovación (DTO de
// cita), la respuesta de "Reagendar" una cita (spec-55 E3c) y la cotización del crédito nuevo al renovar (spec-55
// E3b-3). Sus types salen con `z.output` en types/piloto.types.ts y types/renewalCapture.types.ts.
import { z } from 'zod';
import { RENOVACION_CITA_STATUS } from '../lib/citaStatus';
import { panelNoticeSchema } from './panelNotice.schema';

/**
 * Una cita de renovación como la manda el servidor; `nombre`, `fechaCita` y `capturedCreditNumber` (el crédito nuevo
 * ya capturado, spec-55 E3b-3) pueden no venir.
 */
export const renovacionCitaDtoSchema = z.object({
  id: z.string(),
  waId: z.string(),
  numeroCredito: z.string(),
  nombre: z.string().optional(),
  monto: z.number(),
  plazoSemanas: z.number(),
  cuotaSemanal: z.number(),
  fechaCita: z.string().optional(),
  status: z.enum(RENOVACION_CITA_STATUS),
  capturedCreditNumber: z.string().optional(),
  createdAt: z.string()
});

/** Respuesta de `GET /api/piloto/citas/:id/renewal-quote` (spec-55 E3b-3): la cuota y el día del primer pago. */
export const renewalQuoteSchema = z.object({
  weeklyPayment: z.number(),
  firstPaymentDay: z.string()
});

/** Respuesta de `PATCH /api/piloto/citas/:id/date` (spec-55 E3c): la cita con su día nuevo y el aviso al cliente. */
export const renovacionCitaWithNoticeSchema = renovacionCitaDtoSchema.extend({
  notice: panelNoticeSchema
});

/** Respuesta de `GET /api/piloto/citas`: las citas y cuántas son. */
export const renovacionCitaListSchema = z.object({
  items: z.array(renovacionCitaDtoSchema),
  total: z.number()
});
