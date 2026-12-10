// Schemas de Zod de lo que manda el servidor a la pantalla "Cartera" (spec-18 B1): la pestaña con su página, los
// conteos de las 3 pestañas, lo pendiente de los atrasados y los comprobantes por revisar (spec-37), y el renglón de
// un crédito tras "Pago físico" o "Actualizar monto". Sus types salen con `z.output` en types/portfolio.types.ts. Sin
// topes `.max()`: lo que manda el servidor no se limita (CLAUDE.md §4).
import { z } from 'zod';
import { PAYMENT_REMINDER_REQUIRED_FIELDS } from '../lib/paymentReminder';
import { PILOTO_REMINDER_TEMPLATES } from '../lib/portfolioReminder';

/** Pestañas de la Cartera: vence hoy, atrasados y al corriente. */
export const portfolioTabSchema = z.enum(['today', 'late', 'current']);

/** Avisos genéricos del recordatorio que elige el servidor por los días de atraso. */
export const portfolioReminderKindSchema = z.enum(['antes', 'hoy', 'atraso', 'atraso2', 'atrasolargo']);

/**
 * Lo que hará "Recordatorio" (spec-27): aún no toca (botón deshabilitado), la plantilla del piloto (y si pide elegir el
 * beneficio) o el aviso genérico de atraso con los datos que manda.
 */
export const portfolioReminderSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('NOT_YET') }),
  z.object({ kind: z.literal('PILOTO'), template: z.enum(PILOTO_REMINDER_TEMPLATES), needsBenefit: z.boolean() }),
  z.object({
    kind: z.literal('GENERIC'),
    reminderKind: portfolioReminderKindSchema,
    template: z.string(),
    fields: z.array(z.enum(PAYMENT_REMINDER_REQUIRED_FIELDS.antes))
  })
]);

/**
 * Un renglón de la Cartera: el crédito, su pago que toca, su estado calculado y lo de sus acciones. La plantilla
 * sugerida trae los datos que manda (los decide el servidor; aquí solo se revisa que sean nombres de dato conocidos).
 */
export const portfolioRowSchema = z.object({
  numeroCredito: z.string(),
  creditName: z.string(),
  waId: z.string().nullable(),
  tab: portfolioTabSchema,
  dueDay: z.string(),
  lateDays: z.number(),
  originalAmount: z.number(),
  currentAmount: z.number().nullable(),
  amountDue: z.number(),
  appliedTotal: z.number(),
  pending: z.number(),
  needsAmountUpdate: z.boolean(),
  proofCount: z.number(),
  proofTotal: z.number(),
  physicalTotal: z.number(),
  pendingProofs: z.number().int().nonnegative(),
  lastAmountChange: z.object({ by: z.string(), at: z.string(), from: z.number(), to: z.number() }).nullable(),
  shortfall: z.object({ dueDay: z.string(), amount: z.number() }).nullable(),
  nextDueDay: z.string(),
  reminder: portfolioReminderSchema
});

/**
 * Respuesta de `GET /api/portfolio`, con los comprobantes por revisar (spec-37): los de la Cartera y los de "Sin
 * crédito ligado" (no dependen de la búsqueda).
 */
export const portfolioPageSchema = z.object({
  tab: portfolioTabSchema,
  items: z.array(portfolioRowSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  tabCounts: z.object({ today: z.number(), late: z.number(), current: z.number() }),
  latePending: z.number(),
  pendingProofsTotal: z.number().int().nonnegative(),
  unlinkedPendingProofs: z.number().int().nonnegative()
});
