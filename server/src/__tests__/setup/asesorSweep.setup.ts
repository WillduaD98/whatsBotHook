// Preparación de los tests de la cola de atención y su barrido (proyecto vitest "barrido", spec-14 A4a ronda 3): se
// aíslan Conversation y node-cron; asesorQueue.service, asesorSweep.service y sus constructores puros corren reales.
import { vi } from 'vitest';

const fakes = await vi.hoisted(async () => import('../helpers/asesorSweepMocks.js'));
vi.mock('../../models/Conversation.js', () => fakes.fakeConversationModule);
vi.mock('node-cron', () => fakes.fakeCronModule);
