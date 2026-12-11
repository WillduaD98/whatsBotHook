// POST /api/coverage/states/:stateId/cities y PATCH /api/coverage/cities/:id (spec-10) por HTTP: router real de /api,
// requireAuth real, Zod, service, mappers y errorHandler reales; solo la BD es falsa (proyecto vitest "cobertura").
// Reglas (spec-10 "Contrato técnico" y decisiones de WD 2026-12-03):
// - Orden: sesión → forma (Zod, 400) → id con forma válida (404 sin BD) → el estado existe (404) → tope → alta.
// - Nombre de hasta 60, recortado, `nameKey` normalizado; repetido DENTRO de su estado (activo o inactivo) → 409.
// - Tope de 9 ciudades activas POR estado (contador `activeCities:<stateId>`): al crear y al reactivar.
// - Padre inactivo: crear o activar una ciudad de un estado inactivo se permite (el bot solo usa lo activo en cascada).
// EN ROJO hasta que existan las rutas.
import { describe, expect, it } from 'vitest';
import { MAX_COVERAGE_NAME_LENGTH } from '../shared/limits.constants.js';
import { coverageDb as db, NEW_CITY_ID } from './helpers/coverageDbMocks.js';
import {
  COVERAGE_ERRORS,
  duplicateKeyError,
  GTO_ID,
  GTO_LEAN,
  IRAPUATO_DTO,
  IRAPUATO_ID,
  IRAPUATO_LEAN,
  JAL_ID,
  JAL_LEAN,
  LEON_DTO,
  LEON_ID,
  LEON_LEAN,
  UNKNOWN_ID
} from './helpers/coverageFixtures.js';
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

/** Llave del contador de ciudades activas de Guanajuato que fija el spec (`activeCities:<stateId>`): esperado literal. */
const GTO_CITIES_KEY = `activeCities:${GTO_ID}`;
const NEW_AT_ISO = '2026-12-03T15:30:00.000Z';

/** Primer documento que recibió `CoverageCity.create`, con el `stateId` como texto para compararlo. */
function createdCity(): object {
  const [doc] = db.city.create.mock.calls[0] ?? [];
  return { ...doc, stateId: String(doc.stateId) };
}

describe('POST /api/coverage/states/:stateId/cities', () => {
  it('" León " en Guanajuato → 201 con el DTO; reserva lugar del estado y registra el alta', async () => {
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    const json = { name: ' León ', stateId: JAL_ID, active: false, nameKey: 'otra' };
    const result = await coverageRequest({ method: 'POST', path: `/coverage/states/${GTO_ID}/cities`, json });

    expect(result.status).toBe(201);
    expect(JSON.parse(result.text)).toStrictEqual({
      id: NEW_CITY_ID, stateId: GTO_ID, name: 'León', active: true, createdAt: NEW_AT_ISO, updatedAt: NEW_AT_ISO
    });
    expect(createdCity()).toStrictEqual({ stateId: GTO_ID, name: 'León', nameKey: 'leon', active: true });
    expectReserved({ key: GTO_CITIES_KEY });
    expectChangeLogged({ action: 'CREATE', entity: 'CITY', entityId: NEW_CITY_ID, summaryIncludes: 'León' });
  });

  it('en un estado inactivo se permite (su contador es el de ese estado)', async () => {
    db.state.byIdLean.mockResolvedValue(JAL_LEAN);
    const result = await coverageRequest({ method: 'POST', path: `/coverage/states/${JAL_ID}/cities`, json: { name: 'Guadalajara' } });
    expect(result.status).toBe(201);
    expectReserved({ key: `activeCities:${JAL_ID}` });
  });

  it('repetida dentro del estado → 409, regresa el lugar y no registra nada', async () => {
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.city.create.mockRejectedValue(duplicateKeyError());
    const result = await coverageRequest({ method: 'POST', path: `/coverage/states/${GTO_ID}/cities`, json: { name: 'LEON' } });

    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.cityRepeated);
    expectReleased({ key: GTO_CITIES_KEY });
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('ya hay 9 ciudades activas en el estado → 409 sin crear ni registrar', async () => {
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.counter.reserveLean.mockResolvedValue(null);
    const result = await coverageRequest({ method: 'POST', path: `/coverage/states/${GTO_ID}/cities`, json: { name: 'Celaya' } });

    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.citiesFull);
    expectNoWrite();
  });

  it('estado que no existe → 404 sin reservar ni crear', async () => {
    const result = await coverageRequest({ method: 'POST', path: `/coverage/states/${UNKNOWN_ID}/cities`, json: { name: 'Celaya' } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.stateNotFound);
    expectNoWrite();
  });

  it.each(['no-es-un-id', '123'])('stateId %j que no es ObjectId → 404 sin tocar la BD', async (id) => {
    const result = await coverageRequest({ method: 'POST', path: `/coverage/states/${id}/cities`, json: { name: 'Celaya' } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.stateNotFound);
    expectNoDbCall();
  });

  it('nombre de 60 caracteres → 201', async () => {
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    const name = 'C'.repeat(MAX_COVERAGE_NAME_LENGTH);
    const result = await coverageRequest({ method: 'POST', path: `/coverage/states/${GTO_ID}/cities`, json: { name } });
    expect(result.status).toBe(201);
  });

  it.each([
    { label: 'nombre de 61 caracteres', json: { name: 'C'.repeat(MAX_COVERAGE_NAME_LENGTH + 1) } },
    { label: 'sin nombre', json: {} },
    { label: 'nombre numérico', json: { name: 7 } }
  ])('$label → 400 antes de buscar el estado (aunque no exista)', async ({ json }) => {
    const result = await coverageRequest({ method: 'POST', path: `/coverage/states/${UNKNOWN_ID}/cities`, json });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.invalid);
    expectNoDbCall();
  });
});

describe('PATCH /api/coverage/cities/:id', () => {
  it('{ name: "León de los Aldama" } → 200 con nameKey nuevo y registra UPDATE', async () => {
    db.city.byIdLean.mockResolvedValue(LEON_LEAN);
    db.city.updatedLean.mockResolvedValue({ ...LEON_LEAN, name: 'León de los Aldama', nameKey: 'leon de los aldama' });
    const json = { name: 'León de los Aldama', stateId: JAL_ID };
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${LEON_ID}`, json });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...LEON_DTO, name: 'León de los Aldama' });
    expect(db.city.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      { $set: { name: 'León de los Aldama', nameKey: 'leon de los aldama' } },
      { returnDocument: 'after' }
    );
    expectChangeLogged({ action: 'UPDATE', entity: 'CITY', entityId: LEON_ID, summaryIncludes: 'León de los Aldama' });
  });

  it('renombrar a una que ya existe en el estado → 409', async () => {
    db.city.byIdLean.mockResolvedValue(LEON_LEAN);
    db.city.updatedLean.mockRejectedValue(duplicateKeyError());
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${LEON_ID}`, json: { name: 'Irapuato' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.cityRepeated);
  });

  it('reactivar Irapuato → 200; reserva lugar en el contador de SU estado y registra ACTIVATE', async () => {
    db.city.byIdLean.mockResolvedValue(IRAPUATO_LEAN);
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.city.updatedLean.mockResolvedValue({ ...IRAPUATO_LEAN, active: true });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${IRAPUATO_ID}`, json: { active: true } });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...IRAPUATO_DTO, active: true });
    expectReserved({ key: GTO_CITIES_KEY });
    expect(writeFilter({ model: db.city, call: 0 })).toStrictEqual({ _id: IRAPUATO_ID, active: false });
    expectChangeLogged({ action: 'ACTIVATE', entity: 'CITY', entityId: IRAPUATO_ID, summaryIncludes: 'Irapuato' });
  });

  it('reactivar con 9 activas en el estado → 409 sin escribir nada', async () => {
    db.city.byIdLean.mockResolvedValue(IRAPUATO_LEAN);
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.counter.reserveLean.mockResolvedValue(null);
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${IRAPUATO_ID}`, json: { active: true } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.citiesFull);
    expect(db.city.findOneAndUpdate).not.toHaveBeenCalled();
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('activar una ciudad cuyo estado está inactivo se permite', async () => {
    const jaliscoCity = { ...IRAPUATO_LEAN, stateId: JAL_LEAN._id };
    db.city.byIdLean.mockResolvedValue(jaliscoCity);
    db.state.byIdLean.mockResolvedValue(JAL_LEAN);
    db.city.updatedLean.mockResolvedValue({ ...jaliscoCity, active: true });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${IRAPUATO_ID}`, json: { active: true } });
    expect(result.status).toBe(200);
    expectReserved({ key: `activeCities:${JAL_ID}` });
  });

  it('desactivar León → 200, regresa el lugar de su estado y registra DEACTIVATE', async () => {
    db.city.byIdLean.mockResolvedValue(LEON_LEAN);
    db.city.updatedLean.mockResolvedValue({ ...LEON_LEAN, active: false });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${LEON_ID}`, json: { active: false } });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...LEON_DTO, active: false });
    expect(writeFilter({ model: db.city, call: 0 })).toStrictEqual({ _id: LEON_ID, active: true });
    expectReleased({ key: GTO_CITIES_KEY });
    expectChangeLogged({ action: 'DEACTIVATE', entity: 'CITY', entityId: LEON_ID, summaryIncludes: 'León' });
  });

  it('desactivar una que ya estaba inactiva no regresa ningún lugar', async () => {
    db.city.byIdLean.mockResolvedValue(IRAPUATO_LEAN);
    db.city.updatedLean.mockResolvedValue(IRAPUATO_LEAN);
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${IRAPUATO_ID}`, json: { active: false } });
    expect(result.status).toBe(200);
    expectNotReleased();
  });

  // Carreras, quien llega segundo (WD 2026-12-03, spec-10 "Decisiones finales de WD antes del PASA"): 200 con la ciudad
  // tal como quedó, sin error, sin registro de cambio y sin mover el contador.
  it('carrera al activar: otro la activó primero → 200 ya activa, regresa el lugar y no registra nada', async () => {
    db.city.byIdLean.mockResolvedValue(IRAPUATO_LEAN);
    db.state.byIdLean.mockResolvedValue(GTO_LEAN);
    db.city.updatedLean.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...IRAPUATO_LEAN, active: true });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${IRAPUATO_ID}`, json: { active: true } });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...IRAPUATO_DTO, active: true });
    expect(writeFilter({ model: db.city, call: 0 })).toStrictEqual({ _id: IRAPUATO_ID, active: false });
    expectReserved({ key: GTO_CITIES_KEY });
    expectReleased({ key: GTO_CITIES_KEY });
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('carrera al desactivar: otro la desactivó primero → 200 ya inactiva, sin tocar el contador y sin registrar nada', async () => {
    db.city.byIdLean.mockResolvedValue(LEON_LEAN);
    db.city.updatedLean.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...LEON_LEAN, active: false });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${LEON_ID}`, json: { active: false } });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...LEON_DTO, active: false });
    expect(writeFilter({ model: db.city, call: 0 })).toStrictEqual({ _id: LEON_ID, active: true });
    expect(db.counter.findOneAndUpdate).not.toHaveBeenCalled();
    expectNotReleased();
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'renombrar', json: { name: 'Celaya' } },
    { label: 'activar', json: { active: true } }
  ])('$label una ciudad que no existe → 404 sin reservar ni registrar', async ({ json }) => {
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${UNKNOWN_ID}`, json });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.cityNotFound);
    expect(db.counter.findOneAndUpdate).not.toHaveBeenCalled();
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('id que no es ObjectId → 404 sin tocar la BD', async () => {
    const result = await coverageRequest({ method: 'PATCH', path: '/coverage/cities/no-es-un-id', json: { active: true } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.cityNotFound);
    expectNoDbCall();
  });

  it('active como texto → 400 sin tocar la BD', async () => {
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/cities/${LEON_ID}`, json: { active: 'false' } });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.invalid);
    expectNoDbCall();
  });
});
