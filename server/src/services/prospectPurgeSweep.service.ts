// Barrido diario de la limpieza de prospectos inactivos (spec-34): todos los días a las 03:00 de México borra a quienes
// llevan 30 días sin actividad y nunca fueron clientes (antes guarda su registro anónimo de análisis). Solo corre con
// `PROSPECT_PURGE_ENABLED=true`: apagado, no se programa y no se borra nada (el aviso del Embudo sí cuenta). Es seguro
// con varias instancias (cada persona se reclama) y si una corrida se corta, la siguiente termina. Log solo con conteos.
import cron from "node-cron";
import { env } from "../config/env.js";
import { MEXICO_TIME_ZONE } from "../utils/fecha.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { runProspectPurge } from "./prospectPurge.service.js";

const log = createLogger("prospect-purge-sweep");

/** Expresión de node-cron (5 campos): todos los días a las 03:00, en hora de México. */
const PROSPECT_PURGE_CRON_EXPRESSION = "0 3 * * *";

/** Evita que dos corridas de esta instancia se encimen. */
let purgeRunning = false;

/** Una corrida: si falla, se loguea sin datos personales y la del día siguiente la vuelve a intentar. */
async function purgeSafely(): Promise<void> {
  if (purgeRunning) return;
  purgeRunning = true;
  try {
    await runProspectPurge({ now: new Date() });
  } catch (error: unknown) {
    log.error("Falló la limpieza de prospectos inactivos", { error: toSafeErrorFields(error) });
  } finally {
    purgeRunning = false;
  }
}

/** Programa la limpieza diaria si está encendida; lo dice una vez en el log (encendida o apagada). */
export function startProspectPurgeSweep(): void {
  if (!env.prospectPurgeEnabled) {
    log.info("Limpieza de prospectos apagada");
    return;
  }
  log.info("Limpieza de prospectos encendida");
  cron.schedule(PROSPECT_PURGE_CRON_EXPRESSION, purgeSafely, { timezone: MEXICO_TIME_ZONE });
}
