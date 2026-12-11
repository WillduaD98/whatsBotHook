// "Días inhábiles" de la Cartera (spec-50 E1), por HTTP con el router REAL de la Cartera y requireAuth real; el
// servicio, el mapper y el calendario corren reales sobre la BD falsa de helpers/nonWorkingDayStore.ts. Hoy es lunes
// 4 de enero de 2027 (hora de México). Esperados literales del spec ("Bordes", P3, decisiones de E1 y del Arquitecto):
// - las 3 rutas son privadas (sin token → 401, sin tocar la BD);
// - la lista del año: los festivos oficiales (LEY/BANCARIO) que WD no quitó y los que agregó (AGREGADO, sin nombre),
//   en orden; sin año, el de hoy; fuera de 2020..2100, no entero o con una llave de más → 400 DATOS_INVALIDOS;
// - agregar o quitar solo de hoy en adelante: antes → 400 "Solo puedes cambiar días de hoy en adelante." (DIA_PASADO);
// - agregar un fin de semana o un festivo, repetir un cambio o quitar un día que no es oficial ni agregado: 200 sin
//   escribir nada; quitar un día agregado o agregar un festivo quitado borra el cambio; el actor sale del token;
// - un día que no existe, mal escrito o un body con llaves de más → 400 DATOS_INVALIDOS; después de cada cambio se
//   recarga el calendario (lectura de todos los cambios).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = await vi.hoisted(async () => import('./helpers/nonWorkingDayStore.js'));
vi.mock('../models/NonWorkingDayOverride.js', () => store.fakeNonWorkingDayModule);

import { parseJson } from './helpers/json.js';
import { nonWorkingDayOverrides, resetNonWorkingDays } from './helpers/nonWorkingDayStore.js';
import { PORTFOLIO_PANEL_USER, portfolioRequest } from './helpers/portfolioRoutesHarness.js';

const NOW = new Date('2027-01-04T12:00:00-06:00');
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const PAST_DAY = { message: 'Solo puedes cambiar días de hoy en adelante.', code: 'DIA_PASADO' };
const model = store.fakeNonWorkingDayModule.NonWorkingDayOverride;
/** Los festivos oficiales de 2027 (ley y bancarios) como los lista el panel: día y de dónde sale. */
const OFFICIAL_2027 = [
  ['2027-01-01', 'LEY'], ['2027-02-01', 'LEY'], ['2027-03-15', 'LEY'], ['2027-03-25', 'BANCARIO'], ['2027-03-26', 'BANCARIO'],
  ['2027-05-01', 'LEY'], ['2027-09-16', 'LEY'], ['2027-11-02', 'BANCARIO'], ['2027-11-15', 'LEY'], ['2027-12-12', 'BANCARIO'],
  ['2027-12-25', 'LEY']
] as const;
const OFFICIAL_DAYS = OFFICIAL_2027.map(([day, source]) => ({ day, name: expect.any(String), source }));

beforeEach(() => {
  resetNonWorkingDays();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('las rutas son privadas (requireAuth)', () => {
  it.each([
    ['GET', '/portfolio/non-working-days?year=2027'],
    ['POST', '/portfolio/non-working-days'],
    ['DELETE', '/portfolio/non-working-days/2027-02-01']
  ] as const)('%s %s sin token → 401, sin tocar la BD', async (method, path) => {
    const result = await portfolioRequest({ method, path, json: method === 'POST' ? { day: '2027-01-05' } : undefined, authorization: null });
    expect(result.status).toBe(401);
    expect([model.find.mock.calls, model.updateOne.mock.calls, model.deleteOne.mock.calls]).toStrictEqual([[], [], []]);
  });
});

describe('GET /api/portfolio/non-working-days · la lista del año', () => {
  it('?year=2027 → los oficiales de la ley y bancarios, en orden, con hoy', async () => {
    const result = await portfolioRequest({ method: 'GET', path: '/portfolio/non-working-days?year=2027' });
    expect([result.status, parseJson(result.text)]).toStrictEqual([200, { year: 2027, today: '2027-01-04', days: OFFICIAL_DAYS }]);
  });

  it('sin año → el de hoy (2027)', async () => {
    expect(parseJson((await portfolioRequest({ method: 'GET', path: '/portfolio/non-working-days' })).text)).toMatchObject({ year: 2027 });
  });

  it.each(['?year=2019', '?year=2101', '?year=2027.5', '?year=abc', '?year=2027&x=1'])('%s → 400 DATOS_INVALIDOS', async (query) => {
    const result = await portfolioRequest({ method: 'GET', path: `/portfolio/non-working-days${query}` });
    expect([result.status, parseJson(result.text)]).toStrictEqual([400, INVALID_DATA]);
  });

  it('?year=2020 y ?year=2100 (los topes) → 200', async () => {
    const statuses = [];
    for (const year of [2020, 2100]) statuses.push((await portfolioRequest({ method: 'GET', path: `/portfolio/non-working-days?year=${year}` })).status);
    expect(statuses).toStrictEqual([200, 200]);
  });
});

describe('POST /api/portfolio/non-working-days · agregar un día', () => {
  it('martes 5 de enero → se guarda AGREGAR con el usuario del token y la hora; sale en la lista sin nombre; se recarga el calendario', async () => {
    const result = await portfolioRequest({ method: 'POST', path: '/portfolio/non-working-days', json: { day: '2027-01-05' } });
    expect(result.status).toBe(200);
    expect(nonWorkingDayOverrides).toStrictEqual([{ day: '2027-01-05', kind: 'AGREGAR', by: PORTFOLIO_PANEL_USER, at: NOW }]);
    expect(parseJson(result.text)).toStrictEqual({
      year: 2027, today: '2027-01-04', days: [OFFICIAL_DAYS[0], { day: '2027-01-05', name: null, source: 'AGREGADO' }, ...OFFICIAL_DAYS.slice(1)]
    });
    expect(model.find.mock.calls.some(([filter]) => Object.keys(filter).length === 0)).toBe(true);
  });

  it('hoy mismo sí se puede; ayer → 400 DIA_PASADO sin escribir', async () => {
    const today = await portfolioRequest({ method: 'POST', path: '/portfolio/non-working-days', json: { day: '2027-01-04' } });
    const yesterday = await portfolioRequest({ method: 'POST', path: '/portfolio/non-working-days', json: { day: '2027-01-03' } });
    expect([today.status, yesterday.status, parseJson(yesterday.text)]).toStrictEqual([200, 400, PAST_DAY]);
    expect(nonWorkingDayOverrides.map((doc) => doc.day)).toStrictEqual(['2027-01-04']);
  });

  it.each([
    { label: 'un sábado (ya es inhábil)', day: '2027-01-09' },
    { label: 'un festivo de ley (ya es inhábil)', day: '2027-02-01' }
  ])('$label → 200 sin escribir nada', async ({ day }) => {
    const result = await portfolioRequest({ method: 'POST', path: '/portfolio/non-working-days', json: { day } });
    expect([result.status, model.updateOne.mock.calls, model.deleteOne.mock.calls]).toStrictEqual([200, [], []]);
  });

  it('el mismo día dos veces (doble clic) → un solo cambio guardado', async () => {
    for (let click = 0; click < 2; click += 1) await portfolioRequest({ method: 'POST', path: '/portfolio/non-working-days', json: { day: '2027-01-05' } });
    expect([nonWorkingDayOverrides.length, model.updateOne.mock.calls.length]).toStrictEqual([1, 1]);
  });

  it.each([
    { label: 'día que no existe', json: { day: '2027-02-30' } },
    { label: 'mal escrito', json: { day: '5/1/2027' } },
    { label: 'sin día', json: {} },
    { label: 'con una llave de más (el actor no viene del body)', json: { day: '2027-01-05', by: 'otro-usuario' } }
  ])('$label → 400 DATOS_INVALIDOS sin escribir', async ({ json }) => {
    const result = await portfolioRequest({ method: 'POST', path: '/portfolio/non-working-days', json });
    expect([result.status, parseJson(result.text), nonWorkingDayOverrides]).toStrictEqual([400, INVALID_DATA, []]);
  });
});

describe('DELETE /api/portfolio/non-working-days/:day · quitar un día', () => {
  it('un festivo de ley futuro (1 de febrero) → se guarda QUITAR y ya no sale en la lista', async () => {
    const result = await portfolioRequest({ method: 'DELETE', path: '/portfolio/non-working-days/2027-02-01' });
    expect(nonWorkingDayOverrides).toStrictEqual([{ day: '2027-02-01', kind: 'QUITAR', by: PORTFOLIO_PANEL_USER, at: NOW }]);
    expect(parseJson(result.text)).toStrictEqual({ year: 2027, today: '2027-01-04', days: OFFICIAL_DAYS.filter((day) => day.day !== '2027-02-01') });
  });

  it('un día que WD agregó → se borra el cambio (vuelve a ser hábil)', async () => {
    await portfolioRequest({ method: 'POST', path: '/portfolio/non-working-days', json: { day: '2027-01-05' } });
    const result = await portfolioRequest({ method: 'DELETE', path: '/portfolio/non-working-days/2027-01-05' });
    expect([result.status, nonWorkingDayOverrides, parseJson(result.text)]).toStrictEqual([200, [], { year: 2027, today: '2027-01-04', days: OFFICIAL_DAYS }]);
  });

  it('agregar de nuevo un festivo que WD quitó → se borra el cambio (vuelve a como dice la ley)', async () => {
    await portfolioRequest({ method: 'DELETE', path: '/portfolio/non-working-days/2027-02-01' });
    await portfolioRequest({ method: 'POST', path: '/portfolio/non-working-days', json: { day: '2027-02-01' } });
    expect(nonWorkingDayOverrides).toStrictEqual([]);
  });

  it('un día hábil que no es oficial ni agregado → 200 sin cambios: la lista del año queda igual y no se escribe nada', async () => {
    const result = await portfolioRequest({ method: 'DELETE', path: '/portfolio/non-working-days/2027-01-06' });
    expect([result.status, parseJson(result.text)]).toStrictEqual([200, { year: 2027, today: '2027-01-04', days: OFFICIAL_DAYS }]);
    expect([model.updateOne.mock.calls, model.deleteOne.mock.calls]).toStrictEqual([[], []]);
  });

  it.each([
    { label: 'un día pasado (25 dic 2026)', day: '2026-12-25', status: 400, body: PAST_DAY },
    { label: 'un día que no existe', day: '2027-02-30', status: 400, body: INVALID_DATA }
  ])('$label → $status sin escribir', async ({ day, status, body }) => {
    const result = await portfolioRequest({ method: 'DELETE', path: `/portfolio/non-working-days/${day}` });
    expect([result.status, parseJson(result.text), nonWorkingDayOverrides]).toStrictEqual([status, body, []]);
  });
});
