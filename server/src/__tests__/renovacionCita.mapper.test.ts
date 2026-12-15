// Tests de lo que el panel recibe de las citas de renovación: forma de salida (id string, fecha ISO) y nombre del cliente.
// spec-08 (DTO de cita, WD 2026-12-03; esperados cambiados, declarados): tasaSemanal ya no sale, y un nombre o una
// fechaCita que no hay (antes null) tampoco salen. El filtro de estado se lee con Zod desde el valor crudo del query
// (toAppointmentStatusFilter); las funciones reciben `*Input` (ajuste mecánico de la llamada, sin cambiar esperados).
import { describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import { renewalEffectOf, toAppointmentStatusChange, toAppointmentStatusFilter, toRenewalAppointmentDtos } from '../mappers/renovacionCita.mapper';
import { PilotoError } from '../errors/PilotoErrores';
import type { RenewalAppointmentLean } from '../types/renovacion.types';

const id = new Types.ObjectId('6720f0a1b2c3d4e5f6a7b8c9');
const creada = new Date('2026-10-29T18:00:00.000Z');

// Cita como la guarda el bot al tocar "Sí, agéndala": $8,000 a 8 semanas, cuota 1,200, visita mañana.
const cita: RenewalAppointmentLean = {
  _id: id,
  waId: '525512345678',
  numeroCredito: '10483',
  monto: 8000,
  plazoSemanas: 8,
  tasaSemanal: 0.025,
  cuotaSemanal: 1200,
  fechaCita: '2026-10-30',
  status: 'pendiente_confirmacion',
  // spec-55 E3a (cambio declarado): la marca de un solo uso de "Renovado"; una cita nueva no la tiene puesta.
  renewalApplied: false,
  createdAt: creada,
  updatedAt: creada
};

describe('toRenewalAppointmentDtos', () => {
  it('id como string, createdAt en ISO, el nombre tomado de su crédito y sin tasaSemanal (spec-08)', () => {
    expect(toRenewalAppointmentDtos({ appointments: [cita], credits: [{ numeroCredito: '10483', nombre: 'María López' }] })).toEqual([
      {
        id: '6720f0a1b2c3d4e5f6a7b8c9',
        waId: '525512345678',
        numeroCredito: '10483',
        nombre: 'María López',
        monto: 8000,
        plazoSemanas: 8,
        cuotaSemanal: 1200,
        fechaCita: '2026-10-30',
        status: 'pendiente_confirmacion',
        createdAt: '2026-10-29T18:00:00.000Z'
      }
    ]);
  });

  it('si su numeroCredito ya no está en Créditos, nombre no sale (spec-08; antes null)', () => {
    expect(toRenewalAppointmentDtos({ appointments: [cita], credits: [] })[0]).not.toHaveProperty('nombre');
  });

  it('una solicitud de "Otro día" no tiene fecha: fechaCita no sale (spec-08; antes null)', () => {
    const otroDia: RenewalAppointmentLean = { ...cita, status: 'pendiente_fecha', fechaCita: null };
    expect(toRenewalAppointmentDtos({ appointments: [otroDia], credits: [] })[0]).not.toHaveProperty('fechaCita');
  });

  // spec-55 E3b-3 (cambio declarado): el crédito capturado al marcar "Renovado" sale solo si la cita lo tiene.
  it('cita sin capturar (capturedCreditNumber null, como la guarda el modelo) → la llave no sale', () => {
    expect(toRenewalAppointmentDtos({ appointments: [{ ...cita, capturedCreditNumber: null }], credits: [] })[0]).not.toHaveProperty('capturedCreditNumber');
  });

  it('cita capturada → capturedCreditNumber con el número capturado', () => {
    const captured: RenewalAppointmentLean = { ...cita, status: 'renovado', renewalApplied: true, capturedCreditNumber: '7777' };
    expect(toRenewalAppointmentDtos({ appointments: [captured], credits: [] })[0]).toMatchObject({ status: 'renovado', capturedCreditNumber: '7777' });
  });
});

describe('toAppointmentStatusFilter', () => {
  it.each([['ausente', undefined], ['vacío', '']])('%s = todas', (_label, value) => {
    expect(toAppointmentStatusFilter({ value })).toBeUndefined();
  });

  // spec-55 E3a: los tres estados nuevos también se filtran.
  it.each([['pendiente_confirmacion'], ['pendiente_fecha'], ['por_confirmar_renovacion'], ['renovado'], ['no_renovo']])('acepta %s', (status) => {
    expect(toAppointmentStatusFilter({ value: status })).toBe(status);
  });

  it('con espacios a los lados también vale (como antes)', () => {
    expect(toAppointmentStatusFilter({ value: ' pendiente_fecha ' })).toBe('pendiente_fecha');
  });

  it.each([
    ['un estado que no existe', 'confirmada'],
    ['status repetido en el query (llega como lista)', ['pendiente_fecha', 'pendiente_confirmacion']],
    ['un objeto', { status: 'pendiente_fecha' }]
  ])('%s es error del que llama', (_label, value) => {
    expect(() => toAppointmentStatusFilter({ value })).toThrow(PilotoError);
  });
});

// spec-55 E3a (inventario: Zod strict `{status}`, el `:id` como ObjectId): el cambio de estado que pide el panel.
describe('toAppointmentStatusChange', () => {
  const ID = '6720f0a1b2c3d4e5f6a7b8c9';

  it.each([['pendiente_confirmacion'], ['pendiente_fecha'], ['por_confirmar_renovacion'], ['renovado'], ['no_renovo']])('%s → el id y el estado', (status) => {
    expect(toAppointmentStatusChange({ params: { id: ID }, body: { status } })).toStrictEqual({ id: ID, status });
  });

  it.each([['no es ObjectId', 'abc'], ['vacío', ''], ['24 caracteres que no son hex', 'zzzzzzzzzzzzzzzzzzzzzzzz']])('id %s → 400 DATOS_INVALIDOS', (_label, id) => {
    expect(() => toAppointmentStatusChange({ params: { id }, body: { status: 'renovado' } })).toThrow(expect.objectContaining({ status: 400, code: 'DATOS_INVALIDOS' }));
  });

  // E3a R1: los parámetros de la ruta también son estrictos.
  it('un parámetro de más en la ruta → 400 DATOS_INVALIDOS', () => {
    expect(() => toAppointmentStatusChange({ params: { id: ID, extra: 'x' }, body: { status: 'renovado' } })).toThrow(expect.objectContaining({ status: 400, code: 'DATOS_INVALIDOS' }));
  });

  it.each([
    ['un estado que no existe', { status: 'confirmada' }],
    ['una llave de más', { status: 'renovado', renewalApplied: true }],
    ['sin estado', {}],
    ['el estado no es texto', { status: 3 }]
  ])('%s → 400 STATUS_CITA_INVALIDO', (_label, body) => {
    expect(() => toAppointmentStatusChange({ params: { id: ID }, body })).toThrow(expect.objectContaining({ status: 400, code: 'STATUS_CITA_INVALIDO' }));
  });
});

// spec-55 E3a ("Bordes de E3a" 2 y 3): solo la marca de "Renovado" tiene efecto; ponerla suma, quitarla resta, y si no
// cambia (doble clic, o entre otros estados) no pasa nada.
describe('renewalEffectOf', () => {
  it.each([
    [false, true, 'APPLY'],
    [true, false, 'UNDO'],
    [true, true, 'NONE'],
    [false, false, 'NONE']
  ] as const)('antes %j, después %j → %s', (wasApplied, isApplied, effect) => {
    expect(renewalEffectOf({ wasApplied, isApplied })).toBe(effect);
  });
});
