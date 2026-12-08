// Barrido periódico de la cola de atención (spec-14 A4a): cada `ASESOR_SWEEP_EVERY_MINUTES` saca de la cola las
// solicitudes vencidas (más de 24 h sin movimiento), aunque la persona no vuelva a escribir, para que el panel y los
// conteos se vean al día. Es idempotente: si un tick se corta a la mitad, el siguiente lo completa. Solo toca las
// solicitudes del flujo nuevo; la cola vieja la limpia `migrate:asesor` con el OK de WD. El log solo lleva conteos.
import cron from "node-cron";
import { ASESOR_SWEEP_EVERY_MINUTES } from "../shared/limits.constants.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { releaseExpiredQueue } from "./asesorQueue.service.js";

const log = createLogger("asesor-sweep");

/** Expresión de node-cron (5 campos): cada `ASESOR_SWEEP_EVERY_MINUTES` minutos. */
const ASESOR_SWEEP_CRON_EXPRESSION = `*/${ASESOR_SWEEP_EVERY_MINUTES} * * * *`;

/** Una pasada: saca las vencidas y loguea cuántas (solo el número). */
async function sweepExpiredAttention(): Promise<void> {
  const released = await releaseExpiredQueue({ onlyRequests: true });
  if (released > 0) log.info("Solicitudes de atención vencidas liberadas", { released });
}

/** Una pasada periódica: si falla, se loguea sin datos personales y el siguiente tick lo vuelve a intentar. */
async function sweepSafely(): Promise<void> {
  try {
    await sweepExpiredAttention();
  } catch (error: unknown) {
    log.error("Falló el barrido de la cola de atención", { error: toSafeErrorFields(error) });
  }
}

/**
 * Arranca el barrido: hace la primera pasada (si falla, la excepción sube y el server no arranca, igual que el worker
 * del webhook) y luego la programa cada `ASESOR_SWEEP_EVERY_MINUTES` minutos.
 */
export async function startAsesorSweep(): Promise<void> {
  await sweepExpiredAttention();
  cron.schedule(ASESOR_SWEEP_CRON_EXPRESSION, sweepSafely);
}
