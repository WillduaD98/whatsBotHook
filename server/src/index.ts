// Arranque del server: conecta la BD, siembra las palabras de campaña y los niveles iniciales, inicia el worker del webhook, el
// barrido de la cola de atención, el del aviso de fotos de prospectos y el worker de eventos a Meta, y levanta Express.
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { privateMediaPath, uploadsPath } from "./config/paths.js";
import { ensureMediaFolders } from "./services/mediaFolders.service.js";
import { PUBLIC_UPLOAD_SUBDIRS } from "./shared/uploads.constants.js";
import { logAiRouterStatus } from "./services/aiRouter.service.js";
import { startAsesorSweep } from "./services/asesorSweep.service.js";
import { startCreditStreakSweep } from "./services/creditStreakSweep.service.js";
import { startMetaEventsWorker } from "./services/metaEventsWorker.service.js";
import { startProspectPurgeSweep } from "./services/prospectPurgeSweep.service.js";
import { seedCampaignKeywords } from "./services/campaignKeyword.service.js";
import { seedLoyaltyLevels } from "./services/loyaltyLevel.service.js";
import { loadCalendarOverrides } from "./services/nonWorkingDay.service.js";
import { startProspectPhotosSweep } from "./services/prospectPhotosSweep.service.js";
import { startPaymentReminderSweep } from "./services/paymentReminderSweep.service.js";
import { startProspectReminderSweep } from "./services/prospectReminderSweep.service.js";
import { startWebhookWorker } from "./services/webhookWorker.service.js";
import { createLogger } from "./utils/logger.js";
import { toSafeErrorFields } from "./utils/safeError.js";

const log = createLogger("server");

async function main() {
  // Carpetas de media (spec-61): con el disco de Render vacío se crean aquí; si no hay permiso, el server no arranca.
  await ensureMediaFolders({ privateMediaPath, uploadsPath, publicSubdirs: PUBLIC_UPLOAD_SUBDIRS });

  await connectDB();

  // Siembra las palabras de campaña iniciales si faltan (spec-06; idempotente) antes de atender mensajes.
  await seedCampaignKeywords();

  // Siembra los niveles iniciales del cliente solo si el catálogo está vacío (spec-55 E1; después se editan en el panel).
  await seedLoyaltyLevels();

  // Calendario único (spec-50 E1): carga los días inhábiles que WD cambió a mano antes de que corra la racha, los
  // vencimientos o los mensajes. Si falla, el server no arranca (con un calendario incompleto contaría mal los
  // atrasos).
  await loadCalendarOverrides();

  // Iniciar el worker de la cola de webhooks (barrido de eventos pendientes).
  // Con await: primero recupera los eventos que quedaron a medias por un reinicio y solo después
  // el servidor empieza a recibir webhooks (app.listen), para no procesar nada dos veces.
  await startWebhookWorker();

  // Barrido de la cola de atención (spec-14 A4a): primera pasada ahora y luego periódica. Si falla, no se escucha.
  await startAsesorSweep();

  // Aviso de fotos faltantes de prospectos (spec-20): cada 15 s; si una pasada falla, solo se loguea (no detiene).
  await startProspectPhotosSweep();

  // Recordatorios a prospectos atorados (spec-53): cada 5 min; si una pasada falla, solo se loguea (no detiene).
  await startProspectReminderSweep();

  // Eventos del Embudo a Meta (spec-17): un tic por minuto; si faltan sus variables, queda apagado (lo loguea una vez).
  startMetaEventsWorker();

  // Racha automática (spec-33): reinicios al 3.er día hábil sin pagar y efectos pendientes, periódico.
  startCreditStreakSweep();

  // Recordatorios automáticos de pago (spec-50 E3): cada 5 min en día hábil, ventanas de 9:00 a 12:00 y de 18:00 a
  // 20:00, desde el día hábil siguiente al primer arranque (R1). Si no se puede leer ese día, el server no arranca; si
  // una pasada falla, solo se loguea (no detiene).
  await startPaymentReminderSweep();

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
