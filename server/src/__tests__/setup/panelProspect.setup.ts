// Preparación compartida de los tests de la confirmación de la visita desde el panel (spec-12, proyecto vitest
// "panelProspectos"): se aísla solo la frontera (los modelos que leen y escriben las rutas, el envío por WhatsApp y el
// historial). Router de /api, requireAuth, Zod, service, mappers, confirmProspectVisitAndNotify y errorHandler corren reales.
// El entorno de prueba (config/env, dotenv neutralizado) viene de setup/app.setup.ts, que este proyecto carga antes.
import { vi } from 'vitest';
import type { ContextServiceModule, WhatsappServiceModule } from '../helpers/panelProspectTest.types.js';

const fakes = await vi.hoisted(async () => import('../helpers/panelProspectDbMocks.js'));
vi.mock('../../models/Prospect.js', () => fakes.fakeProspectModule);
vi.mock('../../models/ProspectVisitChange.js', () => fakes.fakeProspectVisitChangeModule);
vi.mock('../../models/Conversation.js', () => fakes.fakeConversationModule);
vi.mock('../../models/CampaignTouch.js', () => fakes.fakeCampaignTouchModule);
vi.mock('../../models/CampaignKeyword.js', () => fakes.fakeCampaignKeywordModule);
vi.mock('../../models/CoverageState.js', () => fakes.fakeCoverageStateModule);
vi.mock('../../models/CoverageCity.js', () => fakes.fakeCoverageCityModule);
// Solo se reemplaza lo que manda C2; el resto de cada módulo queda real (lo importan otras rutas de /api).
vi.mock('../../services/whatsappMessage.service.js', async (importOriginal) => ({
  ...(await importOriginal<WhatsappServiceModule>()),
  sendText: fakes.panelProspectDb.sendText
}));
vi.mock('../../services/context.service.js', async (importOriginal) => ({
  ...(await importOriginal<ContextServiceModule>()),
  saveOutgoingMessage: fakes.panelProspectDb.saveOutgoingMessage
}));
