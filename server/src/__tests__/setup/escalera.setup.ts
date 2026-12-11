// Preparación compartida de los tests de la escalera de processIncomingMessage (spec-03c; proyecto vitest
// "escalera"): entorno mínimo para config/env.ts y los colaboradores aislados (WD 2026-11-11): whatsappMessage.service (spec-34),
// media.service, context.service, flows/*, campaignTouch.service y campaignKeyword.service (spec-06: el catálogo de
// palabras activas sale de BD), conservando sus exports puros. Antes este bloque estaba copiado en cada
// incomingMessage.*.test.ts; vitest aplica los `vi.mock` de setupFiles a cada archivo del proyecto. Los tests leen los colaboradores falsos importando `incomingMocks` de helpers/incomingMessageMocks.ts.
import { vi } from 'vitest';
import type { OriginalModule } from '../helpers/moduleMocks.types.js';

// config/env.ts exige estas variables al importarse; dotenv neutralizado: nunca se carga el .env real (§14).
vi.hoisted(() => {
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/incoming-message-test';
  process.env.JWT_SECRET = 'test-jwt-secret-incoming';
});
vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

// Una sola instancia de los colaboradores falsos para todo el archivo (estable entre vi.resetModules).
const { withMocks } = await vi.hoisted(async () => import('../helpers/incomingMessageMocks.js'));
vi.mock('../../services/whatsappMessage.service.js', async (orig) => withMocks({ group: 'whatsapp', original: await orig<OriginalModule>() }));
vi.mock('../../services/media.service.js', async (orig) => withMocks({ group: 'media', original: await orig<OriginalModule>() }));
vi.mock('../../services/inboundMediaQuota.service.js', async (orig) => withMocks({ group: 'mediaQuota', original: await orig<OriginalModule>() }));
vi.mock('../../services/context.service.js', async (orig) => withMocks({ group: 'context', original: await orig<OriginalModule>() }));
vi.mock('../../flows/pilotoPago.flow.js', async (orig) => withMocks({ group: 'pilotoPago', original: await orig<OriginalModule>() }));
vi.mock('../../flows/pilotoRacha.flow.js', async (orig) => withMocks({ group: 'pilotoRacha', original: await orig<OriginalModule>() }));
vi.mock('../../flows/renovacion.flow.js', async (orig) => withMocks({ group: 'renovacion', original: await orig<OriginalModule>() }));
// spec-14 A4a: la atención personalizada reemplaza al flujo de asesor; el flujo y sus escrituras (contador de "no
// entendí") se aíslan, sus piezas puras quedan reales.
vi.mock('../../flows/attention.flow.js', async (orig) => withMocks({ group: 'attention', original: await orig<OriginalModule>() }));
vi.mock('../../services/attention.service.js', async (orig) => withMocks({ group: 'attentionService', original: await orig<OriginalModule>() }));
vi.mock('../../services/asesorQueue.service.js', async (orig) => withMocks({ group: 'asesorQueue', original: await orig<OriginalModule>() }));
vi.mock('../../flows/cliente.flow.js', async (orig) => withMocks({ group: 'cliente', original: await orig<OriginalModule>() }));
vi.mock('../../flows/faq.flow.js', async (orig) => withMocks({ group: 'faq', original: await orig<OriginalModule>() }));
// spec-11: todos los exports de flows/prospect.flow.ts se aíslan (no queda ninguno puro que conservar).
vi.mock('../../flows/prospect.flow.js', () => withMocks({ group: 'prospect', original: {} }));
vi.mock('../../services/clienteCredito.service.js', async (orig) => withMocks({ group: 'clienteCredito', original: await orig<OriginalModule>() }));
vi.mock('../../services/campaignTouch.service.js', async (orig) => withMocks({ group: 'campaignTouch', original: await orig<OriginalModule>() }));
vi.mock('../../services/campaignKeyword.service.js', async (orig) => withMocks({ group: 'campaignKeyword', original: await orig<OriginalModule>() }));
// spec-23: la IA nunca se llama de verdad; cada caso decide el destino.
vi.mock('../../services/aiRouter.service.js', async (orig) => withMocks({ group: 'aiRouter', original: await orig<OriginalModule>() }));
// spec-14 H1: la entrada al embudo busca si quien escribe ya fue prospecto (el resto del embudo está en funnel.setup.ts).
const funnel = await vi.hoisted(async () => import('../helpers/funnelDbMocks.js'));
vi.mock('../../models/Prospect.js', () => funnel.fakeProspectSourceModule);
