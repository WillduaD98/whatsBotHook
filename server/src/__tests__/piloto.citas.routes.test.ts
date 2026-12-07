// Caracterización de GET /api/piloto/citas (controllers/piloto.controller.ts, listCitasRenovacion) ANTES de rehacerlo
// (spec-08, decisión 2 de WD sobre la ronda 2 del servidor), por HTTP con el router, requireAuth y errorHandler reales.
// Frontera falsa: setup/clientes.setup.ts (RenovacionCita y Credit); service y mapper corren reales. Reglas que se fijan:
// - Ruta privada: sin token → 401 sin tocar la BD (§23).
// - Filtro `status` del query: vacío o ausente → todas; pendiente_confirmacion o pendiente_fecha → solo esas; otro
//   valor → 400 STATUS_CITA_INVALIDO sin tocar la BD. Las citas salen de la más nueva a la más vieja, máximo 200, con el
//   nombre de su crédito (una sola consulta a Créditos con los números sin repetir). Respuesta { items, total }.
// - Falla la BD → 500 genérico.
// - DTO de cita (WD 2026-12-03, EN ROJO hasta el paso del Implementador): id (texto), fechaCita, nombre, waId,
//   numeroCredito, monto, plazoSemanas, cuotaSemanal, status, createdAt (ISO). No salen _id, __v, tasaSemanal ni
//   updatedAt (hoy sale tasaSemanal). Un nombre o una fechaCita que no hay (hoy null) no salen (WD 2026-12-03).
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { clienteMocks as m } from './helpers/clienteModuleMocks.js';
import { parseJson } from './helpers/json.js';
import { panelRequest } from './helpers/panelRoutesHarness.js';

const CREADA = new Date('2026-10-29T18:00:00.000Z');

/** Cita como la guarda el bot al tocar "Sí, agéndala": $8,000 a 8 semanas, cuota 1,200, visita el 30 de octubre. */
const CITA_LEAN = {
  _id: new Types.ObjectId('6720f0a1b2c3d4e5f6a7b8c9'),
  waId: '525512345678',
  numeroCredito: '10483',
  monto: 8000,
  plazoSemanas: 8,
  tasaSemanal: 0.025,
  cuotaSemanal: 1200,
  fechaCita: '2026-10-30',
  status: 'pendiente_confirmacion',
  createdAt: CREADA,
  updatedAt: CREADA,
  __v: 0
};

/** Otra cita del mismo crédito (para revisar que Créditos se consulta con números sin repetir). */
const CITA_MISMO_CREDITO = { ...CITA_LEAN, _id: new Types.ObjectId('6720f0a1b2c3d4e5f6a7b8ca') };

const INVALID_STATUS = { message: 'Estado de cita inválido (usa pendiente_confirmacion o pendiente_fecha)', code: 'STATUS_CITA_INVALIDO' };

describe('GET /api/piloto/citas · consultas', () => {
  it('sin token → 401 sin tocar la BD', async () => {
    expect((await panelRequest({ method: 'GET', path: '/piloto/citas', authorization: null })).status).toBe(401);
    expect(m.renovacionCitaFind).not.toHaveBeenCalled();
  });

  it('sin status → todas, de la más nueva a la más vieja, máximo 200; nombres con los números de crédito sin repetir', async () => {
    m.renovacionCitaLean.mockResolvedValue([CITA_LEAN, CITA_MISMO_CREDITO]);
    const result = await panelRequest({ method: 'GET', path: '/piloto/citas' });
    expect(result.status).toBe(200);
    expect(m.renovacionCitaFind).toHaveBeenCalledWith({});
    expect(m.renovacionCitaSort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(m.renovacionCitaLimit).toHaveBeenCalledWith(200);
    expect(m.creditFind).toHaveBeenCalledWith({ numeroCredito: { $in: ['10483'] } });
    expect(m.creditSelect).toHaveBeenCalledWith('numeroCredito nombre');
    expect(parseJson(result.text).total).toBe(2);
  });

  it.each(['pendiente_confirmacion', 'pendiente_fecha'])('status=%s → solo las de ese estado', async (status) => {
    await panelRequest({ method: 'GET', path: `/piloto/citas?status=${status}` });
    expect(m.renovacionCitaFind).toHaveBeenCalledWith({ status });
  });

  it('status vacío → todas', async () => {
    await panelRequest({ method: 'GET', path: '/piloto/citas?status=' });
    expect(m.renovacionCitaFind).toHaveBeenCalledWith({});
  });

  it('status que no existe → 400 STATUS_CITA_INVALIDO sin tocar la BD', async () => {
    const result = await panelRequest({ method: 'GET', path: '/piloto/citas?status=confirmada' });
    expect(result).toStrictEqual({ status: 400, text: JSON.stringify(INVALID_STATUS) });
    expect(m.renovacionCitaFind).not.toHaveBeenCalled();
  });

  it('falla la BD → 500 genérico', async () => {
    m.renovacionCitaLean.mockRejectedValue(new Error('Mongo caído'));
    expect(await panelRequest({ method: 'GET', path: '/piloto/citas' })).toStrictEqual({
      status: 500,
      text: JSON.stringify({ message: 'Error interno del servidor' })
    });
  });
});

describe('spec-08 · DTO de cita (WD)', () => {
  it('cada cita sale como DTO, con el nombre de su crédito y sin tasaSemanal, _id, __v ni updatedAt', async () => {
    m.renovacionCitaLean.mockResolvedValue([CITA_LEAN]);
    m.creditLean.mockResolvedValue([{ _id: new Types.ObjectId('6720f0a1b2c3d4e5f6a7b801'), numeroCredito: '10483', nombre: 'María López' }]);
    const result = await panelRequest({ method: 'GET', path: '/piloto/citas' });
    expect(parseJson(result.text)).toStrictEqual({
      items: [
        {
          id: '6720f0a1b2c3d4e5f6a7b8c9',
          fechaCita: '2026-10-30',
          nombre: 'María López',
          waId: '525512345678',
          numeroCredito: '10483',
          monto: 8000,
          plazoSemanas: 8,
          cuotaSemanal: 1200,
          status: 'pendiente_confirmacion',
          createdAt: '2026-10-29T18:00:00.000Z'
        }
      ],
      total: 1
    });
  });

  it('cita de "Otro día" de un crédito que ya no está en Créditos → sin nombre ni fechaCita (WD; hoy salen null)', async () => {
    m.renovacionCitaLean.mockResolvedValue([{ ...CITA_LEAN, status: 'pendiente_fecha', fechaCita: null }]);
    const result = await panelRequest({ method: 'GET', path: '/piloto/citas' });
    expect(parseJson(result.text)).toStrictEqual({
      items: [
        {
          id: '6720f0a1b2c3d4e5f6a7b8c9',
          waId: '525512345678',
          numeroCredito: '10483',
          monto: 8000,
          plazoSemanas: 8,
          cuotaSemanal: 1200,
          status: 'pendiente_fecha',
          createdAt: '2026-10-29T18:00:00.000Z'
        }
      ],
      total: 1
    });
  });
});
