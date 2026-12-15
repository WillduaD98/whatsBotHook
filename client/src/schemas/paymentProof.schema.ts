// Schemas de Zod de lo que manda el servidor sobre los comprobantes de pago (spec-37: se ven y se revisan en la
// Cartera; spec-40: se pueden descartar): un comprobante con su pago que toca y la página de
// `GET /api/payment-proofs`. Sus types salen con `z.output` en types/paymentProof.types.ts. Sin topes `.max()`: lo que
// manda el servidor no se limita (§4).
import { z } from 'zod';

/**
 * Estados de un comprobante (los mismos que el servidor); "regresado por cliente" solo lo pone el cliente y
 * "descartado" solo sale de su botón (spec-40).
 */
export const paymentProofStatusSchema = z.enum([
  'pendiente',
  'validado',
  'rechazado',
  'regresado_por_cliente',
  'descartado'
]);

/** El pago que toca del crédito ligado (spec-18): el día (`YYYY-MM-DD`), cuánto toca y cuánto falta. */
export const duePaymentSchema = z.object({
  dueDay: z.string(),
  amountDue: z.number(),
  pending: z.number()
});

/**
 * El crédito al que quedó ligado el comprobante (spec-56 E1c; el primero de sus créditos ligados con cartera) y su
 * número de cliente (`null` si no tiene).
 */
export const proofLinkedCreditSchema = z.object({
  creditNumber: z.string(),
  clientNumber: z.string().nullable()
});

/**
 * Un comprobante: su archivo (ruta privada, se pide con sesión), su estado, el monto con que se validó (`null` si no),
 * cuándo llegó (ISO), quién y cuándo lo descartó (spec-40; `null` si no), el crédito ligado a su teléfono y su pago
 * que toca (`null` si no tiene cartera).
 */
export const paymentProofSchema = z.object({
  id: z.string(),
  waId: z.string(),
  numeroCredito: z.string().nullable(),
  mediaUrl: z.string(),
  mimeType: z.string().nullable(),
  status: paymentProofStatusSchema,
  monto: z.number().nullable(),
  createdAt: z.string(),
  discardedBy: z.string().nullable(),
  discardedAt: z.string().nullable(),
  creditName: z.string().nullable(),
  creditNumber: z.string().nullable(),
  duePayment: duePaymentSchema.nullable(),
  linkedCredit: proofLinkedCreditSchema.nullable()
});

/** Respuesta de `GET /api/payment-proofs`: la página de comprobantes y cuántos hay en total. */
export const paymentProofListSchema = z.object({
  items: z.array(paymentProofSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive()
});
