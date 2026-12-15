// Barrido periódico de la racha (spec-33): cada `STREAK_SWEEP_EVERY_MINUTES` reintenta los efectos que quedaron sin
// aplicar en el perfil y marca el reinicio automático de los pagos que ya empezaron su 3.er día hábil sin cubrir (solo
// los de `CREDIT_STREAK_AUTO_RESET_START_DAY` en adelante, y nunca los de un crédito liquidado, spec-42). Es
// idempotente y seguro con varias instancias: la marca se escribe con la concurrencia de la cartera (`revision`, solo
// una gana) y el perfil no aplica dos veces la misma clave. Si un tic falla a la mitad, el siguiente lo completa. Con
// una carga de créditos en curso se salta el tic (spec-56 E1b-1). El log solo lleva conteos.
import cron from "node-cron";
import { autoResetCutoffDay, markAutomaticReset } from "../mappers/creditStreak.mapper.js";
import { CreditPayment } from "../models/CreditPayment.js";
import { CREDIT_STREAK_AUTO_RESET_START_DAY } from "../shared/creditPayment.constants.js";
import { STREAK_SWEEP_BATCH_SIZE, STREAK_SWEEP_EVERY_MINUTES } from "../shared/limits.constants.js";
import type { CreditPaymentLean } from "../types/creditPayment.types.js";
import type { NowInput } from "../types/date.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { mutateCreditPayment } from "./creditPayment.service.js";
import { retryPendingStreakEffects } from "./creditStreak.service.js";
import { isCreditsUploadLockActive } from "./creditsUploadLock.service.js";

const log = createLogger("credit-streak-sweep");

/** Expresión de node-cron (5 campos): cada `STREAK_SWEEP_EVERY_MINUTES` minutos. */
const STREAK_SWEEP_CRON_EXPRESSION = `*/${STREAK_SWEEP_EVERY_MINUTES} * * * *`;

/** Evita que dos tics de esta instancia se encimen si uno tarda más que el intervalo. */
let sweepRunning = false;

/**
 * Marca el reinicio automático de los pagos que tocaban antes del corte y aún no lo tienen (hasta
 * `STREAK_SWEEP_BATCH_SIZE`, los más viejos primero; un crédito liquidado no tiene pago por cubrir, spec-42); la
 * escritura de la cartera aplica la racha. Regresa cuántos revisó.
 */
async function resetLatePayments(input: NowInput): Promise<number> {
  const candidates = await CreditPayment.find(
    {
      dueDay: { $gte: CREDIT_STREAK_AUTO_RESET_START_DAY, $lt: autoResetCutoffDay(input) },
      "streakEffects.change": { $ne: "RESET" },
      settledAt: null
    },
    { numeroCredito: 1 }
  )
    .sort({ dueDay: 1 })
    .limit(STREAK_SWEEP_BATCH_SIZE)
    .lean<Pick<CreditPaymentLean, "numeroCredito">[]>();
  for (const { numeroCredito } of candidates) {
    await mutateCreditPayment({ numeroCredito, mutate: (state) => markAutomaticReset({ state, now: input.now }) });
  }
  return candidates.length;
}

/** Una pasada: primero los pendientes (más viejos), luego los reinicios nuevos; loguea solo cuántos. */
async function sweepStreaks(): Promise<void> {
  const retried = await retryPendingStreakEffects();
  const reviewed = await resetLatePayments({ now: new Date() });
  if (retried > 0 || reviewed > 0) log.info("Barrido de la racha", { retried, reviewed });
}

/**
 * Hay una pasada corriendo (spec-56 E1b-1): la carga de créditos espera a que termine antes de cambiar números. Se
 * prende antes de revisar la marca, así una pasada que empezó justo antes de la toma también se espera.
 */
export function isCreditStreakSweepRunning(): boolean {
  return sweepRunning;
}

/**
 * Una pasada periódica: si falla, se loguea sin datos personales y el siguiente tic la vuelve a intentar. Con una
 * carga de créditos en curso (marca vigente) salta el ciclo completo (spec-56 E1b-1).
 */
async function sweepSafely(): Promise<void> {
  if (sweepRunning) return;
  sweepRunning = true;
  try {
    if (await isCreditsUploadLockActive({ now: new Date() })) return;
    await sweepStreaks();
  } catch (error: unknown) {
    log.error("Falló el barrido de la racha", { error: toSafeErrorFields(error) });
  } finally {
    sweepRunning = false;
  }
}

/** Programa el barrido cada `STREAK_SWEEP_EVERY_MINUTES` minutos. Sin primera pasada al arrancar: no frena el arranque. */
export function startCreditStreakSweep(): void {
  cron.schedule(STREAK_SWEEP_CRON_EXPRESSION, sweepSafely);
}
