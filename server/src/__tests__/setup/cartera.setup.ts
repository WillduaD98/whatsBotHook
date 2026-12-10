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
vi.mock('node-cron', () => cron.fakeCronModule);

beforeEach(() => {
  // vitest 4 (spec-39): `restoreAllMocks` ya no regresa los `vi.fn` a su implementación inicial; un caso que hacía
  // fallar la BD (`findOne` que rechaza) se pasaba al siguiente. Primero todo `vi.fn` vuelve a su inicio; luego cada
  // store se vacía y pone sus valores base.
  vi.resetAllMocks();
  payments.resetCreditPaymentDb();
  profiles.resetStreakProfiles();
  cron.sweepBoundary.schedule.mockReset();
});
