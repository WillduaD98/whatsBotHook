// Arranque del server: conecta la BD, inicia el scheduler y el worker del webhook, y levanta Express.
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { startScheduler } from "./services/scheduler.service.js";
import { startWebhookWorker } from "./services/webhookWorker.service.js";
import { createLogger } from "./utils/logger.js";
import { toSafeErrorFields } from "./utils/safeError.js";

const log = createLogger("server");

async function main() {
  await connectDB();

  // Iniciar el planificador de tareas (follow-ups)
  startScheduler();

  // Iniciar el worker de la cola de webhooks (barrido de eventos pendientes).
  // Con await: primero recupera los eventos que quedaron a medias por un reinicio y solo después
  // el servidor empieza a recibir webhooks (app.listen), para no procesar nada dos veces.
  await startWebhookWorker();

  const app = createApp();
  log.info("Creando aplicación express...");
  app.listen(env.PORT, () => {
    log.info(`✅ WhatsAppService running on port ${env.PORT}`);
  });
}

main().catch((e: unknown) => {
  log.error("Error al arrancar el server", { error: toSafeErrorFields(e) });
  process.exit(1);
});
