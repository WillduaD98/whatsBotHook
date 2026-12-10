// Filtro del tope "una vez cada cierto tiempo" (spec-35, compartido con spec-43): una sola regla para apartar el
// mensaje neutro de un bloqueado, la marca de atención de un moroso y la respuesta a un prospecto cerrado, cada uno
// con su campo y su intervalo. Función pura; la escritura condicional la hace el service de cada modelo.
import type { ClaimableSinceFilter, ClaimableSinceInput } from "../types/claim.types.js";

/**
 * Filtro para apartar en una sola escritura condicional (§12): pasa si ese campo nunca se puso (o es `null`) o si su
 * fecha ya tiene el intervalo o más. Dos mensajes a la vez → solo uno lo aparta.
 */
export function claimableSinceFilter<TField extends string>(input: ClaimableSinceInput<TField>): ClaimableSinceFilter {
  const { field, now, intervalMs } = input;
  const due = new Date(now.getTime() - intervalMs);
  return { $or: [{ [field]: null }, { [field]: { $lte: due } }] };
}
