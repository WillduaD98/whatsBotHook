// Types de la transacción de MongoDB reusable (utils/mongoTransaction.ts): la sesión que recibe el trabajo y el
// trabajo que corre dentro. Solo types (§2).
import type { ClientSession } from "mongoose";

/** Entrada del trabajo que corre dentro de la transacción: la sesión que deben llevar todas sus escrituras. */
export type TransactionSessionInput = {
  session: ClientSession;
};

/** El trabajo de una transacción: sus escrituras, una tras otra, todas con la sesión que recibe. */
export type TransactionWork = (input: TransactionSessionInput) => Promise<void>;

/** Entrada de `runInTransaction`: el trabajo a correr. */
export type TransactionRunInput = {
  work: TransactionWork;
};
