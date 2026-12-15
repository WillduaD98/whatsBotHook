// Preparación de los tests del cambio de número y de la carga con el formato nuevo (proyecto vitest "numeroCliente",
// spec-56 E1b-2): los seis modelos que tocan salen de la BD falsa helpers/creditNumberMigrationStore.ts y
// `mongoose.startSession` da su sesión falsa con commit y abort (lo demás de mongoose queda real). Services, mappers,
// controller y middleware de upload corren reales. Cada caso arranca con la BD vacía y sin fallos.
import { beforeEach, vi } from 'vitest';

const store = await vi.hoisted(async () => import('../helpers/creditNumberMigrationStore.js'));
// spec-55 E3b-2: la captura de la renovación agrega sus lecturas y escrituras a los mismos modelos falsos.
await vi.hoisted(async () => import('../helpers/renewalCaptureStore.js'));
vi.mock('../../models/Credit.js', () => store.fakeCreditModule);
vi.mock('../../models/CreditPayment.js', () => store.fakeCreditPaymentModule);
vi.mock('../../models/PaymentReminderLog.js', () => store.fakePaymentReminderLogModule);
vi.mock('../../models/Message.js', () => store.fakeMessageModule);
vi.mock('../../models/RenovacionCita.js', () => store.fakeRenewalAppointmentModule);
vi.mock('../../models/ClienteCredito.js', () => store.fakeClienteCreditoModule);
// spec-56 E1b-1: la marca de "carga de créditos en curso" (helpers/systemFlagStore.ts) que leen el 409 de las rutas
// del panel y los barridos. Cada caso arranca sin marca (ninguna carga en curso).
const systemFlags = await vi.hoisted(async () => import('../helpers/systemFlagStore.js'));
vi.mock('../../models/SystemFlag.js', () => systemFlags.fakeSystemFlagModule);
// Solo `startSession` es falso: el resto de la instancia de mongoose (Schema, model, Types) sigue siendo la real.
vi.mock('mongoose', async (importOriginal) => {
  const actual = await importOriginal<typeof import('mongoose')>();
  const instance: typeof actual.default = Object.create(actual.default);
  return { ...actual, default: Object.assign(instance, { startSession: store.startSession }) };
});

beforeEach(() => {
  // Los métodos falsos tienen su implementación fija en el store: solo se limpia su historial (no resetAllMocks).
  vi.clearAllMocks();
  store.resetCreditNumberMigrationDb();
  systemFlags.resetSystemFlags();
});
