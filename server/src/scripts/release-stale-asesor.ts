// Limpieza única de la cola de atención (spec-14 A4): saca de la cola (stage ASESOR) las conversaciones con más de
// 24 h sin movimiento, incluida la cola vieja sin solicitud (las ~333 atascadas). Usa el mismo filtro y la misma
// actualización que el barrido y la liberación al llegar un mensaje; no manda mensajes. Correrlo dos veces no cambia
// nada. Por defecto corre en seco: solo imprime cuántas saldrían (sin teléfonos), para mostrárselo a WD.
// Uso: cd server && npm run migrate:asesor            (en seco)
//      cd server && npm run migrate:asesor -- --apply  (escribe; solo con el visto bueno de WD)
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { countExpiredQueue, releaseExpiredQueue } from "../services/asesorQueue.service.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("asesor-release");

/** Argumento que hace que la limpieza escriba; sin él, solo cuenta. */
const APPLY_FLAG = "--apply";

/** Cuenta (en seco) o libera (con `--apply`) las vencidas, y loguea solo números. */
async function run(): Promise<void> {
  const apply = process.argv.includes(APPLY_FLAG);
  await mongoose.connect(env.MONGODB_URI);
  try {
    if (!apply) {
      const [expired, expiredRequests] = await Promise.all([
        countExpiredQueue({ onlyRequests: false }),
        countExpiredQueue({ onlyRequests: true })
      ]);
      log.info("Limpieza en seco: no se escribió nada", { expired, expiredRequests, expiredWithoutRequest: expired - expiredRequests });
      return;
    }
    const released = await releaseExpiredQueue({ onlyRequests: false });
    log.info("Limpieza aplicada", { released });
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((error: unknown) => {
  log.error("La limpieza de la cola de atención falló", { error: toSafeErrorFields(error) });
  process.exitCode = 1;
});
