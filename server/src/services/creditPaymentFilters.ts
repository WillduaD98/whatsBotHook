// Filtros puros de Mongo sobre la cartera (`CreditPayment`) que comparten varios services: hoy, qué carteras tienen
// aplicado un comprobante (spec-18, spec-37). Constructores sin BD (§15); los ejecuta quien los importa.
import type { FilterQuery } from "mongoose";
import type { CreditPaymentLean, ProofOwnerFilterInput } from "../types/creditPayment.types.js";

/** Un id se compara directo (la consulta de siempre, spec-18); varios, con `$in`. Mismo índice en los dos casos. */
function proofIdMatch(input: ProofOwnerFilterInput): string | { $in: string[] } {
  const ids = [...input.proofIds];
  return ids.length === 1 ? ids[0] : { $in: ids };
}

/**
 * Carteras que tienen aplicado alguno de esos comprobantes, en el pago que toca o en uno cerrado (con índice). Un solo
 * comprobante es la lista de uno.
 */
export function proofOwnerFilter(input: ProofOwnerFilterInput): FilterQuery<CreditPaymentLean> {
  const match = proofIdMatch(input);
  return { $or: [{ "applications.proofId": match }, { "history.applications.proofId": match }] };
}
