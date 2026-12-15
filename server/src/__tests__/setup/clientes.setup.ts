// Preparación compartida de los tests del módulo de clientes (spec-03c; proyecto vitest "clientes", spec-05 1b) y,
// desde spec-08, de los controllers del panel que se quedan y de los flows de asesor y menú principal: se aísla solo
// la frontera (modelos de Mongo, envío de WhatsApp, config, uploads en un tmp dir (ahí viven las imágenes de los niveles, spec-55 E2) y pausas); services y
// flows corren reales encima. Antes este bloque estaba copiado en cada archivo del grupo; vitest aplica los
// `vi.mock` de setupFiles a cada archivo del proyecto. Los tests leen la frontera falsa importando
// helpers/clienteModuleMocks.ts. spec-35: el bloqueo de contactos (sello del chat) usa la BD falsa de
// helpers/contactBlockStore.ts; cada caso arranca sin bloqueos.
import { beforeEach, vi } from 'vitest';
import type { OriginalModule } from '../helpers/moduleMocks.types.js';

const harness = await vi.hoisted(async () => import('../helpers/clienteModuleMocks.js'));
const blocks = await vi.hoisted(async () => import('../helpers/contactBlockStore.js'));
vi.mock('../../models/ContactBlock.js', () => blocks.fakeContactBlockModule);
vi.mock('../../models/ContactBlockChange.js', () => blocks.fakeContactBlockChangeModule);
// spec-48 A4: los intentos fallidos de verificación (helpers/verificationAttemptStore.ts); cada caso arranca sin intentos.
const attempts = await vi.hoisted(async () => import('../helpers/verificationAttemptStore.js'));
vi.mock('../../models/ClienteVerificationAttempt.js', () => attempts.fakeVerificationAttemptModule);
// spec-50 E3: la bitácora de recordatorios de pago (helpers/paymentReminderLogStore.ts): el botón "Recordatorio" de la
// Cartera reclama su turno ahí antes de mandar. Cada caso arranca sin filas.
const reminderLog = await vi.hoisted(async () => import('../helpers/paymentReminderLogStore.js'));
vi.mock('../../models/PaymentReminderLog.js', () => reminderLog.fakePaymentReminderLogModule);
// spec-55 E1: el catálogo de niveles del panel 🔥 Piloto (helpers/loyaltyLevelStore.ts). Cada caso arranca vacío.
const loyaltyLevels = await vi.hoisted(async () => import('../helpers/loyaltyLevelStore.js'));
vi.mock('../../models/LoyaltyLevel.js', () => loyaltyLevels.fakeLoyaltyLevelModule);
// spec-56 E1b-1: la marca de "carga de créditos en curso" (helpers/systemFlagStore.ts) que leen el 409 de las rutas
// del panel y los barridos. Cada caso arranca sin marca (ninguna carga en curso).
const systemFlags = await vi.hoisted(async () => import('../helpers/systemFlagStore.js'));
vi.mock('../../models/SystemFlag.js', () => systemFlags.fakeSystemFlagModule);

beforeEach(() => {
  blocks.resetContactBlockDb();
  attempts.resetVerificationAttempts();
  reminderLog.resetReminderLog();
  loyaltyLevels.resetLoyaltyLevels();
  systemFlags.resetSystemFlags();
});
vi.mock('../../config/env.js', () => harness.mockedModule({ module: 'env', original: {} }));
// spec-34: el envío por WhatsApp vive en tres módulos; los tres llevan los mismos envíos falsos.
vi.mock('../../services/whatsappMessage.service.js', async (orig) => harness.mockedModule({ module: 'whatsapp', original: await orig<OriginalModule>() }));
vi.mock('../../services/whatsappTemplates.service.js', async (orig) => harness.mockedModule({ module: 'whatsapp', original: await orig<OriginalModule>() }));
vi.mock('../../services/whatsappMediaUpload.service.js', async (orig) => harness.mockedModule({ module: 'whatsapp', original: await orig<OriginalModule>() }));
vi.mock('../../models/Conversation.js', async (orig) => harness.mockedModule({ module: 'conversation', original: await orig<OriginalModule>() }));
vi.mock('../../models/Message.js', async (orig) => harness.mockedModule({ module: 'message', original: await orig<OriginalModule>() }));
vi.mock('../../models/Credit.js', async (orig) => harness.mockedModule({ module: 'credit', original: await orig<OriginalModule>() }));
vi.mock('../../models/ClienteCredito.js', async (orig) => harness.mockedModule({ module: 'clienteCredito', original: await orig<OriginalModule>() }));
vi.mock('../../models/PaymentProof.js', async (orig) => harness.mockedModule({ module: 'paymentProof', original: await orig<OriginalModule>() }));
vi.mock('../../utils/sleep.js', async (orig) => harness.mockedModule({ module: 'sleep', original: await orig<OriginalModule>() }));
vi.mock('../../config/paths.js', async (orig) => harness.mockedModule({ module: 'paths', original: await orig<OriginalModule>() }));
vi.mock('../../models/Prospect.js', async (orig) => harness.mockedModule({ module: 'prospect', original: await orig<OriginalModule>() }));
vi.mock('../../models/RenovacionCita.js', async (orig) => harness.mockedModule({ module: 'renovacionCita', original: await orig<OriginalModule>() }));
vi.mock('../../models/CreditPhoneChange.js', async (orig) => harness.mockedModule({ module: 'creditPhoneChange', original: await orig<OriginalModule>() }));
