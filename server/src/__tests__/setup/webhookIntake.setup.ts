// Preparación compartida de los tests del handler POST /webhook (proyecto vitest "webhook", spec-07): se aísla solo la
// frontera (cola en BD, worker y estatus en BD); mapper, service de encolado y normalizeTo corren reales. El entorno
// de prueba (config/env, dotenv neutralizado) viene de setup/app.setup.ts, que este proyecto carga antes. Los tests
// leen la frontera falsa importando helpers/webhookIntakeMocks.ts.
import { vi } from 'vitest';

const fakes = await vi.hoisted(async () => import('../helpers/webhookIntakeMocks.js'));
vi.mock('../../models/WebhookEvent.js', () => fakes.fakeWebhookEventModule);
vi.mock('../../services/webhookWorker.service.js', () => fakes.fakeWebhookWorkerModule);
vi.mock('../../services/context.service.js', () => fakes.fakeContextServiceModule);
