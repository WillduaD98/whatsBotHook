// Pertenencia de media (spec-00-F1, D3.1): un archivo solo se sirve si un Message o un PaymentProof
// lo registra en su `mediaUrl`. Así el endpoint no sirve cualquier archivo que exista en disco.
// Restricción por rol/usuario: Fase 4 (CLAUDE.md §18 regla 5).
import { Message } from "../models/Message.js";
import { PaymentProof } from "../models/PaymentProof.js";
import type { RegisteredMediaLean } from "../types/media.types.js";

/**
 * Busca el registro (mensaje o comprobante) cuyo `mediaUrl` es exactamente `mediaUrl`.
 * Devuelve `null` si ninguno lo registra. Si ambos lo hacen, prevalece el comprobante.
 */
export async function findRegisteredMedia(mediaUrl: string): Promise<RegisteredMediaLean | null> {
  const [proof, message] = await Promise.all([
    PaymentProof.findOne({ mediaUrl }).select("mimeType").lean<RegisteredMediaLean>(),
    Message.findOne({ mediaUrl }).select("mimeType").lean<RegisteredMediaLean>()
  ]);
  return proof ?? message ?? null;
}
