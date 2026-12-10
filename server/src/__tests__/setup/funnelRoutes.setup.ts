// Preparación de los tests de las rutas del tablero del embudo (spec-14 A1, proyecto vitest "embudo"): además de la
// frontera del embudo (setup/funnel.setup.ts), se aíslan los modelos que leen las pestañas. Router de /api,
// requireAuth, Zod, services, mappers y errorHandler corren reales. El entorno viene de setup/app.setup.ts.
import { beforeEach, vi } from 'vitest';

const board = await vi.hoisted(async () => import('../helpers/funnelBoardDbMocks.js'));
vi.mock('../../models/Prospect.js', () => board.fakeProspectModule);
vi.mock('../../models/ClienteCredito.js', () => board.fakeClienteCreditoModule);
vi.mock('../../models/Conversation.js', () => board.fakeConversationModule);
vi.mock('../../models/CampaignTouch.js', () => board.fakeCampaignTouchModule);
vi.mock('../../models/CampaignKeyword.js', () => board.fakeCampaignKeywordModule);
// spec-14 A5a: los nombres de estado y ciudad de "Datos del prospecto".
vi.mock('../../models/CoverageState.js', () => board.fakeCoverageStateModule);
vi.mock('../../models/CoverageCity.js', () => board.fakeCoverageCityModule);
// spec-32: las zonas de cobertura de las tarjetas.
vi.mock('../../models/CoverageCircle.js', () => board.fakeCoverageCircleModule);
// spec-14 A6b: los mensajes sin responder de la pestaña de atención.
vi.mock('../../models/Message.js', () => board.fakeMessageModule);
// spec-16: el crédito (nombre del CSV) de cada tarjeta.
vi.mock('../../models/Credit.js', () => board.fakeCreditModule);
// spec-17 C1b: los eventos a Meta del lead en su ficha.
vi.mock('../../models/MetaConversionEvent.js', () => board.fakeMetaConversionEventModule);
// spec-35: el mensaje neutro que recibe quien tenía la visita confirmada al bloquearlo.
vi.mock('../../services/whatsappMessage.service.js', () => board.fakeWhatsappModule);

beforeEach(() => {
  board.resetFunnelBoardDb();
});
