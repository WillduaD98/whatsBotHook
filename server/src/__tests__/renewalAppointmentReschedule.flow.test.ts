// "Reagendar" una cita de renovación desde el panel (spec-55 E3c, flows/renewalAppointmentReschedule.flow.ts con
// services/renewalAppointmentReschedule.service.ts) sobre la BD falsa de citas de helpers/renewalAppointmentStore.ts.
// Frontera falsa: el registro RenewalAppointmentDateChange, Créditos (el nombre) y el aviso al cliente
// (panelNotice.service). Hoy es lunes 14 de diciembre de 2026, 12:00 (México). Esperados literales del spec ("Aprobado",
// "Inventario de E3c", "Bordes de E3c" 1, 2 y 5, "Respuestas de WD para E3c"):
// - en cualquier estado abierto; solo "pendiente de fecha" pasa a "Cita confirmada"; los demás conservan el suyo;
// - día pasado → 400 "Elige un día de hoy en adelante." (texto de spec-45, antes de leer la cita; hoy sí vale); el mismo
//   día → 400 "Ya tiene la cita ese día."; no existe → 404; cerrada → 409 CITA_CERRADA; cambiada en medio → 409
//   CITA_YA_CAMBIO, con los textos que aprobó WD;
// - si gana: el registro (cita, teléfono, de, a, quién del panel, cuándo) y el aviso "📅 Cambiamos tu cita de
//   renovación para el *{día}*. Un asesor te contactará ese día."; el resultado del aviso va al panel aunque no salga.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FakeAppointmentQuery, FakeAppointmentSet, FakeAppointmentUpdateOptions, RescheduleCaseInput } from './helpers/renewalAppointmentTest.types.js';

const store = await vi.hoisted(async () => import('./helpers/renewalAppointmentStore.js'));
const fakes = vi.hoisted(() => ({
  findById: vi.fn((id: unknown) => store.findAppointmentById(id)),
  dateChangeCreate: vi.fn((_doc: object) => Promise.resolve({})),
  sendPanelNotice: vi.fn((_input: object) => Promise.resolve({ status: 'SENT', reason: null, metaCode: null, metaTitle: null }))
}));
vi.mock('../models/RenovacionCita.js', () => ({
  RenewalAppointment: {
    findById: (id: unknown) => ({ lean: () => fakes.findById(id) }),
    findOneAndUpdate: (filter: FakeAppointmentQuery, update: FakeAppointmentSet, options?: FakeAppointmentUpdateOptions) => ({
      lean: () => store.findOneAndUpdateAppointment(filter, update, options)
    })
  }
}));
vi.mock('../models/RenewalAppointmentDateChange.js', () => ({ RenewalAppointmentDateChange: { create: fakes.dateChangeCreate } }));
vi.mock('../models/Credit.js', () => ({
  Credit: { find: (_filter: object) => ({ select: () => ({ lean: () => Promise.resolve([{ numeroCredito: '10483', nombre: 'RUIZ LOPEZ ANA MARIA' }]) }) }) }
}));
vi.mock('../services/panelNotice.service.js', () => ({ sendPanelNotice: fakes.sendPanelNotice }));

import { rescheduleRenewalAppointmentAndNotify } from '../flows/renewalAppointmentReschedule.flow.js';
import { appointmentRows, givenAppointment, resetAppointments } from './helpers/renewalAppointmentStore.js';

const NOW = new Date('2026-12-14T12:00:00-06:00');
const SENT = { status: 'SENT', reason: null, metaCode: null, metaTitle: null };

/** El panel reagenda esa cita (usuario "ana"). */
function reschedule(input: RescheduleCaseInput) {
  return rescheduleRenewalAppointmentAndNotify({ id: input.id, day: input.day, actor: 'ana', now: NOW });
}

/** Las citas como [estado, día]. */
function appointments() {
  return appointmentRows.map((row) => [row.status, row.fechaCita ?? null]);
}

beforeEach(() => {
  resetAppointments();
  fakes.findById.mockClear();
  fakes.dateChangeCreate.mockClear();
  fakes.sendPanelNotice.mockClear();
  fakes.sendPanelNotice.mockResolvedValue(SENT);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('reagendar: el estado y el día', () => {
  it('pendiente de fecha → Cita confirmada con el día nuevo; registro y aviso con el día en español', async () => {
    const cita = givenAppointment({ appointment: { status: 'pendiente_fecha', fechaCita: null } });
    const result = await reschedule({ id: cita._id.toString(), day: '2026-12-16' });
    expect(appointments()).toStrictEqual([['cita_confirmada', '2026-12-16']]);
    expect(result).toStrictEqual({
      appointment: {
        id: cita._id.toString(), waId: '525512345678', numeroCredito: '10483', nombre: 'RUIZ LOPEZ ANA MARIA', monto: 8000, plazoSemanas: 8,
        cuotaSemanal: 1200, fechaCita: '2026-12-16', status: 'cita_confirmada', createdAt: '2026-12-14T18:00:00.000Z'
      },
      notice: SENT
    });
    expect(fakes.dateChangeCreate.mock.calls).toStrictEqual([[{
      appointmentId: cita._id, waId: '525512345678', fromDay: null, toDay: '2026-12-16', actor: { kind: 'PANEL', username: 'ana' }, at: NOW
    }]]);
    expect(fakes.sendPanelNotice.mock.calls).toStrictEqual([[{
      waId: '525512345678', text: '📅 Cambiamos tu cita de renovación para el *miércoles 16 de diciembre*. Un asesor te contactará ese día.'
    }]]);
  });

  it.each(['pendiente_confirmacion', 'cita_confirmada', 'por_confirmar_renovacion'] as const)('%s → conserva su estado; cambia el día', async (status) => {
    const cita = givenAppointment({ appointment: { status } });
    await reschedule({ id: cita._id.toString(), day: '2026-12-21' });
    expect(appointments()).toStrictEqual([[status, '2026-12-21']]);
  });

  it('a hoy (lunes 14) vale', async () => {
    const cita = givenAppointment({ appointment: {} });
    await reschedule({ id: cita._id.toString(), day: '2026-12-14' });
    expect(appointments()).toStrictEqual([['pendiente_confirmacion', '2026-12-14']]);
  });

  it('el aviso no sale (24 h cerradas, falla) → el día nuevo se queda y el panel recibe el resultado del aviso', async () => {
    const cita = givenAppointment({ appointment: {} });
    const failed = { status: 'SEND_FAILED', reason: null, metaCode: null, metaTitle: null };
    fakes.sendPanelNotice.mockResolvedValue(failed);
    expect((await reschedule({ id: cita._id.toString(), day: '2026-12-21' })).notice).toStrictEqual(failed);
    expect([appointments(), fakes.dateChangeCreate.mock.calls.length]).toStrictEqual([[['pendiente_confirmacion', '2026-12-21']], 1]);
  });
});

describe('reagendar: lo que no se puede', () => {
  it('ayer (domingo 13) → 400 "Elige un día de hoy en adelante." sin leer la cita', async () => {
    const cita = givenAppointment({ appointment: {} });
    await expect(reschedule({ id: cita._id.toString(), day: '2026-12-13' })).rejects.toMatchObject({
      status: 400, code: 'DIA_PASADO', message: 'Elige un día de hoy en adelante.'
    });
    expect([fakes.findById.mock.calls.length, appointments()]).toStrictEqual([0, [['pendiente_confirmacion', '2026-12-18']]]);
  });

  it('el mismo día que ya tiene → 400 "Ya tiene la cita ese día."', async () => {
    const cita = givenAppointment({ appointment: {} });
    await expect(reschedule({ id: cita._id.toString(), day: '2026-12-18' })).rejects.toMatchObject({ status: 400, code: 'MISMO_DIA', message: 'Ya tiene la cita ese día.' });
  });

  it('la cita no existe → 404 "La cita ya no existe."', async () => {
    await expect(reschedule({ id: '6720f0a1b2c3d4e5f6a7b8c9', day: '2026-12-21' })).rejects.toMatchObject({ status: 404, code: 'CITA_NO_ENCONTRADA', message: 'La cita ya no existe.' });
  });

  it.each(['renovado', 'no_renovo'] as const)('cerrada (%s) → 409 CITA_CERRADA, sin cambio, registro ni aviso', async (status) => {
    const cita = givenAppointment({ appointment: { status } });
    await expect(reschedule({ id: cita._id.toString(), day: '2026-12-21' })).rejects.toMatchObject({
      status: 409, code: 'CITA_CERRADA', message: 'Esta cita ya está cerrada (Renovado o No renovó); no se le puede cambiar la fecha.'
    });
    expect([appointments(), fakes.dateChangeCreate.mock.calls.length, fakes.sendPanelNotice.mock.calls.length]).toStrictEqual([[[status, '2026-12-18']], 0, 0]);
  });

  it.each([
    ['otro le cambió el día', { fechaCita: '2026-12-19' }, '2026-12-19'],
    ['un asesor la confirmó', { status: 'cita_confirmada' as const }, '2026-12-18']
  ])('cambiada entre la lectura y la escritura (%s) → 409 CITA_YA_CAMBIO, sin pisarla, sin registro ni aviso', async (_label, change, dayAfter) => {
    const cita = givenAppointment({ appointment: {} });
    fakes.findById.mockImplementationOnce(async (id: unknown) => {
      const read = await store.findAppointmentById(id);
      Object.assign(cita, change);
      return read;
    });
    await expect(reschedule({ id: cita._id.toString(), day: '2026-12-21' })).rejects.toMatchObject({
      status: 409, code: 'CITA_YA_CAMBIO', message: 'La cita cambió mientras la editabas. Recarga la lista.'
    });
    expect([appointmentRows[0]?.fechaCita, fakes.dateChangeCreate.mock.calls.length, fakes.sendPanelNotice.mock.calls.length]).toStrictEqual([dayAfter, 0, 0]);
  });
});
