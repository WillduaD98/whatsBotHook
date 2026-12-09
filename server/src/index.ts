// Arranque del server: conecta la BD, siembra las palabras de campaña iniciales, inicia el worker del webhook, el
// barrido de la cola de atención, el del aviso de fotos de prospectos y el worker de eventos a Meta, y levanta Express.
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { logAiRouterStatus } from "./services/aiRouter.service.js";
import { startAsesorSweep } from "./services/asesorSweep.service.js";
import { startCreditStreakSweep } from "./services/creditStreakSweep.service.js";
import { startMetaEventsWorker } from "./services/metaEventsWorker.service.js";
import { startProspectPurgeSweep } from "./services/prospectPurgeSweep.service.js";
import { seedCampaignKeywords } from "./services/campaignKeyword.service.js";
import { startProspectPhotosSweep } from "./services/prospectPhotosSweep.service.js";
import { startWebhookWorker } from "./services/webhookWorker.service.js";
import { createLogger } from "./utils/logger.js";
import { toSafeErrorFields } from "./utils/safeError.js";

const log = createLogger("server");

async function main() {
  await connectDB();

  // Siembra las palabras de campaña iniciales si faltan (spec-06; idempotente) antes de atender mensajes.
  await seedCampaignKeywords();

  // Iniciar el worker de la cola de webhooks (barrido de eventos pendientes).
  // Con await: primero recupera los eventos que quedaron a medias por un reinicio y solo después
  // el servidor empieza a recibir webhooks (app.listen), para no procesar nada dos veces.
  await startWebhookWorker();

  // Barrido de la cola de atención (spec-14 A4a): primera pasada ahora y luego periódica. Si falla, no se escucha.
  await startAsesorSweep();

  // Aviso de fotos faltantes de prospectos (spec-20): cada 15 s; si una pasada falla, solo se loguea (no detiene).
  await startProspectPhotosSweep();

  // Eventos del Embudo a Meta (spec-17): un tic por minuto; si faltan sus variables, queda apagado (lo loguea una vez).
  startMetaEventsWorker();

  // Racha automática (spec-33): reinicios al 3.er día hábil sin pagar y efectos pendientes, periódico.
  startCreditStreakSweep();

  // Limpieza de prospectos inactivos (spec-34): diaria; sin PROSPECT_PURGE_ENABLED=true queda apagada (lo loguea).
  startProspectPurgeSweep();

  // IA de "no te entendí" (spec-23): sin ANTHROPIC_API_KEY queda apagada; lo loguea una vez.
  logAiRouterStatus();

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
