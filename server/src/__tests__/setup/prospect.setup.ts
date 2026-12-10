// Preparación compartida de los tests del flujo de prospectos (spec-11; proyecto vitest "prospectos"): se aísla
// solo la frontera (modelo Prospect, modelos de cobertura, envíos de WhatsApp, "pedir ubicación", context.service y,
// desde spec-12, la lectura del archivo descargado; desde spec-35, la Cartera y la cascada del bloqueo).
// Flujo, prospect.service, coverageTree.service, mappers y flows/_shared corren reales. Los tests leen la frontera
// falsa importando helpers/prospectFlowMocks.ts y helpers/coverageDbMocks.ts.
import { vi } from 'vitest';

const flow = await vi.hoisted(async () => import('../helpers/prospectFlowMocks.js'));
const coverage = await vi.hoisted(async () => import('../helpers/coverageDbMocks.js'));

vi.mock('../../models/Prospect.js', () => flow.fakeProspectModule);
vi.mock('../../services/whatsappMessage.service.js', () => flow.fakeWhatsappModule);
vi.mock('../../flows/prospectLocationRequest.flow.js', () => flow.fakeLocationRequestModule);
vi.mock('../../services/context.service.js', () => flow.fakeContextModule);
vi.mock('../../services/prospectMedia.service.js', () => flow.fakeProspectMediaModule);
// spec-35: la detección de morosos y la cascada del bloqueo (soltar la conversación y cancelar eventos a Meta).
vi.mock('../../services/portfolio.service.js', () => flow.fakePortfolioModule);
vi.mock('../../models/Conversation.js', () => flow.fakeConversationModule);
vi.mock('../../models/MetaConversionEvent.js', () => flow.fakeMetaConversionEventModule);
vi.mock('../../models/CoverageState.js', () => coverage.fakeCoverageStateModule);
vi.mock('../../models/CoverageCity.js', () => coverage.fakeCoverageCityModule);
vi.mock('../../models/CoverageCircle.js', () => coverage.fakeCoverageCircleModule);
