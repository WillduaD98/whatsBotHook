// POST /api/coverage/cities/:cityId/circles y PATCH /api/coverage/circles/:id (spec-10) por HTTP: router real de
// /api, requireAuth real, Zod, service, mappers y errorHandler reales; solo la BD es falsa (proyecto vitest "cobertura").
// Reglas (spec-10 "Contrato técnico" y decisiones de WD 2026-12-03):
// - Zona = círculo: nombre (hasta 60), tipo CON_COBERTURA | REVISAR_ASESOR | SIN_COBERTURA, centro { lat, lng } que
//   pone el equipo, radio de 100 m a 30 km (fuera → 400 con su texto) y `googlePlaceId` opcional de hasta 512.
// - El opcional ausente no se guarda ni se manda en el DTO. Repetida dentro de su ciudad → 409.
// - Las zonas NO tienen tope ni contador. Activar una zona de una ciudad inactiva se permite.
// EN ROJO hasta que existan las rutas.
import { describe, expect, it } from 'vitest';
import {
  COVERAGE_MAX_RADIUS_METERS,
  COVERAGE_MIN_RADIUS_METERS,
  MAX_COVERAGE_NAME_LENGTH,
  MAX_GOOGLE_PLACE_ID_LENGTH
} from '../shared/limits.constants.js';
import { coverageDb as db, NEW_CIRCLE_ID } from './helpers/coverageDbMocks.js';
import {
  CENTRO_DTO,
  CENTRO_ID,
  CENTRO_LEAN,
  COVERAGE_ERRORS,
  duplicateKeyError,
  IRAPUATO_ID,
  IRAPUATO_LEAN,
  JOYAS_DTO,
  JOYAS_ID,
  JOYAS_LEAN,
  LEON_ID,
  LEON_LEAN,
  UNKNOWN_ID
} from './helpers/coverageFixtures.js';
import { coverageRequest, expectChangeLogged, expectNoDbCall, expectNoWrite } from './helpers/coverageRoutesHarness.js';

const NEW_AT_ISO = '2026-12-03T15:30:00.000Z';
const CENTER = { lat: 21.1221, lng: -101.6827 };
/** Alta válida de la zona "Centro" de León. */
const CENTRO_BODY = { name: ' Centro ', kind: 'CON_COBERTURA', center: CENTER, radiusMeters: 1200, googlePlaceId: 'ChIJ-centro-leon' };
const LEON_CIRCLES = `/coverage/cities/${LEON_ID}/circles`;

/** Primer documento que recibió `CoverageCircle.create`, con el `cityId` como texto para compararlo. */
function createdCircle(): object {
  const [doc] = db.circle.create.mock.calls[0] ?? [];
  return { ...doc, cityId: String(doc.cityId) };
}

/** Ninguna operación del contador del tope (las zonas no tienen tope). */
function expectNoCounter(): void {
  expect(db.counter.updateOne).not.toHaveBeenCalled();
  expect(db.counter.findOneAndUpdate).not.toHaveBeenCalled();
}

describe('POST /api/coverage/cities/:cityId/circles: alta', () => {
  it('"Centro" en León → 201 con el DTO; guarda solo los campos permitidos, sin contador, y registra el alta', async () => {
    db.city.byIdLean.mockResolvedValue(LEON_LEAN);
    const json = { ...CENTRO_BODY, cityId: IRAPUATO_ID, active: false, nameKey: 'otra' };
    const result = await coverageRequest({ method: 'POST', path: LEON_CIRCLES, json });

    expect(result.status).toBe(201);
    expect(JSON.parse(result.text)).toStrictEqual({ ...CENTRO_DTO, id: NEW_CIRCLE_ID, createdAt: NEW_AT_ISO, updatedAt: NEW_AT_ISO });
    expect(createdCircle()).toStrictEqual({
      cityId: LEON_ID,
      name: 'Centro',
      nameKey: 'centro',
      kind: 'CON_COBERTURA',
      center: CENTER,
      radiusMeters: 1200,
      googlePlaceId: 'ChIJ-centro-leon',
      active: true
    });
    expectNoCounter();
    expectChangeLogged({ action: 'CREATE', entity: 'CIRCLE', entityId: NEW_CIRCLE_ID, summaryIncludes: 'Centro' });
  });

  it('sin googlePlaceId → no se guarda la clave y el DTO no la manda', async () => {
    db.city.byIdLean.mockResolvedValue(LEON_LEAN);
    const json = { name: 'Las Joyas', kind: 'SIN_COBERTURA', center: { lat: 21.0801, lng: -101.7302 }, radiusMeters: 800 };
    const result = await coverageRequest({ method: 'POST', path: LEON_CIRCLES, json });

    expect(result.status).toBe(201);
    expect(JSON.parse(result.text)).toStrictEqual({
      ...JOYAS_DTO, id: NEW_CIRCLE_ID, active: true, createdAt: NEW_AT_ISO, updatedAt: NEW_AT_ISO
    });
    expect(createdCircle()).not.toHaveProperty('googlePlaceId');
  });

  it.each(['CON_COBERTURA', 'REVISAR_ASESOR', 'SIN_COBERTURA'])('tipo %s → 201', async (kind) => {
    db.city.byIdLean.mockResolvedValue(LEON_LEAN);
    const result = await coverageRequest({ method: 'POST', path: LEON_CIRCLES, json: { ...CENTRO_BODY, kind } });
    expect(result.status).toBe(201);
    expect(createdCircle()).toMatchObject({ kind });
  });

  it('en una ciudad inactiva se permite', async () => {
    db.city.byIdLean.mockResolvedValue(IRAPUATO_LEAN);
    const path = `/coverage/cities/${IRAPUATO_ID}/circles`;
    const result = await coverageRequest({ method: 'POST', path, json: CENTRO_BODY });
    expect(result.status).toBe(201);
  });

  it('repetida dentro de la ciudad → 409 y no registra nada', async () => {
    db.city.byIdLean.mockResolvedValue(LEON_LEAN);
    db.circle.create.mockRejectedValue(duplicateKeyError());
    const result = await coverageRequest({ method: 'POST', path: LEON_CIRCLES, json: { ...CENTRO_BODY, name: 'CENTRO' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.circleRepeated);
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('ciudad que no existe → 404 sin crear', async () => {
    const path = `/coverage/cities/${UNKNOWN_ID}/circles`;
    const result = await coverageRequest({ method: 'POST', path, json: CENTRO_BODY });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.cityNotFound);
    expectNoWrite();
  });

  it('cityId que no es ObjectId → 404 sin tocar la BD', async () => {
    const result = await coverageRequest({ method: 'POST', path: '/coverage/cities/no-es-un-id/circles', json: CENTRO_BODY });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.cityNotFound);
    expectNoDbCall();
  });
});

describe('POST /api/coverage/cities/:cityId/circles: bordes de la entrada', () => {
  it.each([
    { label: 'radio de 100 m', patch: { radiusMeters: COVERAGE_MIN_RADIUS_METERS } },
    { label: 'radio de 30 km', patch: { radiusMeters: COVERAGE_MAX_RADIUS_METERS } },
    { label: 'nombre de 60 caracteres', patch: { name: 'Z'.repeat(MAX_COVERAGE_NAME_LENGTH) } },
    { label: 'place_id de 512 caracteres', patch: { googlePlaceId: 'P'.repeat(MAX_GOOGLE_PLACE_ID_LENGTH) } }
  ])('$label → 201', async ({ patch }) => {
    db.city.byIdLean.mockResolvedValue(LEON_LEAN);
    const result = await coverageRequest({ method: 'POST', path: LEON_CIRCLES, json: { ...CENTRO_BODY, ...patch } });
    expect(result.status).toBe(201);
  });

  it.each([
    { label: 'radio de 99 m', radiusMeters: COVERAGE_MIN_RADIUS_METERS - 1 },
    { label: 'radio de 30 001 m', radiusMeters: COVERAGE_MAX_RADIUS_METERS + 1 }
  ])('$label → 400 "El radio debe estar entre 100 metros y 30 km." sin tocar la BD', async ({ radiusMeters }) => {
    const result = await coverageRequest({ method: 'POST', path: LEON_CIRCLES, json: { ...CENTRO_BODY, radiusMeters } });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.radius);
    expectNoDbCall();
  });

  it.each([
    { label: 'nombre de 61 caracteres', json: { ...CENTRO_BODY, name: 'Z'.repeat(MAX_COVERAGE_NAME_LENGTH + 1) } },
    { label: 'place_id de 513 caracteres', json: { ...CENTRO_BODY, googlePlaceId: 'P'.repeat(MAX_GOOGLE_PLACE_ID_LENGTH + 1) } },
    { label: 'tipo desconocido', json: { ...CENTRO_BODY, kind: 'OTRO' } },
    { label: 'sin centro', json: { name: 'Centro', kind: 'CON_COBERTURA', radiusMeters: 1200 } },
    { label: 'centro sin lng', json: { ...CENTRO_BODY, center: { lat: 21.1221 } } },
    { label: 'radio como texto', json: { ...CENTRO_BODY, radiusMeters: '1200' } },
    { label: 'sin radio', json: { name: 'Centro', kind: 'CON_COBERTURA', center: CENTER } }
  ])('$label → 400 sin tocar la BD', async ({ json }) => {
    const result = await coverageRequest({ method: 'POST', path: LEON_CIRCLES, json });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.invalid);
    expectNoDbCall();
  });
});

describe('PATCH /api/coverage/circles/:id', () => {
  it('mover y agrandar: { center, radiusMeters } → 200 con el DTO y registra UPDATE (sin contador)', async () => {
    const moved = { lat: 21.1301, lng: -101.69 };
    db.circle.byIdLean.mockResolvedValue(CENTRO_LEAN);
    db.circle.updatedLean.mockResolvedValue({ ...CENTRO_LEAN, center: moved, radiusMeters: 2500 });
    const json = { center: moved, radiusMeters: 2500, cityId: IRAPUATO_ID };
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/circles/${CENTRO_ID}`, json });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...CENTRO_DTO, center: moved, radiusMeters: 2500 });
    expect(db.circle.findOneAndUpdate).toHaveBeenCalledWith(expect.anything(), { $set: { center: moved, radiusMeters: 2500 } }, { returnDocument: 'after' });
    expectNoCounter();
    expectChangeLogged({ action: 'UPDATE', entity: 'CIRCLE', entityId: CENTRO_ID, summaryIncludes: 'Centro' });
  });

  it('cambiar el tipo a REVISAR_ASESOR → 200', async () => {
    db.circle.byIdLean.mockResolvedValue(CENTRO_LEAN);
    db.circle.updatedLean.mockResolvedValue({ ...CENTRO_LEAN, kind: 'REVISAR_ASESOR' });
    const json = { kind: 'REVISAR_ASESOR' };
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/circles/${CENTRO_ID}`, json });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...CENTRO_DTO, kind: 'REVISAR_ASESOR' });
    expect(db.circle.findOneAndUpdate).toHaveBeenCalledWith(expect.anything(), { $set: { kind: 'REVISAR_ASESOR' } }, { returnDocument: 'after' });
  });

  it('desactivar "Centro" → 200 y registra DEACTIVATE, sin contador', async () => {
    db.circle.byIdLean.mockResolvedValue(CENTRO_LEAN);
    db.circle.updatedLean.mockResolvedValue({ ...CENTRO_LEAN, active: false });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/circles/${CENTRO_ID}`, json: { active: false } });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...CENTRO_DTO, active: false });
    expectNoCounter();
    expectChangeLogged({ action: 'DEACTIVATE', entity: 'CIRCLE', entityId: CENTRO_ID, summaryIncludes: 'Centro' });
  });

  it('activar "Las Joyas" aunque su ciudad esté inactiva → 200 y registra ACTIVATE', async () => {
    db.circle.byIdLean.mockResolvedValue(JOYAS_LEAN);
    db.city.byIdLean.mockResolvedValue({ ...LEON_LEAN, active: false });
    db.circle.updatedLean.mockResolvedValue({ ...JOYAS_LEAN, active: true });
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/circles/${JOYAS_ID}`, json: { active: true } });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...JOYAS_DTO, active: true });
    expectNoCounter();
    expectChangeLogged({ action: 'ACTIVATE', entity: 'CIRCLE', entityId: JOYAS_ID, summaryIncludes: 'Las Joyas' });
  });

  it('renombrar a una que ya existe en la ciudad → 409', async () => {
    db.circle.byIdLean.mockResolvedValue(CENTRO_LEAN);
    db.circle.updatedLean.mockRejectedValue(duplicateKeyError());
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/circles/${CENTRO_ID}`, json: { name: 'las joyas' } });
    expect(result.status).toBe(409);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.circleRepeated);
    expect(db.circle.findOneAndUpdate).toHaveBeenCalledWith(expect.anything(), { $set: { name: 'las joyas', nameKey: 'las joyas' } }, { returnDocument: 'after' });
  });

  it('agrandar a 30 001 m → 400 con el texto del radio, sin tocar la BD', async () => {
    const json = { radiusMeters: COVERAGE_MAX_RADIUS_METERS + 1 };
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/circles/${CENTRO_ID}`, json });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.radius);
    expectNoDbCall();
  });

  it('zona que no existe → 404 sin registrar', async () => {
    const result = await coverageRequest({ method: 'PATCH', path: `/coverage/circles/${UNKNOWN_ID}`, json: { radiusMeters: 900 } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.circleNotFound);
    expect(db.change.create).not.toHaveBeenCalled();
  });

  it('id que no es ObjectId → 404 sin tocar la BD', async () => {
    const result = await coverageRequest({ method: 'PATCH', path: '/coverage/circles/no-es-un-id', json: { radiusMeters: 900 } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(COVERAGE_ERRORS.circleNotFound);
    expectNoDbCall();
  });
});
