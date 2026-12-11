// Tests de GET/POST /api/campaign-keywords y PATCH /api/campaign-keywords/:id (spec-06 E1) de punta a punta por HTTP:
// router real con requireAuth real → controller → mapper → service, sobre express() en puerto efímero. Solo se aísla
// la BD (setup/campaignKeyword.setup.ts, proyecto vitest "campanas"); el entorno viene de setup/app.setup.ts.
// Reglas (spec-06 y CLAUDE.md §23, decisiones declaradas en ENTREGA E1):
// - Las 3 rutas son privadas: sin token válido → 401 y no se toca la BD.
// - POST: solo `keyword` (texto) del body. Palabra o frase no válida, reservada o duplicada → 400 con mensaje claro
//   (textos de WD, spec-13); alta → 201 con el DTO (id, la frase tal como se escribió, active, createdAt ISO,
//   prospectCount; sin historial ni __v). spec-13 (WD 2026-12-07): se aceptan frases de hasta 120 caracteres.
// - PATCH: solo `active` (booleano) del body → 400 si no lo es (antes de buscar la palabra); id que no es de una
//   palabra → 404; si no, 200 con el DTO.
// - GET: el catálogo como lista de DTOs.
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config/env.js';
import { campaignKeywordsRouter } from '../routes/api/campaignKeywords.routes.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import { campaignKeywordDb as db, resetCampaignKeywordDb } from './helpers/campaignKeywordDbMocks.js';
import { PROMO_ID, PROMO_INACTIVE_LEAN, PROMO_LEAN, PROMO_WITH_PHRASE_LEAN, SURTIR_INACTIVE_LEAN } from './helpers/campaignKeywordFixtures.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpPatchInput, HttpTestServer } from './helpers/httpTestServer.types.js';
import type { CampaignRouteRequestInput, CampaignRoutePostInput } from './helpers/campaignKeywordTest.types.js';

/** PROMO como la ve el panel. */
const PROMO_DTO = { id: PROMO_ID, keyword: 'PROMO', active: true, createdAt: '2026-12-01T10:00:00.000Z', prospectCount: 3 };

const NOT_FOUND = { message: 'Palabra de campaña no encontrada' };

let testServer: HttpTestServer;
/** Token como lo emite el login del panel (`{ sub: username }`), firmado con el JWT_SECRET de prueba. */
const panelToken = jwt.sign({ sub: 'panel-tester' }, env.JWT_SECRET, { expiresIn: '5m' });

/** Petición a la ruta con el token del panel (o el header que pida el caso). */
async function request(input: CampaignRouteRequestInput): Promise<HttpText> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const authorization = input.authorization === undefined ? `Bearer ${panelToken}` : input.authorization;
  if (authorization !== null) headers.Authorization = authorization;
  const init: RequestInit = { method: input.method, headers };
  if (input.body !== undefined) init.body = JSON.stringify(input.body);
  const res = await fetch(`${testServer.baseUrl}/api/campaign-keywords${input.path ?? ''}`, init);
  return { status: res.status, text: await res.text() };
}

/** POST del alta con ese body. */
function postKeyword(input: CampaignRoutePostInput): Promise<HttpText> {
  return request({ method: 'POST', body: input.body });
}

/** PATCH de activar/desactivar. */
function patchKeyword(input: HttpPatchInput): Promise<HttpText> {
  return request({ method: 'PATCH', path: `/${input.id}`, body: input.body });
}

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', campaignKeywordsRouter);
  testServer = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

beforeEach(() => {
  resetCampaignKeywordDb();
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

// vitest 4 (spec-39): sin restaurar, cada `vi.spyOn` del caso siguiente reusa el mismo espía y sus llamadas se
// acumulan (los logs de un caso aparecían en otro). Solo se restauran los espías; los `vi.fn` se reinician arriba.
afterEach(() => {
  vi.restoreAllMocks();
});

describe('las 3 rutas son privadas (requireAuth, §23)', () => {
  it.each([
    ['GET', undefined, undefined],
    ['POST', undefined, { keyword: 'PROMO' }],
    ['PATCH', `/${PROMO_ID}`, { active: false }]
  ] as const)('%s sin token → 401 y no toca la BD', async (method, path, body) => {
    const result = await request({ method, path, body, authorization: null });
    expect(result.status).toBe(401);
    expect(db.find).not.toHaveBeenCalled();
    expect(db.updateOne).not.toHaveBeenCalled();
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ['token firmado con otro secreto', `Bearer ${jwt.sign({ sub: 'intruso' }, 'otro-secreto')}`],
    ['token vencido', `Bearer ${jwt.sign({ sub: 'panel-tester', exp: Math.floor(Date.now() / 1000) - 60 }, env.JWT_SECRET)}`],
    ['esquema distinto de Bearer', `Basic ${panelToken}`]
  ])('POST con %s → 401', async (_label, authorization) => {
    const result = await request({ method: 'POST', body: { keyword: 'PROMO' }, authorization });
    expect(result.status).toBe(401);
    expect(db.updateOne).not.toHaveBeenCalled();
  });
});

describe('GET /api/campaign-keywords', () => {
  it('200 con el catálogo como DTOs (sin historial, _id ni __v)', async () => {
    db.listLean.mockResolvedValue([PROMO_LEAN, SURTIR_INACTIVE_LEAN]);
    db.aggregate.mockResolvedValue([{ _id: 'PROMO', prospectCount: 3 }]);
    const result = await request({ method: 'GET' });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual([
      PROMO_DTO,
      { id: '64b7f0c2a1b2c3d4e5f60902', keyword: 'SURTIR', active: false, createdAt: '2026-11-20T09:00:00.000Z', prospectCount: 0 }
    ]);
  });
});

describe('POST /api/campaign-keywords', () => {
  it('" promo " → 201 con PROMO creada (se muestra "promo", como se escribió); los campos extra del body se ignoran', async () => {
    db.updateOne.mockResolvedValue({ upsertedId: PROMO_LEAN._id });
    db.byIdLean.mockResolvedValue(PROMO_WITH_PHRASE_LEAN);
    db.aggregate.mockResolvedValue([{ _id: 'PROMO', prospectCount: 3 }]);
    const result = await postKeyword({ body: { keyword: ' promo ', active: false, history: [], _id: 'x', prospectCount: 99 } });

    expect(result.status).toBe(201);
    expect(JSON.parse(result.text)).toStrictEqual({ ...PROMO_DTO, keyword: 'promo' });
    expect(db.updateOne).toHaveBeenCalledWith(
      { keyword: 'PROMO' },
      { $setOnInsert: { phrase: 'promo', active: true, history: [{ action: 'CREATED', at: expect.any(Date) }] } },
      { upsert: true }
    );
  });

  it.each([
    ['AB', 'La palabra o frase debe tener al menos 3 letras o números'],
    ['!!!', 'La palabra o frase debe tener al menos 3 letras o números'],
    ['A'.repeat(121), 'La palabra o frase debe tener como máximo 120 caracteres'],
    ['Menú', 'Esa palabra o frase ya la usa el bot para otra cosa; elige otra'],
    ['Quiero ser cliente', 'Esa palabra o frase ya la usa el bot para otra cosa; elige otra']
  ])('%j → 400 con mensaje claro y sin tocar BD', async (keyword, message) => {
    const result = await postKeyword({ body: { keyword } });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual({ message });
    expect(db.updateOne).not.toHaveBeenCalled();
  });

  it('palabra que ya existe → 400 "Esa palabra o frase ya existe en el catálogo"', async () => {
    db.updateOne.mockResolvedValue({ upsertedId: null });
    const result = await postKeyword({ body: { keyword: 'surtir' } });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual({ message: 'Esa palabra o frase ya existe en el catálogo' });
  });

  it.each([[{}], [{ keyword: 123 }], [{ keyword: null }]])('body %j → 400 "keyword es obligatorio y debe ser texto"', async (body) => {
    const result = await postKeyword({ body });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual({ message: 'keyword es obligatorio y debe ser texto' });
  });

  it('falla de BD → 500 con mensaje genérico (sin detalle interno)', async () => {
    db.updateOne.mockRejectedValue(new Error('Mongo caído en 10.0.0.5'));
    const result = await postKeyword({ body: { keyword: 'PROMO' } });
    expect(result.status).toBe(500);
    expect(JSON.parse(result.text)).toEqual({ message: 'Error creating campaign keyword' });
  });
});

describe('PATCH /api/campaign-keywords/:id', () => {
  it('{ active: false } → 200 con la palabra desactivada; los campos extra del body se ignoran', async () => {
    db.updatedLean.mockResolvedValue(PROMO_INACTIVE_LEAN);
    const result = await patchKeyword({ id: PROMO_ID, body: { active: false, keyword: 'OTRA', history: [] } });

    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toStrictEqual({ ...PROMO_DTO, active: false, prospectCount: 0 });
    expect(db.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: PROMO_ID, active: true },
      { $set: { active: false }, $push: { history: { action: 'DEACTIVATED', at: expect.any(Date) } } },
      { returnDocument: 'after' }
    );
  });

  it.each(['no-es-un-id', '123'])('id %j que no es ObjectId → 404', async (id) => {
    const result = await patchKeyword({ id, body: { active: true } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(NOT_FOUND);
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('id con forma válida pero de ninguna palabra → 404', async () => {
    db.updatedLean.mockResolvedValue(null);
    db.byIdLean.mockResolvedValue(null);
    const result = await patchKeyword({ id: '64b7f0c2a1b2c3d4e5f609ff', body: { active: true } });
    expect(result.status).toBe(404);
    expect(JSON.parse(result.text)).toEqual(NOT_FOUND);
  });

  it.each([[{}], [{ active: 'true' }], [{ active: 1 }]])('body %j → 400 antes de buscar la palabra (aunque el id no exista)', async (body) => {
    const result = await patchKeyword({ id: 'no-es-un-id', body });
    expect(result.status).toBe(400);
    expect(JSON.parse(result.text)).toEqual({ message: 'active es obligatorio y debe ser true o false' });
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
