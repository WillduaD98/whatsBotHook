// Transacción de MongoDB (Atlas) reusable: corre un trabajo con su sesión y o quedan todas sus escrituras o ninguna.
// La comparten el cambio de número de un crédito (spec-56 E1b) y la captura del crédito nuevo al renovar (spec-55 E3b).
import mongoose from "mongoose";
import type { TransactionRunInput } from "../types/mongoTransaction.types.js";

/**
 * Corre el trabajo en una sola transacción (una sesión no admite escrituras en paralelo: van una tras otra). Si el
 * trabajo lanza, se deshace todo y la excepción sube tal cual (§9); si choca con otra transacción, el driver lo
 * reintenta.
 */
export async function runInTransaction(input: TransactionRunInput): Promise<void> {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await input.work({ session });
    });
  } finally {
    await session.endSession();
  }
}
