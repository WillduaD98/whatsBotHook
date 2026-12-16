// La carga del CSV de créditos según su formato (spec-56 E1b). Con "Número de cliente" (formato nuevo): toma la marca de
// "carga en curso" (si otra la tiene, 409), espera a que termine la pasada en curso de los barridos, recalcula cada
// fila contra la BD del momento (la misma regla que la vista previa), aplica uno por uno los cambios de número
// renovando la marca después de cada uno, asigna su número de cliente a las filas de "mismo cliente" que WD confirmó
// (spec-60; la que ya no coincide se rechaza), corre la carga de siempre con las filas no rechazadas, repite el paso de
// las citas de los que cambiaron (spec-56 E1c) y suelta la marca al final, también si algo truena. Si un cambio
// truena, los anteriores quedan aplicados y no corre ninguna carga (la excepción sube como 500). Sin esa columna
// (formato viejo): se rechaza si ya hay créditos con número de cliente; si no, la carga de siempre, sin marca. Sin
// números en los logs (§22).
import { CreditsError } from "../errors/CreditsErrores.js";
import {
  classifyClientNumberRows,
  countUpdatedRows,
  isNewFormatCsv,
  rejectUnassignedRows,
  toAcceptedCsv,
  toCreditNumberMigrations
} from "../mappers/clientNumber.mapper.js";
import { toConfirmedAssignments } from "../mappers/sameClientConfirmation.mapper.js";
import { toCreditsCsvUploadSummary } from "../mappers/creditsCsv.mapper.js";
import { Credit } from "../models/Credit.js";
import { CREDITS_UPLOAD_SWEEP_POLL_MS, CREDITS_UPLOAD_SWEEP_WAIT_MAX_MS } from "../shared/limits.constants.js";
import type {
  ClientNumberApplyResult,
  ClientNumberRowDecision,
  ConfirmedAssignmentsInput,
  ConfirmedRows,
  CreditsUploadInput,
  CreditsUploadResult,
  LateAppointmentsInput,
  LockedUploadInput
} from "../types/clientNumber.types.js";
import type { CreditsCsvUploadSummary } from "../types/creditsCsv.types.js";
import type { FlagOwnerInput } from "../types/systemFlag.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { sleep } from "../utils/sleep.js";
import { readExistingNumbers } from "./clientNumberPreview.service.js";
import { assignConfirmedClientNumber, migrateCreditNumber, moveLateRenewalAppointments } from "./clientNumberMigration.service.js";
import { isCreditStreakSweepRunning } from "./creditStreakSweep.service.js";
import { acquireCreditsUploadLock, releaseCreditsUploadLock, renewCreditsUploadLock } from "./creditsUploadLock.service.js";
import { loadCreditsCsv } from "./creditsCsvLoad.service.js";
import { isPaymentReminderSweepRunning } from "./paymentReminderSweep.service.js";

const log = createLogger("credits-upload");

/** Sin confirmaciones de "mismo cliente" (spec-60): al Aplicar, esas filas se rechazan con el texto de hoy. */
const NO_CONFIRMATIONS: ConfirmedRows = new Map();

/**
 * Espera a que no haya pasada en curso de ningún barrido (recordatorios y racha), revisando cada
 * `CREDITS_UPLOAD_SWEEP_POLL_MS` hasta `CREDITS_UPLOAD_SWEEP_WAIT_MAX_MS`. Con la marca ya tomada, las pasadas nuevas se
 * saltan, así que solo falta la que ya iba. Responde si terminaron a tiempo.
 */
async function waitForSweepsToFinish(): Promise<boolean> {
  const deadline = Date.now() + CREDITS_UPLOAD_SWEEP_WAIT_MAX_MS;
  while (isPaymentReminderSweepRunning() || isCreditStreakSweepRunning()) {
    if (Date.now() >= deadline) return false;
    await sleep(CREDITS_UPLOAD_SWEEP_POLL_MS);
  }
  return true;
}

/** Renueva la marca desde ahora (heartbeat); si ya no es de esta carga, lanza y la carga se detiene. */
async function renewLock(input: FlagOwnerInput): Promise<void> {
  await renewCreditsUploadLock({ ownerId: input.ownerId, now: new Date() });
}

/**
 * Con la marca tomada: espera a los barridos (si no terminan a tiempo, 409 `CARGA_EN_CURSO`) y renueva la marca, decide
 * cada fila con la BD del momento, cambia de número los créditos que lo piden (uno por uno, renovando la marca después
 * de cada uno) y carga las filas no rechazadas como siempre, ya con su número de cliente. "Se actualizaron" se cuenta
 * por decisiones (las UPDATE sin error), no con lo que reporta la BD.
 */
async function applyHoldingLock(input: LockedUploadInput): Promise<ClientNumberApplyResult> {
  const { prepared, ownerId, confirmed = NO_CONFIRMATIONS } = input;
  if (!(await waitForSweepsToFinish())) throw new CreditsError({ creditsCode: "CARGA_EN_CURSO" });
  await renewLock({ ownerId });
  const existing = await readExistingNumbers({ rows: prepared.rows });
  const classified = classifyClientNumberRows({ rows: prepared.rows, existing, confirmed });
  const migrations = toCreditNumberMigrations({ decisions: classified });
  for (const migration of migrations) {
    await migrateCreditNumber(migration);
    await renewLock({ ownerId });
  }
  const decisions = await assignConfirmedRows({ decisions: classified, ownerId });
  const accepted = toAcceptedCsv({ prepared, decisions });
  const loaded = await loadCreditsCsv({ rows: accepted.rows });
  await moveLateAppointments({ migrations, ownerId });
  const summary = toCreditsCsvUploadSummary({ ...loaded, prepared: accepted });
  const actualizados = countUpdatedRows({ decisions, prepared, errores: summary.errores });
  return { ...summary, actualizados, migrados: migrations.length };
}

/**
 * Después de los cambios de número: a cada fila de "mismo cliente" confirmada le asigna su número de cliente (spec-60),
 * una por una, renovando la marca después de cada una. Las que ya no coinciden con la BD pasan a rechazadas con el
 * texto de hoy; las demás siguen a la carga de siempre como una actualización.
 */
async function assignConfirmedRows(input: ConfirmedAssignmentsInput): Promise<ClientNumberRowDecision[]> {
  const unassigned = new Set<number>();
  for (const row of toConfirmedAssignments(input)) {
    if (!(await assignConfirmedClientNumber(row))) unassigned.add(row.index);
    await renewLock({ ownerId: input.ownerId });
  }
  return rejectUnassignedRows({ decisions: input.decisions, unassigned });
}

/**
 * Al final, ya con la carga hecha y antes de soltar la marca (spec-56 E1c, decisión C): repite el paso de las citas de
 * cada crédito que cambió de número (cv ≠ cn), por si el bot escribió una con cv mientras tanto. Sin esos créditos no
 * corre nada; si hay, renueva la marca antes.
 */
async function moveLateAppointments(input: LateAppointmentsInput): Promise<void> {
  const changed = input.migrations.filter((migration) => migration.from !== migration.to);
  if (changed.length === 0) return;
  await renewLock({ ownerId: input.ownerId });
  for (const migration of changed) await moveLateRenewalAppointments(migration);
}

/**
 * Suelta la marca sin tapar el error de la carga: si soltarla falla, deja un log de error sin números y la marca
 * vence sola (`CREDITS_UPLOAD_LOCK_TTL_MS`).
 */
async function releaseLockSafely(input: FlagOwnerInput): Promise<void> {
  try {
    await releaseCreditsUploadLock(input);
  } catch (error: unknown) {
    log.error("No se pudo soltar la marca de la carga de créditos", { error: toSafeErrorFields(error) });
  }
}

/**
 * El formato nuevo: toma la marca (si otra carga la tiene vigente, 409 `CARGA_EN_CURSO`), aplica y la suelta al final,
 * también si algo truena. Responde el resumen de siempre (con las filas rechazadas y su motivo) más cuántos cambiaron
 * de número.
 */
export async function applyClientNumberCsv(input: CreditsUploadInput): Promise<ClientNumberApplyResult> {
  const lock = await acquireCreditsUploadLock({ now: new Date() });
  if (lock === null) throw new CreditsError({ creditsCode: "CARGA_EN_CURSO" });
  try {
    return await applyHoldingLock({ ...input, ownerId: lock.ownerId });
  } finally {
    await releaseLockSafely({ ownerId: lock.ownerId });
  }
}

/**
 * El formato viejo: si ya existe algún crédito con número de cliente, se rechaza (400 `FORMATO_ANTERIOR`, por el
 * errorHandler); si no, la carga de siempre. La regla sale de los datos: si la primera carga nueva rechazó todos sus
 * renglones, el formato viejo sigue entrando.
 */
async function loadOldFormatCsv(input: CreditsUploadInput): Promise<CreditsCsvUploadSummary> {
  if (await Credit.exists({ numeroCliente: { $type: "string" } })) throw new CreditsError({ creditsCode: "FORMATO_ANTERIOR" });
  const loaded = await loadCreditsCsv({ rows: input.prepared.rows });
  return toCreditsCsvUploadSummary({ ...loaded, prepared: input.prepared });
}

/** `POST /api/credits/upload`: la carga con el formato nuevo o con el viejo, según traiga "Número de cliente". */
export async function loadCreditsUpload(input: CreditsUploadInput): Promise<CreditsUploadResult> {
  return isNewFormatCsv({ rows: input.prepared.rows }) ? applyClientNumberCsv(input) : loadOldFormatCsv(input);
}
