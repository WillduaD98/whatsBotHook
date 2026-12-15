// Tests de GET /api/credits (handler listCredits → service listCredits → mapper; spec-03b pasos 2a y 2c-1).
// Reglas:
// - Búsqueda (D2, §24): el texto va a un `$regex` de Mongo, así que se escapa. Si trae dígitos, se busca solo en sus
//   dígitos (normalizeCreditNumber), como antes; si no, el texto TAL CUAL: "." o "*" son literales, no comodines.
//   Sin búsqueda, sin filtro. El mismo filtro se usa para la página y para el total.
//   spec-56 E1c ("Bordes de E1c" 1, cambio declarado): el mismo texto y la misma regla buscan en el número de crédito
//   Y en el número de cliente (`$or`).
// - Paginación (igual que hoy): más recientes primero; página ≥ 1, tamaño entre 1 y 100 (20 por defecto).
// - Respuesta (D-a, 2c-1): cada crédito con exactamente id (string), numeroCredito, nombre, clabe, referencia y
//   activo (spec-56 E1c, cambio declarado: y numeroCliente, null si no tiene); sin _id, __v ni fechas. Si BD falla → 500 { message: 'Error interno del servidor' } (spec-41).
// Se monta el handler real en un express() efímero; solo se aísla el modelo Credit (la BD). La autenticación de la
// ruta (requireAuth) no es la pieza bajo prueba aquí.
import express from 'express';
import { Types } from 'mongoose';
import type { QueryFilter } from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TextInput } from '../types/text.types.js';
import type { CreditLean } from '../types/credit.types.js';

const { find, countDocuments, sort, skip, limit, lean } = vi.hoisted(() => {
  const leanFn = vi.fn();
  const sortFn = vi.fn();
  const skipFn = vi.fn();
  const limitFn = vi.fn();
  const query = { sort: sortFn, skip: skipFn, limit: limitFn, lean: leanFn };
  sortFn.mockReturnValue(query);
  skipFn.mockReturnValue(query);
  limitFn.mockReturnValue(query);
  return {
    find: vi.fn((_filter: QueryFilter<CreditLean>) => query),
    countDocuments: vi.fn(),
    sort: sortFn,
    skip: skipFn,
    limit: limitFn,
    lean: leanFn
  };
});
vi.mock('../models/Credit.js', () => ({ Credit: { find, countDocuments } }));

import { listCredits } from '../controllers/credits.controller.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parseJson } from './helpers/json.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import type { HttpQueryInput } from './helpers/httpTestServer.types.js';

let testServer: HttpTestServer;

/** Pide la lista con ese query string y devuelve el status y el cuerpo crudo. */
async function getCredits(input: HttpQueryInput): Promise<HttpText> {
  const res = await fetch(`${testServer.baseUrl}/api/credits?${input.query}`);
  return { status: res.status, text: await res.text() };
}

/** Pide la lista con esa búsqueda (`q` = `input.text`) y devuelve el filtro que llegó a `Credit.find`. */
async function filterFor(input: TextInput): Promise<QueryFilter<CreditLean>> {
  const res = await getCredits({ query: `q=${encodeURIComponent(input.text)}` });
  expect(res.status).toBe(200);
  expect(find).toHaveBeenCalledTimes(1);
  const [filter] = find.mock.calls[0];
  expect(countDocuments).toHaveBeenCalledWith(filter);
  return filter;
}

beforeAll(async () => {
  const app = express();
  // Como la ruta real (spec-41): asyncHandler y errorHandler.
  app.get('/api/credits', asyncHandler({ handler: listCredits }));
  app.use(errorHandler);
  testServer = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

beforeEach(() => {
  find.mockClear();
  sort.mockClear();
  skip.mockClear();
  limit.mockClear();
  countDocuments.mockReset();
  countDocuments.mockResolvedValue(0);
  lean.mockReset();
  lean.mockResolvedValue([]);
});

// vitest 4 (spec-39): sin restaurar, cada `vi.spyOn` del caso siguiente reusa el mismo espía y sus llamadas se
// acumulan (los logs de un caso aparecían en otro). Solo se restauran los espías; los `vi.fn` se reinician arriba.
afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/credits · búsqueda sin dígitos: literal (D2)', () => {
  it.each([
    ['a.b', 'a\\.b'],
    ['x*', 'x\\*'],
    ['(abc)+', '\\(abc\\)\\+']
  ])('%j → $regex %j (los signos se escapan)', async (search, expectedRegex) => {
    expect(await filterFor({ text: search })).toEqual({ $or: [{ numeroCredito: { $regex: expectedRegex } }, { numeroCliente: { $regex: expectedRegex } }] });
  });

  it('ese $regex coincide con "a.b" literal y NO con "axb" (lo que el comodín "." aceptaría)', async () => {
    const literalDotRegex = 'a\\.b';
    expect(await filterFor({ text: 'a.b' })).toEqual({ $or: [{ numeroCredito: { $regex: literalDotRegex } }, { numeroCliente: { $regex: literalDotRegex } }] });
    expect(new RegExp(literalDotRegex).test('a.b')).toBe(true);
    expect(new RegExp(literalDotRegex).test('axb')).toBe(false);
  });
});

describe('GET /api/credits · búsqueda con dígitos y sin búsqueda (sin cambio)', () => {
  it('con dígitos se busca solo en los dígitos: "CR-000.123" → 000123', async () => {
    expect(await filterFor({ text: 'CR-000.123' })).toEqual({ $or: [{ numeroCredito: { $regex: '000123' } }, { numeroCliente: { $regex: '000123' } }] });
  });

  it('sin búsqueda → sin filtro', async () => {
    expect(await filterFor({ text: '' })).toEqual({});
  });

  it('la búsqueda también llega por `numeroCredito=` y se recorta', async () => {
    await getCredits({ query: `numeroCredito=${encodeURIComponent('  CR-7 ')}` });
    expect(find).toHaveBeenCalledWith({ $or: [{ numeroCredito: { $regex: '7' } }, { numeroCliente: { $regex: '7' } }] });
  });
});

describe('GET /api/credits · paginación (sin cambio)', () => {
  it('más recientes primero; page=3&pageSize=10 → salta 20 y trae 10', async () => {
    const res = await getCredits({ query: 'page=3&pageSize=10' });

    expect(res.status).toBe(200);
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(skip).toHaveBeenCalledWith(20);
    expect(limit).toHaveBeenCalledWith(10);
    expect(parseJson(res.text)).toMatchObject({ page: 3, pageSize: 10 });
  });

  it('pageSize=500 → tope de 100', async () => {
    const res = await getCredits({ query: 'page=2&pageSize=500' });

    expect(skip).toHaveBeenCalledWith(100);
    expect(limit).toHaveBeenCalledWith(100);
    expect(parseJson(res.text)).toMatchObject({ page: 2, pageSize: 100 });
  });

  it('sin parámetros → página 1 de 20', async () => {
    await getCredits({ query: '' });

    expect(skip).toHaveBeenCalledWith(0);
    expect(limit).toHaveBeenCalledWith(20);
  });
});

describe('GET /api/credits · respuesta (DTO, D-a)', () => {
  it('cada crédito sale con id string y solo los 6 campos de la tabla; total del mismo filtro', async () => {
    const createdAt = new Date('2026-11-01T10:00:00.000Z');
    lean.mockResolvedValue([
      {
        _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60718'),
        numeroCredito: '000123',
        nombre: 'Ana Ruiz',
        clabe: '012180001234567890',
        referencia: 'REF-9',
        numeroCliente: '0123',
        activo: true,
        __v: 0,
        createdAt,
        updatedAt: createdAt
      }
    ]);
    countDocuments.mockResolvedValue(41);

    const res = await getCredits({ query: '' });

    expect(res.status).toBe(200);
    expect(parseJson(res.text)).toStrictEqual({
      items: [
        {
          id: '64b7f0c2a1b2c3d4e5f60718',
          numeroCredito: '000123',
          nombre: 'Ana Ruiz',
          clabe: '012180001234567890',
          referencia: 'REF-9',
          numeroCliente: '0123',
          activo: true
        }
      ],
      total: 41,
      page: 1,
      pageSize: 20
    });
  });

  it('BD falla → 500 con el mensaje seguro de siempre', async () => {
    countDocuments.mockRejectedValue(new Error('connection lost'));
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    const res = await getCredits({ query: '' });
    stderrWrite.mockRestore();

    expect(res.status).toBe(500);
    // spec-41 (cambio declarado): el 500 sale del errorHandler.
    expect(parseJson(res.text)).toStrictEqual({ message: 'Error interno del servidor' });
  });
});
