// Preparación del test del arranque del server (proyecto vitest "arranque", spec-14 A4a ronda 3): se aíslan la BD, la
// siembra, el worker y la app; index.ts corre real. El entorno viene de setup/app.setup.ts.
import { vi } from 'vitest';

const fakes = await vi.hoisted(async () => import('../helpers/serverStartMocks.js'));
vi.mock('../../config/db.js', () => ({ connectDB: fakes.serverStart.connectDB }));
vi.mock('../../services/mediaFolders.service.js', () => ({ ensureMediaFolders: fakes.serverStart.ensureMediaFolders }));
vi.mock('../../services/campaignKeyword.service.js', () => ({ seedCampaignKeywords: fakes.serverStart.seedCampaignKeywords }));
vi.mock('../../services/loyaltyLevel.service.js', () => ({ seedLoyaltyLevels: fakes.serverStart.seedLoyaltyLevels }));
vi.mock('../../services/nonWorkingDay.service.js', () => ({ loadCalendarOverrides: fakes.serverStart.loadCalendarOverrides }));
vi.mock('../../services/webhookWorker.service.js', () => ({ startWebhookWorker: fakes.serverStart.startWebhookWorker }));
vi.mock('../../services/asesorSweep.service.js', () => ({ startAsesorSweep: fakes.serverStart.startAsesorSweep }));
vi.mock('../../services/metaEventsWorker.service.js', () => ({ startMetaEventsWorker: fakes.serverStart.startMetaEventsWorker }));
vi.mock('../../services/creditStreakSweep.service.js', () => ({ startCreditStreakSweep: fakes.serverStart.startCreditStreakSweep }));
vi.mock('../../services/paymentReminderSweep.service.js', () => ({ startPaymentReminderSweep: fakes.serverStart.startPaymentReminderSweep }));
vi.mock('../../services/prospectPurgeSweep.service.js', () => ({ startProspectPurgeSweep: fakes.serverStart.startProspectPurgeSweep }));
vi.mock('../../services/prospectPhotosSweep.service.js', () => ({ startProspectPhotosSweep: fakes.serverStart.startProspectPhotosSweep }));
vi.mock('../../services/prospectReminderSweep.service.js', () => ({ startProspectReminderSweep: fakes.serverStart.startProspectReminderSweep }));
vi.mock('../../services/aiRouter.service.js', () => ({ logAiRouterStatus: fakes.serverStart.logAiRouterStatus }));
vi.mock('../../app.js', () => ({ createApp: fakes.serverStart.createApp }));
