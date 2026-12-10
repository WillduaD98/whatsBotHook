// Schemas Zod de la frontera de los comprobantes de pago del panel (§17): la consulta de `GET /api/payment-proofs`
// (spec-37: los de un crédito de la Cartera o los de "Sin crédito ligado") y el estado y monto de la revisión. La
// consulta es estricta: un campo que no está aquí (como el viejo `status`) → 400.
import { z } from "zod";
import { PAYMENT_PROOF_STATUS } from "../shared/paymentProof.constants.js";

/**
 * Consulta de la lista: exactamente uno de `numeroCredito` (los de ese crédito) o `unlinked=true` ("Sin crédito
 * ligado"; cualquier otro valor → 400) y la página cruda (la lee `readPageWindow`, con su tope).
 */
export const paymentProofListQuerySchema = z
  .strictObject({
    numeroCredito: z.string().optional(),
    unlinked: z.literal("true").optional(),
    page: z.unknown().optional(),
    pageSize: z.unknown().optional()
  })
  .refine((query) => (query.numeroCredito === undefined) !== (query.unlinked === undefined));

/** Uno de los estados del comprobante (sin espacios a los lados, como se leía antes). */
export const paymentProofStatusSchema = z.string().trim().pipe(z.enum(PAYMENT_PROOF_STATUS));

/** Monto al validar: un número real mayor que 0 (texto como "1500", NaN, Infinity, 0 o negativos → 400). */
export const paymentProofMontoSchema = z.number().positive();
