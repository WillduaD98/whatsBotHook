// Escritura de la racha del perfil del piloto con los efectos que anotó la cartera (spec-33): por cada efecto pendiente,
// cambia la racha de los perfiles ligados al crédito y lo marca aplicado en la cartera. No aplica dos veces el mismo:
// el perfil guarda la clave del efecto en la misma escritura atómica que cambia la racha (§12), así que un reintento,
// o dos instancias a la vez, no lo vuelven a aplicar. Si algo falla, el efecto queda pendiente y el barrido de la racha
// lo reintenta. Los logs solo llevan la clave del efecto y el id de la cartera, nunca el número de crédito (§22).
import type { AnyExpression } from "mongoose";
import { pendingStreakEffects } from "../mappers/creditStreak.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import { STREAK_EFFECTS_KEPT, STREAK_SWEEP_BATCH_SIZE } from "../shared/limits.constants.js";
import type { CreditPaymentLean, CreditStreakChange } from "../types/creditPayment.types.js";
import type {
  StreakCreditOwnerLean,
  StreakEffectMarkInput,
  StreakEffectsApplyInput,
  StreakProfileChangeInput,
  StreakProfileFilter,
  StreakProfileLookupInput
} from "../types/creditStreak.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("creditStreak");

/** La racha nueva de cada cambio, como expresión de Mongo sobre la racha actual (nunca baja de 0). */
const STREAK_BY_CHANGE: Readonly<Record<CreditStreakChange, AnyExpression>> = {
  INCREMENT: { $add: ["$racha", 1] },
  RESTART: { $literal: 1 },
  RESET: { $literal: 0 },
  DECREMENT: { $max: [0, { $subtract: ["$racha", 1] }] },
  CANCEL: { $literal: 0 },
  KEEP: "$racha"
};

/**
 * El perfil de la persona del crédito (spec-55 E3b): por su número de crédito, como hoy; si ningún perfil apunta a él
 * (p. ej. el crédito viejo después de renovar), por el número de cliente del crédito, solo si es UN perfil (varios →
 * la racha no se mueve y se avisa en el log, sin números). Sin nada de eso → `null` (la racha no se mueve, como hoy
 * sin perfil).
 */
async function findStreakProfileFilter(input: StreakProfileLookupInput): Promise<StreakProfileFilter | null> {
  const { numeroCredito } = input;
  if (await ClienteCredito.exists({ numeroCredito })) return { numeroCredito };
  const credit = await Credit.findOne({ numeroCredito }, { _id: 0, numeroCliente: 1 }).lean<StreakCreditOwnerLean>();
  if (!credit?.numeroCliente) return null;
  const profiles = await ClienteCredito.countDocuments({ numeroCliente: credit.numeroCliente });
  if (profiles > 1) log.warn("Racha sin mover: varios perfiles con el mismo número de cliente", { profiles });
  return profiles === 1 ? { numeroCliente: credit.numeroCliente } : null;
}

/**
 * Aplica un efecto a los perfiles del piloto de la persona que todavía no lo tienen, en una sola escritura por perfil:
 * cambia la racha y guarda la clave (solo las últimas `STREAK_EFFECTS_KEPT`). Con perfiles repetidos del mismo
 * crédito se aplica a todos y se avisa en el log (D3).
 */
async function changeProfilesStreak(input: StreakProfileChangeInput): Promise<void> {
  const { filter, effect } = input;
  const applied = { key: effect.key, change: effect.change };
  const result = await ClienteCredito.updateMany(
    { ...filter, "streakEffects.key": { $ne: effect.key } },
    [
      {
        $set: {
          racha: STREAK_BY_CHANGE[effect.change],
          streakEffects: { $slice: [{ $concatArrays: [{ $ifNull: ["$streakEffects", []] }, { $literal: [applied] }] }, -STREAK_EFFECTS_KEPT] }
        }
      }
    ],
    { updatePipeline: true }
  );
  if (result.matchedCount > 1) log.warn("Racha aplicada a perfiles repetidos del mismo crédito", { key: effect.key, profiles: result.matchedCount });
}

/**
 * Marca el efecto como aplicado en la cartera. No sube `revision`: si una escritura de la cartera la pisa, el efecto
 * vuelve a quedar pendiente y el reintento no hace nada en el perfil (ya tiene la clave), solo lo vuelve a marcar.
 */
async function markStreakEffectApplied(input: StreakEffectMarkInput): Promise<void> {
  const { paymentId, pending, at } = input;
  const { key } = pending.effect;
  const path = pending.inHistory ? "history.$[cycle].streakEffects.$[effect].appliedAt" : "streakEffects.$[effect].appliedAt";
  const cycleFilters = pending.inHistory ? [{ "cycle.streakEffects.key": key }] : [];
  await CreditPayment.updateOne({ _id: paymentId }, { $set: { [path]: at } }, { arrayFilters: [...cycleFilters, { "effect.key": key }] });
}

/** Aplica en el perfil los efectos pendientes de una cartera, en orden, y los marca aplicados. */
export async function applyPendingStreakEffects(input: StreakEffectsApplyInput): Promise<void> {
  const { payment } = input;
  for (const pending of pendingStreakEffects({ state: payment })) {
    const filter = await findStreakProfileFilter({ numeroCredito: payment.numeroCredito });
    if (filter) await changeProfilesStreak({ filter, effect: pending.effect });
    await markStreakEffectApplied({ paymentId: payment._id, pending, at: new Date() });
  }
}

/**
 * Igual que `applyPendingStreakEffects`, pero nunca falla: un pago ya guardado no se cae por la racha (decisión 6 de
 * spec-18). Si falla, se loguea sin datos personales y el efecto queda pendiente para el barrido.
 */
export async function applyPendingStreakEffectsSafely(input: StreakEffectsApplyInput): Promise<void> {
  try {
    await applyPendingStreakEffects(input);
  } catch (error: unknown) {
    log.warn("No se pudo aplicar la racha; queda pendiente", { paymentId: input.payment._id.toString(), error: toSafeErrorFields(error) });
  }
}

/** Reintenta las carteras con efectos pendientes (hasta `STREAK_SWEEP_BATCH_SIZE`); regresa cuántas revisó. */
export async function retryPendingStreakEffects(): Promise<number> {
  const payments = await CreditPayment.find({
    $or: [{ streakEffects: { $elemMatch: { appliedAt: null } } }, { "history.streakEffects": { $elemMatch: { appliedAt: null } } }]
  })
    .limit(STREAK_SWEEP_BATCH_SIZE)
    .lean<CreditPaymentLean[]>();
  for (const payment of payments) await applyPendingStreakEffectsSafely({ payment });
  return payments.length;
}
