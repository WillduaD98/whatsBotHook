// Preparación del test del worker de la cola del webhook (proyecto vitest "worker", spec-14 línea base): se aísla solo la
// frontera (la cola en BD y el procesamiento del mensaje); el worker corre real.
import { vi } from 'vitest';

const fakes = await vi.hoisted(async () => import('../helpers/webhookWorkerMocks.js'));
vi.mock('../../models/WebhookEvent.js', () => fakes.fakeWebhookEventModule);
vi.mock('../../services/incomingMessage.service.js', () => fakes.fakeIncomingMessageModule);
vi.mock('node-cron', () => fakes.fakeCronModule);
