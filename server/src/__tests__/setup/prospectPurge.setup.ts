// Preparación de los tests de la limpieza de prospectos inactivos (proyecto vitest "limpieza", spec-34): se aíslan los
// modelos que lee o borra (helpers/prospectPurgeDb.ts, con la semántica de Mongo que usan), la bandera del env, el
// borrado de archivos (helpers/prospectPurgeMocks.ts) y node-cron (el mismo fake de setup/asesorSweep.setup.ts); desde
// spec-35, el bloqueo de contactos (helpers/contactBlockStore.ts: un bloqueado activo no se borra). Services y mappers
// corren reales. Cada caso arranca con la BD vacía, sin bloqueos y la bandera apagada.
import { beforeEach, vi } from 'vitest';

const db = await vi.hoisted(async () => import('../helpers/prospectPurgeDb.js'));
const mocks = await vi.hoisted(async () => import('../helpers/prospectPurgeMocks.js'));
const cron = await vi.hoisted(async () => import('../helpers/asesorSweepMocks.js'));
const blocks = await vi.hoisted(async () => import('../helpers/contactBlockStore.js'));
vi.mock('../../models/Conversation.js', () => db.fakeConversationModule);
vi.mock('../../models/ClienteCredito.js', () => db.fakePurgeModules.clienteCredito);
vi.mock('../../models/Credit.js', () => db.fakePurgeModules.credit);
vi.mock('../../models/PaymentProof.js', () => db.fakePurgeModules.paymentProof);
vi.mock('../../models/RenovacionCita.js', () => db.fakePurgeModules.renewal);
vi.mock('../../models/AdReferral.js', () => db.fakePurgeModules.adReferral);
vi.mock('../../models/FunnelStageChange.js', () => db.fakePurgeModules.stageChange);
vi.mock('../../models/Prospect.js', () => db.fakePurgeModules.prospect);
vi.mock('../../models/FunnelLead.js', () => db.fakePurgeModules.funnelLead);
vi.mock('../../models/Message.js', () => db.fakePurgeModules.message);
vi.mock('../../models/MetaConversionEvent.js', () => db.fakePurgeModules.metaEvent);
vi.mock('../../models/CampaignTouch.js', () => db.fakePurgeModules.campaignTouch);
vi.mock('../../models/ProspectVisitChange.js', () => db.fakePurgeModules.visitChange);
vi.mock('../../models/ClienteVerificationAttempt.js', () => db.fakePurgeModules.verificationAttempt);
vi.mock('../../models/CoverageCircle.js', () => db.fakePurgeModules.coverageCircle);
vi.mock('../../models/CoverageState.js', () => db.fakePurgeModules.coverageState);
vi.mock('../../models/CoverageCity.js', () => db.fakePurgeModules.coverageCity);
vi.mock('../../models/ProspectArchive.js', () => db.fakePurgeModules.prospectArchive);
vi.mock('../../config/env.js', () => mocks.fakeEnvModule);
vi.mock('../../services/media.service.js', () => mocks.fakeMediaModule);
vi.mock('node-cron', () => cron.fakeCronModule);
vi.mock('../../models/ContactBlock.js', () => blocks.fakeContactBlockModule);

beforeEach(() => {
  db.resetPurgeDb();
  blocks.resetContactBlockDb();
  mocks.resetPurgeMocks();
  cron.sweepBoundary.schedule.mockReset();
});
