// El bot con una renovación en curso (spec-55 E3c, flows/renovacion.flow.ts), con la frontera falsa de
// setup/clientes.setup.ts y las citas en la BD falsa de helpers/renewalAppointmentStore.ts (filtros con `$in` por las
// variantes del teléfono y por estado, la más reciente primero, escritura condicional). Hoy es lunes 14 de diciembre de
// 2026, 12:00 (México). Esperados literales del spec ("Aprobado", "Bordes de E3c" 3, 4 y 6, textos de WD):
// - cita abierta sin confirmar (pendiente de confirmar o de fecha) → texto A con [Cambiar fecha] y el paso
//   `cambiar_fecha` con esa cita; confirmada o por confirmar renovación → texto B, sin paso; cerradas → flujo normal;
// - con el botón: la pregunta de la cita para ESA cita; "mañana" → pendiente_confirmacion con la fecha de mañana, "otro
//   día" → pendiente_fecha sin fecha; sin crear otra cita y sin tocar monto, plazo ni cuota; se contesta como al agendar;
// - si un asesor la confirmó en medio → texto B, sin cambios; en `cambiar_fecha`, otra entrada sale del flujo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enterRenewal, handleRenewalFlow } from '../flows/renovacion.flow.js';
import type { FakeClienteCredito, RenovacionTurnInput } from './helpers/clienteModule.types.js';
import { clienteMocks as m, statePatches, withCatalog } from './helpers/clienteModuleMocks.js';
import './helpers/clienteQuietReset.js';
import { appointmentRows, findOneAndUpdateAppointment, findOneAppointment, givenAppointment, resetAppointments } from './helpers/renewalAppointmentStore.js';

const WAID = '525512345678';
const SEND_OPTS = { senderPhoneNumberId: 'test-inbound-phone-number-id' };
const OTHER_SLOTS = { otro: 'se queda' };
const MARIA: FakeClienteCredito = { waId: WAID, numeroCredito: '10483', racha: 7, nivel: 2, limite: 10000, plazos: [4, 8, 12, 16], tasaSemanal: 0.025, activo: true };
const MARIA_CREDIT = { numeroCredito: '10483', nombre: 'María López', clabe: '012180001234567895', referencia: 'REF10483', activo: true };
const TEXT_A = 'Ya tienes una renovación en curso; un asesor te confirmará tu cita pronto. Si quieres cambiar la fecha, toca el botón.';
const TEXT_B = 'Ya tienes una renovación en curso; un asesor te contacta pronto.';
const CHANGE_DATE_BUTTONS = [{ id: 'RENOV_CAMBIAR_FECHA', title: 'Cambiar fecha' }];
const CITA_BUTTONS = [{ id: 'RENOV_AGENDAR', title: 'Sí, agéndala 📅' }, { id: 'RENOV_OTRO_DIA', title: 'Otro día' }];
const OTRO_DIA = 'Va 👌 Un asesor te va a contactar para agendar tu renovación otro día. Cuando quieras, también puedes escribir *renovar*.';
const BOOKED_8000_A_8 =
  '¡Listo! 🙌 En unos momentos un asesor confirmará tu cita de mañana con:\n\n' +
  '💰 Monto: *$8,000*\n📆 Plazo: *8 semanas*\n💵 Tu tanda: *~$1,200/semana*\n\n' +
  'Recuerda completar tu pago de hoy 💪\nSi ya hiciste tu pago, haz caso omiso.';
const EXIT_PATCH = { stage: 'start', lastIntent: 'SALUDO', slots: OTHER_SLOTS };

/** Un mensaje de María a medio flujo con su cita en el slot. */
function turn(input: RenovacionTurnInput) {
  return handleRenewalFlow({
    waId: WAID, stage: input.stage, type: input.interactiveBtnId ? 'interactive' : 'text', text: input.text ?? '',
    interactiveBtnId: input.interactiveBtnId, slots: { ...OTHER_SLOTS, renovacion: input.renovacion ?? {} }, ...SEND_OPTS
  });
}

/** Las citas como [estado, día, monto, plazo, cuota]. */
function appointments() {
  return appointmentRows.map((row) => [row.status, row.fechaCita ?? null, row.monto, row.plazoSemanas, row.cuotaSemanal]);
}

beforeEach(() => {
  resetAppointments();
  m.renovacionCitaFindOne.mockImplementation(findOneAppointment);
  m.renovacionCitaFindOneAndUpdate.mockImplementation(findOneAndUpdateAppointment);
  withCatalog({ clientes: [MARIA], credits: [MARIA_CREDIT] });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00-06:00'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('entrar con una renovación en curso', () => {
  it.each(['pendiente_confirmacion', 'pendiente_fecha'] as const)('cita %s (escribió "renovar") → texto A con [Cambiar fecha] y el paso cambiar_fecha con esa cita', async (status) => {
    const cita = givenAppointment({ appointment: { status } });
    await enterRenewal({ waId: WAID, entry: 'TEXT', slots: OTHER_SLOTS, ...SEND_OPTS });
    expect(statePatches()).toStrictEqual([{ stage: 'RENOVACION:cambiar_fecha', lastIntent: 'RENOVACION', slots: { ...OTHER_SLOTS, renovacion: { citaId: cita._id.toString() } } }]);
    expect(m.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: TEXT_A, buttons: CHANGE_DATE_BUTTONS, ...SEND_OPTS }]]);
  });

  it.each(['cita_confirmada', 'por_confirmar_renovacion'] as const)('cita %s (tocó el gancho) → texto B, sin botón ni paso', async (status) => {
    givenAppointment({ appointment: { status } });
    await enterRenewal({ waId: WAID, entry: 'TEMPLATE', slots: OTHER_SLOTS, ...SEND_OPTS });
    expect([statePatches(), m.sendText.mock.calls, m.sendButtons.mock.calls]).toStrictEqual([[EXIT_PATCH], [[{ to: WAID, text: TEXT_B, ...SEND_OPTS }]], []]);
  });

  it('la cita se guardó con el teléfono 521… → igual la encuentra (texto A)', async () => {
    givenAppointment({ appointment: { waId: '5215512345678' } });
    await enterRenewal({ waId: WAID, entry: 'TEXT', slots: OTHER_SLOTS, ...SEND_OPTS });
    expect(m.sendButtons.mock.calls[0]?.[0]).toMatchObject({ bodyText: TEXT_A });
  });

  it('dos citas abiertas → la más reciente decide: confirmada (más nueva) sobre una pendiente vieja → texto B', async () => {
    givenAppointment({ appointment: { status: 'pendiente_fecha', createdAt: new Date('2026-12-01T18:00:00.000Z') } });
    givenAppointment({ appointment: { status: 'cita_confirmada', createdAt: new Date('2026-12-10T18:00:00.000Z') } });
    await enterRenewal({ waId: WAID, entry: 'TEXT', slots: OTHER_SLOTS, ...SEND_OPTS });
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: TEXT_B, ...SEND_OPTS }]]);
  });

  it.each(['renovado', 'no_renovo'] as const)('solo una cita cerrada (%s) → no bloquea: la oferta de siempre', async (status) => {
    givenAppointment({ appointment: { status } });
    await enterRenewal({ waId: WAID, entry: 'TEXT', slots: OTHER_SLOTS, ...SEND_OPTS });
    expect(statePatches()).toStrictEqual([{ stage: 'RENOVACION:oferta', lastIntent: 'RENOVACION', slots: { ...OTHER_SLOTS, renovacion: {} } }]);
  });
});

describe('cambiar la fecha desde el bot', () => {
  it('[Cambiar fecha] → la pregunta de la cita, con el paso cita y esa cita en el slot', async () => {
    const cita = givenAppointment({ appointment: {} });
    await turn({ stage: 'RENOVACION:cambiar_fecha', interactiveBtnId: 'RENOV_CAMBIAR_FECHA', renovacion: { citaId: cita._id.toString() } });
    expect(statePatches()).toStrictEqual([{ stage: 'RENOVACION:cita', lastIntent: 'RENOVACION', slots: { ...OTHER_SLOTS, renovacion: { citaId: cita._id.toString() } } }]);
    expect(m.sendButtons.mock.calls[0]?.[0]).toMatchObject({ to: WAID, buttons: CITA_BUTTONS });
  });

  it('"Sí, agéndala" → ESA cita pasa a pendiente_confirmacion para mañana (martes 15), sin otra cita y sin tocar monto ni plazo', async () => {
    const cita = givenAppointment({ appointment: { status: 'pendiente_fecha', fechaCita: null } });
    await turn({ stage: 'RENOVACION:cita', interactiveBtnId: 'RENOV_AGENDAR', renovacion: { citaId: cita._id.toString() } });
    expect(appointments()).toStrictEqual([['pendiente_confirmacion', '2026-12-15', 8000, 8, 1200]]);
    expect([statePatches(), m.sendText.mock.calls]).toStrictEqual([[EXIT_PATCH], [[{ to: WAID, text: BOOKED_8000_A_8, ...SEND_OPTS }]]]);
  });

  it('"Otro día" → ESA cita pasa a pendiente_fecha sin día; contesta como al agendar otro día', async () => {
    const cita = givenAppointment({ appointment: {} });
    await turn({ stage: 'RENOVACION:cita', interactiveBtnId: 'RENOV_OTRO_DIA', renovacion: { citaId: cita._id.toString() } });
    expect(appointments()).toStrictEqual([['pendiente_fecha', null, 8000, 8, 1200]]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: OTRO_DIA, ...SEND_OPTS }]]);
  });

  it('un asesor la confirmó en medio → texto B y la cita no cambia', async () => {
    const cita = givenAppointment({ appointment: { status: 'cita_confirmada' } });
    await turn({ stage: 'RENOVACION:cita', interactiveBtnId: 'RENOV_OTRO_DIA', renovacion: { citaId: cita._id.toString() } });
    expect([appointments(), m.sendText.mock.calls]).toStrictEqual([[['cita_confirmada', '2026-12-18', 8000, 8, 1200]], [[{ to: WAID, text: TEXT_B, ...SEND_OPTS }]]]);
  });

  it('[Cambiar fecha] cuando ya la confirmaron → texto B sin paso', async () => {
    const cita = givenAppointment({ appointment: { status: 'cita_confirmada' } });
    await turn({ stage: 'RENOVACION:cambiar_fecha', interactiveBtnId: 'RENOV_CAMBIAR_FECHA', renovacion: { citaId: cita._id.toString() } });
    expect([statePatches(), m.sendText.mock.calls]).toStrictEqual([[EXIT_PATCH], [[{ to: WAID, text: TEXT_B, ...SEND_OPTS }]]]);
  });

  it('una cita de otro teléfono en el slot → no la toca (nunca se confía en el id guardado)', async () => {
    const ajena = givenAppointment({ appointment: { waId: '525599998888' } });
    await turn({ stage: 'RENOVACION:cita', interactiveBtnId: 'RENOV_OTRO_DIA', renovacion: { citaId: ajena._id.toString() } });
    expect(appointments()).toStrictEqual([['pendiente_confirmacion', '2026-12-18', 8000, 8, 1200]]);
  });

  it('en cambiar_fecha, otra entrada (texto) → sale del flujo y el mensaje sigue su camino (handled false)', async () => {
    const cita = givenAppointment({ appointment: {} });
    const result = await turn({ stage: 'RENOVACION:cambiar_fecha', text: 'hola', renovacion: { citaId: cita._id.toString() } });
    expect([result, statePatches(), m.sendText.mock.calls.length, m.sendButtons.mock.calls.length]).toStrictEqual([{ handled: false }, [EXIT_PATCH], 0, 0]);
  });
});
