// La aplicación del CSV nuevo con su marca (spec-56 E1b-1, services/clientNumberApply.service.ts), sobre las BD falsas
// del proyecto "numeroCliente" (créditos con transacciones y la marca con índice único). Frontera falsa adicional: los
// lectores de "pasada en curso" de los dos barridos (su propio comportamiento se fija en los tests de cada barrido).
// Esperados del spec ("Notas del Revisor" 1, "Bordes del Revisor" 1, "Bordes de E1b" 4, decisiones del Arquitecto):
// - si otra carga tiene la marca vigente → 409 CARGA_EN_CURSO, sin tocar nada ni quitarle su marca;
// - antes de empezar espera a que terminen las pasadas en curso, revisando cada 1 s; si no terminan en 2 min → el
//   mismo 409 ("Diseño de E1b-1 aprobado", Tiempos: literales);
// - renueva la marca después de la espera y después de cada crédito; si la perdió → se detiene (error) sin seguir;
// - la marca se suelta siempre (también si truena); si soltarla falla, queda un log de error sin números.
// - spec-56 E1c "opción C" y sus precisiones: después de la carga y antes de soltar la marca se repite el paso de las
//   citas de cada crédito que cambió de número (cv ≠ cn), cada uno con su propia sesión; así una cita que el bot
//   escribió con cv a media carga termina en cn. Sin esos créditos no corre nada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sweeps = vi.hoisted(() => ({ reminderRunning: vi.fn(() => false), streakRunning: vi.fn(() => false) }));
vi.mock('../services/paymentReminderSweep.service.js', () => ({ isPaymentReminderSweepRunning: sweeps.reminderRunning }));
vi.mock('../services/creditStreakSweep.service.js', () => ({ isCreditStreakSweepRunning: sweeps.streakRunning }));

import { applyClientNumberCsv } from '../services/clientNumberApply.service.js';
import { docsOf, failOn, fakeCreditModule, givenDocs, migrationWrites, sessions } from './helpers/creditNumberMigrationStore.js';
import { givenSystemFlag, storedSystemFlags, systemFlagDb } from './helpers/systemFlagStore.js';

const ROW = { nombre: 'Ana', clabe: 'C1', referencia: 'R1' };
/** Dos créditos de hoy que cambian de número: 1234 → 7777 y 2222 → 6666. */
const PREPARED = {
  rows: [{ ...ROW, numeroCliente: '1234', numeroCredito: '7777' }, { ...ROW, numeroCliente: '2222', numeroCredito: '6666' }],
  originalRowIndexes: [0, 1],
  formatErrors: []
};

/** Los números de crédito guardados. */
function creditNumbers() {
  return docsOf({ model: 'Credit' }).map((doc) => doc.numeroCredito);
}

beforeEach(() => {
  sweeps.reminderRunning.mockReset().mockReturnValue(false);
  sweeps.streakRunning.mockReset().mockReturnValue(false);
  givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }, { numeroCredito: '2222' }] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('la marca al aplicar', () => {
  it('otra carga la tiene vigente → 409 CARGA_EN_CURSO, nada cambia y su marca se queda', async () => {
    const other = { key: 'CREDITS_UPLOAD', ownerId: 'otra-carga', expiresAt: new Date(Date.now() + 60_000) };
    givenSystemFlag({ flag: other });
    await expect(applyClientNumberCsv({ prepared: PREPARED })).rejects.toMatchObject({ status: 409, code: 'CARGA_EN_CURSO' });
    expect([creditNumbers(), storedSystemFlags()]).toStrictEqual([['1234', '2222'], [other]]);
  });

  // spec-56 E1c "opción C" (cambio declarado): una renovación más, antes de la pasada final de las citas.
  it('renueva después de la espera, de cada crédito y antes de la pasada final de citas (1 + 2 + 1), y al terminar la suelta', async () => {
    const result = await applyClientNumberCsv({ prepared: PREPARED });
    expect([result.migrados, systemFlagDb.updateOne.mock.calls.length, storedSystemFlags()]).toStrictEqual([2, 4, []]);
  });

  it('sin créditos que cambien de número: una sola renovación, antes de la carga', async () => {
    const prepared = { ...PREPARED, rows: [{ ...ROW, numeroCliente: '3456', numeroCredito: '8888' }], originalRowIndexes: [0] };
    await applyClientNumberCsv({ prepared });
    expect(systemFlagDb.updateOne.mock.calls.length).toBe(1);
  });

  it('pierde la marca tras el 1.er crédito → se detiene: el 2.º no cambia y no corre la carga', async () => {
    // La renovación tras la espera es la real; la que sigue al 1.er crédito ya no encuentra la marca de esta carga.
    const realRenew = systemFlagDb.updateOne.getMockImplementation();
    if (realRenew) systemFlagDb.updateOne.mockImplementationOnce(realRenew);
    systemFlagDb.updateOne.mockImplementationOnce(() => Promise.resolve({ matchedCount: 0, modifiedCount: 0 }));
    await expect(applyClientNumberCsv({ prepared: PREPARED })).rejects.toThrow();
    expect([creditNumbers(), systemFlagDb.updateOne.mock.calls.length]).toStrictEqual([['7777', '2222'], 2]);
  });

  it('truena en un crédito → la marca se suelta igual', async () => {
    failOn({ model: 'Message', call: 1 });
    await expect(applyClientNumberCsv({ prepared: PREPARED })).rejects.toThrow('fallo inyectado');
    expect(storedSystemFlags()).toStrictEqual([]);
  });

  it('soltarla falla → el resultado se queda y hay un log de error sin números', async () => {
    systemFlagDb.deleteOne.mockRejectedValueOnce(new Error('connection lost'));
    const logged: string[] = [];
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => logged.push(String(chunk)) > 0);
    const result = await applyClientNumberCsv({ prepared: PREPARED });
    const log = logged.join('');
    expect([result.migrados, log.includes('No se pudo soltar la marca de la carga de créditos'), ['1234', '7777', '2222', '6666'].filter((number) => log.includes(number))]).toStrictEqual([2, true, []]);
  });
});

describe('la espera a la pasada en curso de los barridos', () => {
  it('la pasada de recordatorios termina a los 3 s (revisa cada 1 s) → espera sin cambiar nada y luego aplica', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] });
    sweeps.reminderRunning.mockReturnValueOnce(true).mockReturnValueOnce(true).mockReturnValueOnce(true);
    const applying = applyClientNumberCsv({ prepared: PREPARED });
    await vi.advanceTimersByTimeAsync(2_999);
    const whileWaiting = creditNumbers();
    await vi.advanceTimersByTimeAsync(1);
    expect([whileWaiting, (await applying).migrados, creditNumbers()]).toStrictEqual([['1234', '2222'], 2, ['7777', '6666']]);
  });

  it('la pasada de racha no termina: a los 1:59 sigue esperando; a los 2:00 → 409, nada cambia y la marca se suelta', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] });
    sweeps.streakRunning.mockReturnValue(true);
    let outcome = 'esperando';
    const applying = applyClientNumberCsv({ prepared: PREPARED }).catch((error: unknown) => {
      outcome = 'rechazada';
      throw error;
    });
    const settled = expect(applying).rejects.toMatchObject({ status: 409, code: 'CARGA_EN_CURSO' });
    await vi.advanceTimersByTimeAsync(119_000);
    const before = outcome;
    await vi.advanceTimersByTimeAsync(1_000);
    await settled;
    expect([before, outcome, creditNumbers(), storedSystemFlags()]).toStrictEqual(['esperando', 'rechazada', ['1234', '2222'], []]);
  });
});

describe('la pasada final de las citas (spec-56 E1c, opción C)', () => {
  it('una cita que el bot escribe con cv durante la carga termina en cn; cada par con su propia sesión, cerrada', async () => {
    const realLoad = fakeCreditModule.Credit.bulkWrite.getMockImplementation();
    fakeCreditModule.Credit.bulkWrite.mockImplementationOnce((operations) => {
      givenDocs({ model: 'RenewalAppointment', docs: [{ tag: 'tardía', numeroCredito: '1234' }] });
      return realLoad ? realLoad(operations) : Promise.resolve({ upsertedCount: 0, modifiedCount: 0 });
    });
    await applyClientNumberCsv({ prepared: PREPARED });
    const finalPass = migrationWrites.filter(({ session }) => session !== null && session > 2);
    expect([docsOf({ model: 'RenewalAppointment' }), finalPass.map(({ model }) => model), sessions.map(({ ended }) => ended)]).toStrictEqual([
      [{ tag: 'tardía', numeroCredito: '7777' }],
      ['RenewalAppointment', 'RenewalAppointment'],
      [true, true, true, true]
    ]);
  });

  it('no toca las citas de un crédito que no cambió de número (se actualiza, o cn = cv)', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '3333', numeroCliente: '3456' }, { numeroCredito: '4444' }] });
    givenDocs({ model: 'RenewalAppointment', docs: [{ tag: 'actualizado', numeroCredito: '3333' }, { tag: 'mismo', numeroCredito: '4444' }] });
    const rows = [{ ...ROW, numeroCliente: '3456', numeroCredito: '3333' }, { ...ROW, numeroCliente: '4444', numeroCredito: '4444' }];
    await applyClientNumberCsv({ prepared: { rows, originalRowIndexes: [0, 1], formatErrors: [] } });
    expect([docsOf({ model: 'RenewalAppointment' }), migrationWrites.filter(({ model }) => model === 'RenewalAppointment')]).toStrictEqual([
      [{ tag: 'actualizado', numeroCredito: '3333' }, { tag: 'mismo', numeroCredito: '4444' }],
      []
    ]);
  });

  it('sin créditos que cambien de número → no corre: ninguna sesión ni escritura de citas', async () => {
    const prepared = { ...PREPARED, rows: [{ ...ROW, numeroCliente: '3456', numeroCredito: '8888' }], originalRowIndexes: [0] };
    await applyClientNumberCsv({ prepared });
    expect([sessions.length, migrationWrites.length]).toStrictEqual([0, 0]);
  });
});
