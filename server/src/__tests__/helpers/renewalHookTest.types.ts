// Types de los tests del gancho de renovación (spec-55 E2). Solo types (CLAUDE.md §2).
import type { CreditPaymentLean } from '../../types/creditPayment.types.js';
import type { CsvPaymentProgress } from '../../types/creditProgress.types.js';

/**
 * Entrada de `hookPayment` (renewalHook.mapper.test.ts): el crédito, su avance según el CSV (`null` = sin avance) y,
 * si se quiere, otros campos del pago.
 */
export type HookPaymentInput = {
  numeroCredito: string;
  progress: CsvPaymentProgress | null;
  overrides?: Partial<CreditPaymentLean>;
};
