// Schemas de Zod de lo que manda el servidor a la pantalla "Cartera" (spec-18 B1): la pestaña con su página, los
// conteos de las 4 pestañas (con Renovaciones, spec-42), lo pendiente de los atrasados y los comprobantes por revisar
// (spec-37), el último recordatorio (spec-40), el avance y la racha (spec-42) y las preferencias del recordatorio
// (spec-50 E2) de cada renglón, y el renglón de un crédito tras una acción. Sus types salen con `z.output` en
// types/portfolio.types.ts. Sin topes `.max()`: lo que manda el servidor no se limita (CLAUDE.md §4).
import { z } from 'zod';
import { PAYMENT_REMINDER_REQUIRED_FIELDS } from '../lib/paymentReminder';
import { PILOTO_REMINDER_BENEFITS, PILOTO_REMINDER_TEMPLATES } from '../lib/portfolioReminder';
import { deliveryErrorSchema } from './message.schema';

/** Pestañas de la Cartera: vence hoy, atrasados, al corriente y Renovaciones (spec-42, se cruza con las otras). */
export const portfolioTabSchema = z.enum(['today', 'late', 'current', 'renewals']);

/** Pestaña de fecha de un renglón: vence hoy, atrasado, al corriente o liquidado (spec-42: solo en Renovaciones). */
export const portfolioRowTabSchema = z.enum(['today', 'late', 'current', 'settled']);

/**
 * El avance del crédito (spec-42): pagos totales, realizados, restantes y el saldo (`null` si el CSV no lo trajo).
 */
export const portfolioProgressSchema = z.object({
  totalPayments: z.number().int().positive(),
  paymentsMade: z.number().int().nonnegative(),
  remainingPayments: z.number().int().nonnegative(),
  balance: z.number().nonnegative().nullable()
});

/** Avisos genéricos del recordatorio que elige el servidor por los días de atraso. */
export const portfolioReminderKindSchema = z.enum(['antes', 'hoy', 'atraso', 'atraso2', 'atrasolargo']);

/**
 * Las preferencias del recordatorio del crédito (spec-50 E2): "Con acuerdo" (quién y cuándo, ISO; `null` si no) y el
 * beneficio de la plantilla de 2 días antes.
 */
export const reminderPrefsSchema = z.object({
  withAgreement: z.object({ by: z.string(), at: z.string() }).nullable(),
  benefit: z.enum(PILOTO_REMINDER_BENEFITS)
});

/**
 * Lo que hará "Recordatorio" (spec-27, spec-50): hoy no es día hábil o aún no toca (botón deshabilitado), la plantilla
 * del piloto (y si lleva el beneficio guardado) o el aviso genérico de atraso con los datos que manda.
 */
export const portfolioReminderSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('DIA_INHABIL') }),
  z.object({ kind: z.literal('NOT_YET') }),
  z.object({ kind: z.literal('PILOTO'), template: z.enum(PILOTO_REMINDER_TEMPLATES), needsBenefit: z.boolean() }),
  z.object({
    kind: z.literal('GENERIC'),
    reminderKind: portfolioReminderKindSchema,
    template: z.string(),
    fields: z.array(z.enum(PAYMENT_REMINDER_REQUIRED_FIELDS.antes))
  })
]);

/** Estatus de entrega de un recordatorio, como los guarda el servidor (los de Meta). */
export const reminderDeliveryStatusSchema = z.enum(['sent', 'delivered', 'read', 'failed']);

/**
 * El último recordatorio mandado desde la Cartera (spec-40): su estatus (`null` si no tiene), cuándo (ISO) y, si Meta
 * no lo entregó, su code y su título.
 */
export const portfolioLastReminderSchema = z.object({
  status: reminderDeliveryStatusSchema.nullable(),
  at: z.string(),
  error: deliveryErrorSchema.nullable()
});

/**
 * Un renglón de la Cartera: el crédito (con su número de cliente, `null` si no tiene, spec-56), su pago que toca, su estado calculado, lo de sus acciones, su último
 * recordatorio (spec-40), su avance (`null` sin las columnas del CSV), su racha y su nivel (`null` sin exactamente un
 * perfil del piloto, spec-42 y spec-55 E3a) y el nombre y la recompensa de ese nivel (`null` si no está en el
 * catálogo; sin recompensa, ""). La plantilla sugerida trae los datos que manda (los decide el servidor; aquí solo se revisa que
 * sean nombres de dato conocidos).
 */
export const portfolioRowSchema = z.object({
  numeroCredito: z.string(),
  creditName: z.string(),
  clientNumber: z.string().nullable(),
  waId: z.string().nullable(),
  tab: portfolioRowTabSchema,
  progress: portfolioProgressSchema.nullable(),
  streak: z.number().int().nonnegative().nullable(),
  level: z.number().int().positive().nullable(),
  levelName: z.string().nullable(),
  levelReward: z.string().nullable(),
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
  reminder: portfolioReminderSchema,
  reminderPrefs: reminderPrefsSchema,
  lastReminder: portfolioLastReminderSchema.nullable()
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
  tabCounts: z.object({ today: z.number(), late: z.number(), current: z.number(), renewals: z.number() }),
  latePending: z.number(),
  pendingProofsTotal: z.number().int().nonnegative(),
  unlinkedPendingProofs: z.number().int().nonnegative()
});
