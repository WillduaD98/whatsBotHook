// Schemas de Zod de lo que manda el servidor sobre los comprobantes de pago (spec-37: se ven y se revisan en la
// Cartera): un comprobante con su pago que toca y la página de `GET /api/payment-proofs`. Sus types salen con
// `z.output` en types/paymentProof.types.ts. Sin topes `.max()`: lo que manda el servidor no se limita (§4).
import { z } from 'zod';

/** Estados de un comprobante (los mismos que el servidor); "regresado por cliente" solo lo pone el cliente. */
export const paymentProofStatusSchema = z.enum(['pendiente', 'validado', 'rechazado', 'regresado_por_cliente']);

/** El pago que toca del crédito ligado (spec-18): el día (`YYYY-MM-DD`), cuánto toca y cuánto falta. */
export const duePaymentSchema = z.object({
  dueDay: z.string(),
  amountDue: z.number(),
  pending: z.number()
});

/**
 * Un comprobante: su archivo (ruta privada, se pide con sesión), su estado, el monto con que se validó (`null` si no),
 * cuándo llegó (ISO), el crédito ligado a su teléfono y su pago que toca (`null` si no tiene cartera).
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
  creditName: z.string().nullable(),
  creditNumber: z.string().nullable(),
  duePayment: duePaymentSchema.nullable()
});

/** Respuesta de `GET /api/payment-proofs`: la página de comprobantes y cuántos hay en total. */
export const paymentProofListSchema = z.object({
  items: z.array(paymentProofSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive()
});
