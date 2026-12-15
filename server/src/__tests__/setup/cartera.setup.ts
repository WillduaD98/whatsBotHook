// Preparación de los tests de la cartera y la racha automática (proyecto vitest "cartera", spec-33): se aíslan los
// modelos CreditPayment (helpers/creditPaymentStore.ts) y ClienteCredito (helpers/clienteCreditoStreakStore.ts), con la
// semántica de Mongo que usan, y el programador node-cron (el mismo fake de setup/asesorSweep.setup.ts: el tick se corre
// a mano). Services y mappers corren reales. Cada caso arranca con las dos BD vacías.
import { beforeEach, vi } from 'vitest';

const payments = await vi.hoisted(async () => import('../helpers/creditPaymentStore.js'));
const profiles = await vi.hoisted(async () => import('../helpers/clienteCreditoStreakStore.js'));
const cron = await vi.hoisted(async () => import('../helpers/asesorSweepMocks.js'));
vi.mock('../../models/CreditPayment.js', () => payments.fakeCreditPaymentModule);
vi.mock('../../models/ClienteCredito.js', () => profiles.fakeClienteCreditoStreakModule);
// spec-55 E3b-1: la racha encuentra el perfil también por el NumeroCliente del crédito (Credit.findOne del crédito).
vi.mock('../../models/Credit.js', () => profiles.fakeCreditStreakModule);
vi.mock('node-cron', () => cron.fakeCronModule);
// spec-56 E1b-1: la marca de "carga de créditos en curso" (helpers/systemFlagStore.ts) que leen el 409 de las rutas
// del panel y los barridos. Cada caso arranca sin marca (ninguna carga en curso).
const systemFlags = await vi.hoisted(async () => import('../helpers/systemFlagStore.js'));
vi.mock('../../models/SystemFlag.js', () => systemFlags.fakeSystemFlagModule);

beforeEach(() => {
  // vitest 4 (spec-39): `restoreAllMocks` ya no regresa los `vi.fn` a su implementación inicial; un caso que hacía
  // fallar la BD (`findOne` que rechaza) se pasaba al siguiente. Primero todo `vi.fn` vuelve a su inicio; luego cada
  // store se vacía y pone sus valores base.
  vi.resetAllMocks();
  payments.resetCreditPaymentDb();
  profiles.resetStreakProfiles();
  systemFlags.resetSystemFlags();
  cron.sweepBoundary.schedule.mockReset();
});
