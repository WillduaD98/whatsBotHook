// La marca de "carga de créditos en curso" (spec-56 E1b-1, in-house aprobado por WD): se toma de forma atómica solo si
// está libre o vencida, su dueño la renueva después de cada avance y la suelta al terminar. Mientras está vigente, los
// barridos se saltan su ciclo y los otros escritores del panel responden 409. Sin números en los logs (§22).
import { randomUUID } from "node:crypto";
import { isFlagActive } from "../mappers/systemFlag.mapper.js";
import { SystemFlag } from "../models/SystemFlag.js";
import { CREDITS_UPLOAD_LOCK_TTL_MS } from "../shared/limits.constants.js";
import { CREDITS_UPLOAD_FLAG_KEY } from "../shared/systemFlag.constants.js";
import type { NowInput } from "../types/date.types.js";
import type { FlagLock, FlagOwnerInput, FlagRenewInput, SystemFlagExpiryLean } from "../types/systemFlag.types.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";

/** Hasta cuándo vale la marca si nadie la renueva desde `now`. */
function expiresAtFrom(input: NowInput): Date {
  return new Date(input.now.getTime() + CREDITS_UPLOAD_LOCK_TTL_MS);
}

/**
 * Toma la marca si está libre (no existe) o vencida, en una sola operación. Si otra carga la tiene vigente, el filtro
 * no la encuentra, el upsert choca con el índice único de `key` (11000) y responde `null` (ocupada). Cualquier otro
 * error sube tal cual (§9).
 */
export async function acquireCreditsUploadLock(input: NowInput): Promise<FlagLock | null> {
  const ownerId = randomUUID();
  try {
    await SystemFlag.findOneAndUpdate(
      { key: CREDITS_UPLOAD_FLAG_KEY, expiresAt: { $lte: input.now } },
      { $set: { ownerId, expiresAt: expiresAtFrom(input) } },
      { upsert: true }
    );
    return { ownerId };
  } catch (error: unknown) {
    if (isDuplicateKeyError({ error })) return null;
    throw error;
  }
}

/**
 * Renueva el vencimiento desde `now` (heartbeat). Si la marca ya no es de este dueño (otra carga la tomó vencida),
 * lanza: sin marca no se sigue cambiando números (falla nuestra, 500, sin números en el mensaje).
 */
export async function renewCreditsUploadLock(input: FlagRenewInput): Promise<void> {
  const result = await SystemFlag.updateOne(
    { key: CREDITS_UPLOAD_FLAG_KEY, ownerId: input.ownerId },
    { $set: { expiresAt: expiresAtFrom(input) } }
  );
  if (result.matchedCount !== 1) throw new Error("Se perdió la marca de la carga de créditos; la carga se detuvo");
}

/** Suelta la marca, solo si sigue siendo de este dueño (si otra carga ya la tomó, no se la quita). */
export async function releaseCreditsUploadLock(input: FlagOwnerInput): Promise<void> {
  await SystemFlag.deleteOne({ key: CREDITS_UPLOAD_FLAG_KEY, ownerId: input.ownerId });
}

/** Hay una carga de créditos en curso: la marca existe y está vigente (`isFlagActive`). */
export async function isCreditsUploadLockActive(input: NowInput): Promise<boolean> {
  const flag = await SystemFlag.findOne({ key: CREDITS_UPLOAD_FLAG_KEY }, { _id: 0, expiresAt: 1 }).lean<SystemFlagExpiryLean>();
  return isFlagActive({ flag, now: input.now });
}
