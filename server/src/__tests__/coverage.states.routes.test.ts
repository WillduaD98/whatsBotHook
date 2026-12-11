// POST /api/coverage/states y PATCH /api/coverage/states/:id (spec-10) por HTTP: router real de /api, requireAuth
// real, Zod, service, mappers y errorHandler reales; solo la BD es falsa (proyecto vitest "cobertura").
// Reglas (spec-10 "Contrato técnico" y decisiones de WD 2026-12-03):
// - Solo `name` (y `active` en el PATCH) del body: lo demás no llega a la BD. Forma inválida → 400 sin tocar la BD.
// - Nombre de hasta 60 caracteres; se guarda recortado y su `nameKey` normalizado (sin acentos ni mayúsculas):
//   repetido contra activos e inactivos → 409 (índice único → error 11000).
// - Tope de 9 estados activos (contador `activeStates`, opción A): se reserva antes de escribir al crear y al
//   reactivar; lleno → 409 sin escribir nada; si la escritura falla, se regresa el lugar; desactivar lo regresa.
// - Id con forma inválida → 404 sin tocar la BD; id de nada → 404.
// - Cada escritura buena deja UNA entrada en el registro con el usuario del token.
// EN ROJO hasta que existan las rutas.
import { describe, expect, it } from 'vitest';
import { MAX_COVERAGE_NAME_LENGTH } from '../shared/limits.constants.js';
import { coverageDb as db, NEW_STATE_ID } from './helpers/coverageDbMocks.js';
import { COVERAGE_ERRORS, duplicateKeyError, GTO_DTO, GTO_ID, GTO_LEAN, JAL_DTO, JAL_ID, JAL_LEAN, UNKNOWN_ID } from './helpers/coverageFixtures.js';
import {
  coverageRequest,
  expectChangeLogged,
  expectNoDbCall,
  expectNotReleased,
  expectNoWrite,
  expectReleased,
  expectReserved,
  writeFilter
} from './helpers/coverageRoutesHarness.js';

/** Llave del contador de estados activos que fija el spec (decisión 1 de la cascada): esperado literal. */
const STATES_KEY = 'activeStates';
const NEW_AT_ISO = '2026-12-03T15:30:00.000Z';

describe('POST /api/coverage/states', () => {
  it('" Guanajuato " → 201 con el DTO; reserva lugar, guarda solo los campos permitidos y registra el alta', async () => {
    const json = { name: ' Guanajuato ', active: false, nameKey: 'otra', _id: 'x', createdAt: '2020-01-01' };
    const result = await coverageRequest({ method: 'POST', path: '/coverage/states', json });

    expect(result.status).toBe(201);
    expect(JSON.parse(result.text)).toStrictEqual({
      id: NEW_STATE_ID, name: 'Guanajuato', active: true, createdAt: NEW_AT_ISO, updatedAt: NEW_AT_ISO
    });
    expect(db.state.create).toHaveBeenCalledWith({ name: 'Guanajuato', nameKey: 'guanajuato', active: true });
    expectReserved({ key: STATES_KEY });
    expectNotReleased();
    expectChangeLogged({ action: 'CREATE', entity: 'STATE', entityId: NEW_STATE_ID, summaryIncludes: 'Guanajuato' });
  });

  it('el nombre se compara normalizado: " MICHOACÁN " se guarda tal cual (recortado) con nameKey "michoacan"', async () => {
    const result = await coverageRequest({ method: 'POST', path: '/coverage/states', json: { name: ' MICHOACÁN ' } });
    expect(result.status).toBe(201);
    expect(db.state.create).toHaveBeenCalledWith({ name: 'MICHOACÁN', nameKey: 'michoacan', active: true });
  });

  it('nombre repetido (índice único) → 409, regresa el lugar reservado y no registra nada', async () => {
    db.state.create.mockRejectedValue(duplicateKeyError());
    const result = await coverageRequest({ method: 'POST', path: '/coverage/states', json: { name: 'guanajuato' } });

    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.stateRepeated);
    expectReleased({ key: STATES_KEY });
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('ya hay 9 estados activos → 409 sin crear ni registrar', async () => {
    db.counter.reserveLean.mockResolvedValue(null);
    const result = await coverageRequest({ method: 'POST', path: '/coverage/states', json: { name: 'Querétaro' } });

    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.statesFull);
    expect(db.state.create).not.toHaveBeenCalled();
    expect(db.change.create).not.toHaveBeenCalled();
    expectNotReleased();
  });

  it('falla de BD al crear → 500, regresa el lugar reservado y no registra nada', async () => {
    db.state.create.mockRejectedValue(new Error('Mongo caído'));
    const result = await coverageRequest({ method: 'POST', path: '/coverage/states', json: { name: 'Querétaro' } });
    expect(result.status).toBe(500);
    expectReleased({ key: STATES_KEY });
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('nombre de 60 caracteres → 201', async () => {
    const name = 'E'.repeat(MAX_COVERAGE_NAME_LENGTH);
    const result = await coverageRequest({ method: 'POST', path: '/coverage/states', json: { name } });
    expect(result.status).toBe(201);
  });

  it.each([
    { label: 'nombre de 61 caracteres', json: { name: 'E'.repeat(MAX_COVERAGE_NAME_LENGTH + 1) } },
    { label: 'sin nombre', json: {} },
    { label: 'nombre vacío', json: { name: '' } },
    { label: 'nombre numérico', json: { name: 123 } },
    { label: 'nombre null', json: { name: null } },
    { label: 'una lista en lugar del objeto', json: ['Guanajuato'] }
  ])('$label → 400 sin tocar la BD', async ({ json }) => {
    const result = await coverageRequest({ method: 'POST', path: '/coverage/states', json });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.invalid);
    expectNoDbCall();
  });
});

describe('PATCH /api/coverage/states/:id: nombre', () => {
  it('{ name: " Gto " } → 200; guarda nombre y nameKey (lo demás del body no llega) y registra UPDATE', async () => {
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.state.updatedLean.mockResolvedValue({ ...GTO_LEAN, name: 'Gto', nameKey: 'gto' });
    const json = { name: ' Gto ', nameKey: 'otra', createdAt: '2020-01-01' };
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${GTO_ID}`, json });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...GTO_DTO, name: 'Gto' });
    expect(db.state.findOneAndUpdate).toHaveBeenCalledWith(expect.anything(), { $set: { name: 'Gto', nameKey: 'gto' } }, { returnDocument: 'after' });
    expect(db.counter.findOneAndUpdate).not.toHaveBeenCalled();
    expectChangeLogged({ action: 'UPDATE', entity: 'STATE', entityId: GTO_ID, summaryIncludes: 'Gto' });
  });

  it('renombrar a uno que ya existe → 409 y no registra nada', async () => {
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.state.updatedLean.mockRejectedValue(duplicateKeyError());
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${GTO_ID}`, json: { name: 'Jalisco' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.stateRepeated);
    expect(db.change.create).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/coverage/states/:id: activar y desactivar', () => {
  it('reactivar Jalisco → 200; reserva lugar antes de escribir y registra ACTIVATE', async () => {
    db.state.byIdLean.mockResolvedValue(JAL_LEAN);
    db.state.updatedLean.mockResolvedValue({ ...JAL_LEAN, active: true });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${JAL_ID}`, json: { active: true } });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...JAL_DTO, active: true });
    expectReserved({ key: STATES_KEY });
    expect(db.state.findOneAndUpdate).toHaveBeenCalledWith(expect.anything(), { $set: { active: true } }, { returnDocument: 'after' });
    expect(writeFilter({ model: db.state, call: 0 })).toStrictEqual({ _id: JAL_ID, active: false });
    expectNotReleased();
    expectChangeLogged({ action: 'ACTIVATE', entity: 'STATE', entityId: JAL_ID, summaryIncludes: 'Jalisco' });
  });

  it('reactivar con 9 activos → 409 sin escribir nada', async () => {
    db.state.byIdLean.mockResolvedValue(JAL_LEAN);
    db.counter.reserveLean.mockResolvedValue(null);
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${JAL_ID}`, json: { active: true } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.statesFull);
    expect(db.state.findOneAndUpdate).not.toHaveBeenCalled();
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('nombre y activar juntos con 9 activos → 409 y tampoco se guarda el nombre', async () => {
    db.state.byIdLean.mockResolvedValue(JAL_LEAN);
    db.counter.reserveLean.mockResolvedValue(null);
    const json = { name: 'Jal', active: true };
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${JAL_ID}`, json });
    expect(result.status).toBe(409);
    expectNoWrite();
  });

  it('activar uno que ya estaba activo no reserva otro lugar', async () => {
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.state.updatedLean.mockResolvedValue(GTO_LEAN);
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${GTO_ID}`, json: { active: true } });
    expect(result.status).toBe(200);
    expect(db.counter.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('el estado desaparece entre reservar y escribir → 404 y regresa el lugar', async () => {
    db.state.byIdLean.mockResolvedValue(JAL_LEAN);
    db.state.updatedLean.mockResolvedValue(null);
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${JAL_ID}`, json: { active: true } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.stateNotFound);
    expectReleased({ key: STATES_KEY });
  });

  it('desactivar Guanajuato → 200, regresa el lugar y registra DEACTIVATE', async () => {
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.state.updatedLean.mockResolvedValue({ ...GTO_LEAN, active: false });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${GTO_ID}`, json: { active: false } });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...GTO_DTO, active: false });
    expect(db.state.findOneAndUpdate).toHaveBeenCalledWith(expect.anything(), { $set: { active: false } }, { returnDocument: 'after' });
    expect(writeFilter({ model: db.state, call: 0 })).toStrictEqual({ _id: GTO_ID, active: true });
    expectReleased({ key: STATES_KEY });
    expect(db.counter.findOneAndUpdate).not.toHaveBeenCalled();
    expectChangeLogged({ action: 'DEACTIVATE', entity: 'STATE', entityId: GTO_ID, summaryIncludes: 'Guanajuato' });
  });

  it('desactivar uno que ya estaba inactivo no regresa ningún lugar', async () => {
    db.state.byIdLean.mockResolvedValue(JAL_LEAN);
    db.state.updatedLean.mockResolvedValue(JAL_LEAN);
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${JAL_ID}`, json: { active: false } });
    expect(result.status).toBe(200);
    expectNotReleased();
  });
});

describe('PATCH /api/coverage/states/:id: carreras (escritura condicional, spec-10 "Correctitud del contador")', () => {
  // Quien llega segundo (WD 2026-12-03, spec-10 "Decisiones finales de WD antes del PASA"): 200 con el estado tal como
  // quedó, sin error, sin registro de cambio y sin mover el contador.
  it('se leyó inactivo, se reservó, pero otro lo activó primero → 200 ya activo, regresa el lugar y no registra nada', async () => {
    db.state.byIdLean.mockResolvedValue(JAL_LEAN);
    db.state.updatedLean.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...JAL_LEAN, active: true });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${JAL_ID}`, json: { active: true } });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...JAL_DTO, active: true });
    expect(writeFilter({ model: db.state, call: 0 })).toStrictEqual({ _id: JAL_ID, active: false });
    expectReserved({ key: STATES_KEY });
    expectReleased({ key: STATES_KEY });
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('se leyó activo, pero otro lo desactivó primero → 200 ya inactivo, sin tocar el contador y sin registrar nada', async () => {
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.state.updatedLean.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...GTO_LEAN, active: false });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${GTO_ID}`, json: { active: false } });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...GTO_DTO, active: false });
    expect(writeFilter({ model: db.state, call: 0 })).toStrictEqual({ _id: GTO_ID, active: true });
    expect(db.counter.findOneAndUpdate).not.toHaveBeenCalled();
    expectNotReleased();
    expect(db.change.create).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/coverage/states/:id: bordes', () => {
  it.each([
    { label: 'renombrar', json: { name: 'Gto' } },
    { label: 'activar', json: { active: true } }
  ])('$label un id que no es de ningún estado → 404 sin reservar ni registrar', async ({ json }) => {
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${UNKNOWN_ID}`, json });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.stateNotFound);
    expect(db.counter.findOneAndUpdate).not.toHaveBeenCalled();
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it.each(['no-es-un-id', '123'])('id %j que no es ObjectId → 404 sin tocar la BD', async (id) => {
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${id}`, json: { active: true } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.stateNotFound);
    expectNoDbCall();
  });

  it.each([
    { label: 'active como texto', json: { active: 'true' } },
    { label: 'nombre vacío', json: { name: '' } },
    { label: 'nombre de 61 caracteres', json: { name: 'E'.repeat(MAX_COVERAGE_NAME_LENGTH + 1) } }
  ])('$label → 400 sin tocar la BD', async ({ json }) => {
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/states/${GTO_ID}`, json });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.invalid);
    expectNoDbCall();
  });
});
