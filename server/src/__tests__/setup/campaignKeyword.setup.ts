// Preparación compartida de los tests del catálogo de palabras de campaña (spec-06, proyecto vitest "campanas"):
// se aísla solo la BD (modelos CampaignKeyword y CampaignTouch); mappers, service, controller y requireAuth corren
// reales. El entorno de prueba (config/env, dotenv neutralizado) viene de setup/app.setup.ts, que este proyecto
// carga antes. Los tests leen la BD falsa importando helpers/campaignKeywordDbMocks.ts.
import { vi } from 'vitest';

const fakes = await vi.hoisted(async () => import('../helpers/campaignKeywordDbMocks.js'));
vi.mock('../../models/CampaignKeyword.js', () => fakes.fakeCampaignKeywordModule);
vi.mock('../../models/CampaignTouch.js', () => fakes.fakeCampaignTouchModule);
