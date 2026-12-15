// Cambio de número de un crédito con su historial (spec-56 E1b-2, services/clientNumberMigration.service.ts), sobre la BD
// falsa con transacciones (helpers/creditNumberMigrationStore.ts, proyecto "numeroCliente"). Esperados del spec
// ("Migración: decisiones técnicas", "Notas del Revisor" 2, "Bordes de E1b" 7, H1):
// - de cv a cn pasan la cartera, la bitácora de recordatorios (y su `hookOnceKey`, que hoy es el número de crédito), los
//   mensajes, todas las citas (abiertas y cerradas), el perfil del piloto (con su número de cliente = cv) y al final el
//   crédito (con su número de cliente = cv); lo de otros créditos no se toca;
// - en ese orden, todo con la misma sesión, y la sesión se cierra;
// - con cn = cv solo el perfil y el crédito reciben su número de cliente;
// - si algo truena o el crédito ya no está en cv sin número de cliente (H1), nada de ese crédito cambia y el error sube.
import { describe, expect, it } from 'vitest';
import { docsOf, failOn, givenDocs, migrationWrites, sessions } from './helpers/creditNumberMigrationStore.js';
import { migrateCreditNumber } from '../services/clientNumberMigration.service.js';

/** El historial del crédito 1234 (sin número de cliente todavía) y el del crédito 5555 de otra persona. */
function givenHistoryOf1234(): void {
  givenDocs({ model: 'Credit', docs: [{ tag: 'c', numeroCredito: '1234' }, { tag: 'otro', numeroCredito: '5555' }] });
  givenDocs({ model: 'CreditPayment', docs: [{ tag: 'p', numeroCredito: '1234' }, { tag: 'otro', numeroCredito: '5555' }] });
  givenDocs({ model: 'PaymentReminderLog', docs: [{ tag: 'r1', numeroCredito: '1234' }, { tag: 'gancho', numeroCredito: '1234', hookOnceKey: '1234' }, { tag: 'otro', numeroCredito: '5555', hookOnceKey: '5555' }] });
  givenDocs({ model: 'Message', docs: [{ tag: 'm', numeroCredito: '1234' }, { tag: 'otro', numeroCredito: '5555' }] });
  givenDocs({ model: 'RenewalAppointment', docs: [{ tag: 'abierta', numeroCredito: '1234' }, { tag: 'cerrada', numeroCredito: '1234' }, { tag: 'otro', numeroCredito: '5555' }] });
  givenDocs({ model: 'ClienteCredito', docs: [{ tag: 'perfil', numeroCredito: '1234', waId: '525512345678' }, { tag: 'otro', numeroCredito: '5555', waId: '525599990000' }] });
}

/** Lo guardado de todos los modelos, para comparar antes y después. */
function snapshot() {
  return (['Credit', 'CreditPayment', 'PaymentReminderLog', 'Message', 'RenewalAppointment', 'ClienteCredito'] as const).map((model) => docsOf({ model }));
}

describe('migrateCreditNumber · de cv a cn', () => {
  it('todo el historial de 1234 pasa a 7777; el crédito y el perfil reciben 1234 como número de cliente; 5555 igual', async () => {
    givenHistoryOf1234();
    await migrateCreditNumber({ from: '1234', to: '7777', clientNumber: '1234' });
    expect(snapshot()).toStrictEqual([
      [{ tag: 'c', numeroCredito: '7777', numeroCliente: '1234' }, { tag: 'otro', numeroCredito: '5555' }],
      [{ tag: 'p', numeroCredito: '7777' }, { tag: 'otro', numeroCredito: '5555' }],
      [{ tag: 'r1', numeroCredito: '7777' }, { tag: 'gancho', numeroCredito: '7777', hookOnceKey: '7777' }, { tag: 'otro', numeroCredito: '5555', hookOnceKey: '5555' }],
      [{ tag: 'm', numeroCredito: '7777' }, { tag: 'otro', numeroCredito: '5555' }],
      [{ tag: 'abierta', numeroCredito: '7777' }, { tag: 'cerrada', numeroCredito: '7777' }, { tag: 'otro', numeroCredito: '5555' }],
      [{ tag: 'perfil', numeroCredito: '7777', waId: '525512345678', numeroCliente: '1234' }, { tag: 'otro', numeroCredito: '5555', waId: '525599990000' }]
    ]);
  });

  it('en orden (cartera → bitácora y gancho → mensajes → citas → perfil → crédito), todo en la misma sesión, que se cierra', async () => {
    givenHistoryOf1234();
    await migrateCreditNumber({ from: '1234', to: '7777', clientNumber: '1234' });
    expect(migrationWrites.map(({ model, session }) => [model, session])).toStrictEqual([
      ['CreditPayment', 1],
      ['PaymentReminderLog', 1],
      ['PaymentReminderLog', 1],
      ['Message', 1],
      ['RenewalAppointment', 1],
      ['ClienteCredito', 1],
      ['Credit', 1]
    ]);
    expect(sessions.map((session) => session.ended)).toStrictEqual([true]);
  });

  it('con cn = cv solo el perfil y el crédito reciben su número de cliente', async () => {
    givenHistoryOf1234();
    await migrateCreditNumber({ from: '1234', to: '1234', clientNumber: '1234' });
    expect(migrationWrites.map(({ model }) => model)).toStrictEqual(['ClienteCredito', 'Credit']);
    expect([docsOf({ model: 'Credit' })[0], docsOf({ model: 'ClienteCredito' })[0]]).toStrictEqual([
      { tag: 'c', numeroCredito: '1234', numeroCliente: '1234' },
      { tag: 'perfil', numeroCredito: '1234', waId: '525512345678', numeroCliente: '1234' }
    ]);
  });
});

describe('migrateCreditNumber · o todo o nada', () => {
  it('truena a la mitad (en los mensajes) → el error sube, nada de 1234 cambió y la sesión se cierra', async () => {
    givenHistoryOf1234();
    const before = snapshot();
    failOn({ model: 'Message', call: 1 });
    await expect(migrateCreditNumber({ from: '1234', to: '7777', clientNumber: '1234' })).rejects.toThrow('fallo inyectado');
    expect([snapshot(), sessions.map((session) => session.ended)]).toStrictEqual([before, [true]]);
  });

  // H1 (Revisor, decisión del Arquitecto): el crédito cambió entre la decisión y el cambio.
  it.each([
    { label: 'el crédito ya tiene número de cliente', credit: { tag: 'c', numeroCredito: '1234', numeroCliente: '1234' } },
    { label: 'el crédito ya no está en cv', credit: { tag: 'c', numeroCredito: '9999' } }
  ])('$label → el error sube y su historial se queda en 1234', async ({ credit }) => {
    givenDocs({ model: 'Credit', docs: [credit] });
    givenDocs({ model: 'CreditPayment', docs: [{ tag: 'p', numeroCredito: '1234' }] });
    givenDocs({ model: 'ClienteCredito', docs: [{ tag: 'perfil', numeroCredito: '1234', waId: '525512345678' }] });
    await expect(migrateCreditNumber({ from: '1234', to: '7777', clientNumber: '1234' })).rejects.toThrow();
    expect([docsOf({ model: 'Credit' }), docsOf({ model: 'CreditPayment' }), docsOf({ model: 'ClienteCredito' })]).toStrictEqual([
      [credit],
      [{ tag: 'p', numeroCredito: '1234' }],
      [{ tag: 'perfil', numeroCredito: '1234', waId: '525512345678' }]
    ]);
  });
});
