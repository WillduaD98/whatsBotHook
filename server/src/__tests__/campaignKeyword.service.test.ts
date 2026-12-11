// Tests de services/campaignKeyword.service.ts (spec-06 tarea 0b), sin BD real: se aíslan los modelos Mongoose
// (CampaignKeyword y CampaignTouch, en setup/campaignKeyword.setup.ts) y se revisa lo que el service le pide a Mongo, que es lo que garantiza la regla.
// Reglas (spec-06, aprobadas por WD 2026-12-02, y decisiones declaradas del implementador en ENTREGA E1):
// - Alta: se valida (largo, reservadas) ANTES de tocar BD; se guarda por su llave normalizada, con la frase tal como se
//   escribió (con trim, spec-13), activa y con CREATED en el historial, en UNA operación atómica que no toca una
//   palabra existente (upsert con $setOnInsert). Si ya existía otra con la misma llave → DUPLICATE (valor, no excepción).
// - Activar/desactivar: UNA operación atómica cambia `active` y agrega ACTIVATED/DEACTIVATED con fecha al historial,
//   solo si el estado cambia; pedir el estado que ya tiene no escribe nada. Id inválido o inexistente → no encontrada.
// - Listado: más recientes primero, cada palabra con los prospectos que llegaron por primera vez con ella.
// - Catálogo del bot: palabras activas, 60 s en memoria; crear o cambiar una palabra lo vence. Si la BD falla, se usa el
//   último leído; si nunca se leyó, ninguna palabra (lista vacía). Un warn sin datos personales.
// - Siembra al arrancar: SURTIR, APLICAR, ASESOR, APLICO activas si no existen; una ya existente (aunque esté
//   desactivada) no se toca. Correrla dos veces no duplica nada.
// La caché es estado del módulo: cada caso carga el service desde cero (vi.resetModules).
// Límite honesto: que Mongo respete $setOnInsert / el filtro por `active` no se prueba aquí (requiere BD de prueba).
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROMO_ID, PROMO_INACTIVE_LEAN, PROMO_LEAN, PROMO_WITH_PHRASE_LEAN, SURTIR_INACTIVE_LEAN } from './helpers/campaignKeywordFixtures.js';
import { campaignKeywordDb, resetCampaignKeywordDb } from './helpers/campaignKeywordDbMocks.js';
import { parseJson } from './helpers/json.js';

// BD aislada: setup/campaignKeyword.setup.ts (proyecto vitest "campanas"); `db` es la misma instancia de `vi.fn`.
const db = campaignKeywordDb;

const NOW = new Date('2026-12-02T18:00:00.000Z');
const PROMO_OBJECT_ID = PROMO_LEAN._id;

let stdoutLines: string[] = [];
let stderrLines: string[] = [];

/** El service recién cargado: caché vacía (nunca leída en este "proceso"). */
async function loadService(): Promise<typeof import('../services/campaignKeyword.service.js')> {
  vi.resetModules();
  return import('../services/campaignKeyword.service.js');
}

/** Las líneas `warn` que escribió el logger, ya parseadas. */
function warnLines(): ReturnType<typeof parseJson>[] {
  return stderrLines.map((line) => parseJson(line)).filter((line) => line.level === 'warn');
}

beforeEach(() => {
  resetCampaignKeywordDb();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  stdoutLines = [];
  stderrLines = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
    stdoutLines.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  });
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
    stderrLines.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('listCampaignKeywords', () => {
  it('todo el catálogo, más recientes primero, cada palabra con sus prospectos (0 si no trajo ninguno)', async () => {
    db.listLean.mockResolvedValue([PROMO_LEAN, SURTIR_INACTIVE_LEAN]);
    db.aggregate.mockResolvedValue([{ _id: 'SURTIR', prospectCount: 12 }]);
    const { listCampaignKeywords } = await loadService();

    expect(await listCampaignKeywords()).toEqual([
      { keyword: PROMO_LEAN, prospectCount: 0 },
      { keyword: SURTIR_INACTIVE_LEAN, prospectCount: 12 }
    ]);
    expect(db.find).toHaveBeenCalledWith();
    expect(db.sort).toHaveBeenCalledWith({ createdAt: -1, keyword: 1 });
    expect(db.aggregate).toHaveBeenCalledWith([
      { $match: { firstKeyword: { $in: ['PROMO', 'SURTIR'] } } },
      { $group: { _id: '$firstKeyword', prospectCount: { $sum: 1 } } }
    ]);
  });

  it('catálogo vacío → lista vacía, sin contar prospectos', async () => {
    db.listLean.mockResolvedValue([]);
    const { listCampaignKeywords } = await loadService();
    expect(await listCampaignKeywords()).toEqual([]);
    expect(db.aggregate).not.toHaveBeenCalled();
  });
});

describe('createCampaignKeyword', () => {
  it('" promo " → una sola operación: crea PROMO activa con CREATED y la fecha, sin tocar una existente', async () => {
    db.updateOne.mockResolvedValue({ upsertedId: PROMO_OBJECT_ID });
    db.byIdLean.mockResolvedValue(PROMO_WITH_PHRASE_LEAN);
    db.aggregate.mockResolvedValue([{ _id: 'PROMO', prospectCount: 3 }]);
    const { createCampaignKeyword } = await loadService();

    expect(await createCampaignKeyword({ keyword: ' promo ' })).toEqual({
      kind: 'CREATED',
      entry: { keyword: PROMO_WITH_PHRASE_LEAN, prospectCount: 3 }
    });
    expect(db.updateOne).toHaveBeenCalledTimes(1);
    expect(db.updateOne).toHaveBeenCalledWith(
      // La llave entra por el filtro: en un upsert, Mongo copia la igualdad del filtro al documento que crea. La frase
      // (spec-13) va solo en $setOnInsert: una palabra que ya existía no se toca.
      { keyword: 'PROMO' },
      { $setOnInsert: { phrase: 'promo', active: true, history: [{ action: 'CREATED', at: NOW }] } },
      { upsert: true }
    );
    expect(db.findById).toHaveBeenCalledWith(PROMO_OBJECT_ID);
  });

  it('la palabra ya existía → DUPLICATE, sin releerla', async () => {
    db.updateOne.mockResolvedValue({ upsertedId: null });
    const { createCampaignKeyword } = await loadService();
    expect(await createCampaignKeyword({ keyword: 'Surtir' })).toEqual({ kind: 'DUPLICATE' });
    expect(db.updateOne).toHaveBeenCalledWith({ keyword: 'SURTIR' }, expect.anything(), { upsert: true });
    expect(db.findById).not.toHaveBeenCalled();
  });

  // spec-13: dos frases que compactan igual son la misma; la segunda se rechaza.
  it('"¡Hola! Quiero aplicar" cuando ya existe "Hola quiero APLICAR" (misma llave) → DUPLICATE', async () => {
    db.updateOne.mockResolvedValue({ upsertedId: null });
    const { createCampaignKeyword } = await loadService();
    expect(await createCampaignKeyword({ keyword: '¡Hola! Quiero aplicar' })).toEqual({ kind: 'DUPLICATE' });
    expect(db.updateOne).toHaveBeenCalledWith({ keyword: 'HOLAQUIEROAPLICAR' }, expect.anything(), { upsert: true });
  });

  it('dos altas simultáneas de la misma palabra: la que choca con el índice único (11000) → DUPLICATE', async () => {
    db.updateOne.mockRejectedValue(Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }));
    const { createCampaignKeyword } = await loadService();
    expect(await createCampaignKeyword({ keyword: 'PROMO' })).toEqual({ kind: 'DUPLICATE' });
  });

  it('otra falla de BD al crear no se disfraza de DUPLICATE: sube tal cual (falla nuestra → 500, §9)', async () => {
    const failure = new Error('Mongo caído');
    db.updateOne.mockRejectedValue(failure);
    const { createCampaignKeyword } = await loadService();
    await expect(createCampaignKeyword({ keyword: 'PROMO' })).rejects.toBe(failure);
  });

  it.each([
    ['AB', 'TOO_SHORT'],
    ['A'.repeat(121), 'TOO_LONG'],
    ['Menú', 'RESERVED'],
    ['quiero retomar', 'RESERVED']
  ])('%j → %s sin tocar BD', async (keyword, kind) => {
    const { createCampaignKeyword } = await loadService();
    expect(await createCampaignKeyword({ keyword })).toEqual({ kind });
    expect(db.updateOne).not.toHaveBeenCalled();
  });
});

describe('setCampaignKeywordActive', () => {
  it('desactivar una activa → una operación: active false + DEACTIVATED con fecha; devuelve cómo quedó', async () => {
    db.updatedLean.mockResolvedValue(PROMO_INACTIVE_LEAN);
    const { setCampaignKeywordActive } = await loadService();

    expect(await setCampaignKeywordActive({ id: PROMO_ID, active: false })).toEqual({
      found: true,
      entry: { keyword: PROMO_INACTIVE_LEAN, prospectCount: 0 }
    });
    expect(db.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(db.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: PROMO_ID, active: true },
      { $set: { active: false }, $push: { history: { action: 'DEACTIVATED', at: NOW } } },
      { returnDocument: 'after' }
    );
    expect(db.findById).not.toHaveBeenCalled();
  });

  it('activar una desactivada → active true + ACTIVATED con fecha', async () => {
    db.updatedLean.mockResolvedValue(PROMO_LEAN);
    const { setCampaignKeywordActive } = await loadService();
    expect(await setCampaignKeywordActive({ id: PROMO_ID, active: true })).toEqual({ found: true, entry: { keyword: PROMO_LEAN, prospectCount: 0 } });
    expect(db.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: PROMO_ID, active: false },
      { $set: { active: true }, $push: { history: { action: 'ACTIVATED', at: NOW } } },
      { returnDocument: 'after' }
    );
  });

  it('pedir el estado que ya tiene → no cambia nada (el filtro no coincide) y devuelve la palabra como está', async () => {
    db.updatedLean.mockResolvedValue(null);
    db.byIdLean.mockResolvedValue(PROMO_LEAN);
    const { setCampaignKeywordActive } = await loadService();
    expect(await setCampaignKeywordActive({ id: PROMO_ID, active: true })).toEqual({ found: true, entry: { keyword: PROMO_LEAN, prospectCount: 0 } });
    expect(db.findById).toHaveBeenCalledWith(PROMO_ID);
  });

  it('id de una palabra que no existe → no encontrada', async () => {
    db.updatedLean.mockResolvedValue(null);
    db.byIdLean.mockResolvedValue(null);
    const { setCampaignKeywordActive } = await loadService();
    expect(await setCampaignKeywordActive({ id: PROMO_ID, active: false })).toEqual({ found: false });
  });

  it.each(['abc', '', '123'])('id %j que no es ObjectId → no encontrada, sin tocar BD', async (id) => {
    const { setCampaignKeywordActive } = await loadService();
    expect(await setCampaignKeywordActive({ id, active: false })).toEqual({ found: false });
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
    expect(db.findById).not.toHaveBeenCalled();
  });
});

describe('getActiveCampaignKeywords · catálogo del bot en memoria 60 s', () => {
  it('lee de BD solo las activas y solo la palabra', async () => {
    db.activeLean.mockResolvedValue([{ keyword: 'SURTIR' }, { keyword: 'PROMO' }]);
    const { getActiveCampaignKeywords } = await loadService();
    expect(await getActiveCampaignKeywords()).toEqual(['SURTIR', 'PROMO']);
    expect(db.find).toHaveBeenCalledWith({ active: true }, { keyword: 1, _id: 0 });
  });

  it('dentro de los 60 s no vuelve a BD; al cumplirse los 60 s, sí', async () => {
    db.activeLean.mockResolvedValueOnce([{ keyword: 'SURTIR' }]).mockResolvedValueOnce([{ keyword: 'PROMO' }]);
    const { getActiveCampaignKeywords } = await loadService();
    await getActiveCampaignKeywords();

    vi.setSystemTime(NOW.getTime() + 59_999);
    expect(await getActiveCampaignKeywords()).toEqual(['SURTIR']);
    expect(db.activeLean).toHaveBeenCalledTimes(1);

    vi.setSystemTime(NOW.getTime() + 60_000);
    expect(await getActiveCampaignKeywords()).toEqual(['PROMO']);
    expect(db.activeLean).toHaveBeenCalledTimes(2);
  });

  it('crear una palabra vence la caché: el siguiente mensaje ya la ve', async () => {
    db.activeLean.mockResolvedValueOnce([{ keyword: 'SURTIR' }]).mockResolvedValueOnce([{ keyword: 'SURTIR' }, { keyword: 'PROMO' }]);
    db.updateOne.mockResolvedValue({ upsertedId: PROMO_OBJECT_ID });
    db.byIdLean.mockResolvedValue(PROMO_LEAN);
    const service = await loadService();
    await service.getActiveCampaignKeywords();
    await service.createCampaignKeyword({ keyword: 'PROMO' });
    expect(await service.getActiveCampaignKeywords()).toEqual(['SURTIR', 'PROMO']);
    expect(db.activeLean).toHaveBeenCalledTimes(2);
  });

  it('un alta rechazada (duplicada) no vence la caché', async () => {
    db.activeLean.mockResolvedValue([{ keyword: 'SURTIR' }]);
    db.updateOne.mockResolvedValue({ upsertedId: null });
    const service = await loadService();
    await service.getActiveCampaignKeywords();
    await service.createCampaignKeyword({ keyword: 'SURTIR' });
    await service.getActiveCampaignKeywords();
    expect(db.activeLean).toHaveBeenCalledTimes(1);
  });

  it('desactivar vence la caché: el siguiente mensaje ya no la ve', async () => {
    db.activeLean.mockResolvedValueOnce([{ keyword: 'SURTIR' }, { keyword: 'PROMO' }]).mockResolvedValueOnce([{ keyword: 'SURTIR' }]);
    db.updatedLean.mockResolvedValue(PROMO_INACTIVE_LEAN);
    const service = await loadService();
    await service.getActiveCampaignKeywords();
    await service.setCampaignKeywordActive({ id: PROMO_ID, active: false });
    expect(await service.getActiveCampaignKeywords()).toEqual(['SURTIR']);
    expect(db.activeLean).toHaveBeenCalledTimes(2);
  });

  it('pedir el estado que ya tiene no vence la caché', async () => {
    db.activeLean.mockResolvedValue([{ keyword: 'PROMO' }]);
    db.updatedLean.mockResolvedValue(null);
    db.byIdLean.mockResolvedValue(PROMO_LEAN);
    const service = await loadService();
    await service.getActiveCampaignKeywords();
    await service.setCampaignKeywordActive({ id: PROMO_ID, active: true });
    await service.getActiveCampaignKeywords();
    expect(db.activeLean).toHaveBeenCalledTimes(1);
  });

  it('BD caída con catálogo ya leído (vencido) → usa el último catálogo; warn sin datos personales', async () => {
    db.activeLean.mockResolvedValueOnce([{ keyword: 'SURTIR' }]).mockRejectedValueOnce(new Error('Mongo caído'));
    const { getActiveCampaignKeywords } = await loadService();
    await getActiveCampaignKeywords();
    vi.setSystemTime(NOW.getTime() + 60_000);

    expect(await getActiveCampaignKeywords()).toEqual(['SURTIR']);
    expect(warnLines()).toEqual([
      expect.objectContaining({
        module: 'campaign-keyword',
        message: 'No se pudo leer el catálogo de palabras de campaña; se usa el último en memoria',
        hasFallback: true,
        error: { name: 'Error', message: 'Mongo caído' }
      })
    ]);
  });

  it('BD caída sin catálogo leído nunca → ninguna palabra (lista vacía) y warn con hasFallback false', async () => {
    db.activeLean.mockRejectedValue(new Error('Mongo caído'));
    const { getActiveCampaignKeywords } = await loadService();
    expect(await getActiveCampaignKeywords()).toEqual([]);
    expect(warnLines()).toEqual([expect.objectContaining({ hasFallback: false })]);
  });

  it('tras una falla, el siguiente mensaje vuelve a intentar la BD (el respaldo no se toma como fresco)', async () => {
    db.activeLean.mockRejectedValueOnce(new Error('Mongo caído')).mockResolvedValueOnce([{ keyword: 'PROMO' }]);
    const { getActiveCampaignKeywords } = await loadService();
    expect(await getActiveCampaignKeywords()).toEqual([]);
    expect(await getActiveCampaignKeywords()).toEqual(['PROMO']);
  });
});

describe('getCampaignKeywordDisplayTexts · lo que la ficha de prospectos muestra por llave (spec-13 P5)', () => {
  it('pide a BD solo esas llaves (llave y frase); con frase → la frase, sin frase → la llave', async () => {
    db.activeLean.mockResolvedValue([{ keyword: 'HOLAQUIEROAPLICAR', phrase: '¡Hola! Quiero APLICAR' }, { keyword: 'SURTIR' }]);
    const { getCampaignKeywordDisplayTexts } = await loadService();
    const texts = await getCampaignKeywordDisplayTexts({ keywords: ['HOLAQUIEROAPLICAR', 'SURTIR'] });
    expect(db.find).toHaveBeenCalledWith({ keyword: { $in: ['HOLAQUIEROAPLICAR', 'SURTIR'] } }, { keyword: 1, phrase: 1, _id: 0 });
    expect([...texts]).toStrictEqual([
      ['HOLAQUIEROAPLICAR', '¡Hola! Quiero APLICAR'],
      ['SURTIR', 'SURTIR']
    ]);
  });

  it('sin llaves → nada, sin tocar BD', async () => {
    const { getCampaignKeywordDisplayTexts } = await loadService();
    expect([...(await getCampaignKeywordDisplayTexts({ keywords: [] }))]).toStrictEqual([]);
    expect(db.find).not.toHaveBeenCalled();
  });
});

describe('seedCampaignKeywords · siembra al arrancar', () => {
  const SEED = ['SURTIR', 'APLICAR', 'ASESOR', 'APLICO'];

  it('colección vacía → crea las 4 activas con CREATED, cada una solo si falta; log info con cuántas', async () => {
    db.updateOne.mockResolvedValue({ upsertedId: new Types.ObjectId() });
    const { seedCampaignKeywords } = await loadService();
    await seedCampaignKeywords();

    expect(db.updateOne).toHaveBeenCalledTimes(4);
    for (const keyword of SEED) {
      // spec-13: en la semilla, la frase es la misma palabra.
      expect(db.updateOne).toHaveBeenCalledWith(
        { keyword },
        { $setOnInsert: { phrase: keyword, active: true, history: [{ action: 'CREATED', at: NOW }] } },
        { upsert: true }
      );
    }
    const infoLines = stdoutLines.map((line) => parseJson(line)).filter((line) => line.level === 'info');
    expect(infoLines).toEqual([expect.objectContaining({ module: 'campaign-keyword', message: 'Palabras de campaña sembradas', inserted: 4 })]);
  });

  it('ya sembradas (incluso desactivadas) → no crea ni cambia nada y no loguea', async () => {
    db.updateOne.mockResolvedValue({ upsertedId: null });
    const { seedCampaignKeywords } = await loadService();
    await seedCampaignKeywords();
    await seedCampaignKeywords();
    // Solo $setOnInsert: nunca un $set de `active` que reactivaría una palabra que WD desactivó.
    for (const [, update] of db.updateOne.mock.calls) expect(Object.keys(update)).toEqual(['$setOnInsert']);
    expect(stdoutLines).toEqual([]);
  });

  it('solo faltaba una → inserted 1', async () => {
    // Una respuesta por palabra, en el orden de la semilla: SURTIR, APLICAR, ASESOR ya estaban; APLICO faltaba.
    db.updateOne
      .mockResolvedValueOnce({ upsertedId: null })
      .mockResolvedValueOnce({ upsertedId: null })
      .mockResolvedValueOnce({ upsertedId: null })
      .mockResolvedValueOnce({ upsertedId: new Types.ObjectId() });
    const { seedCampaignKeywords } = await loadService();
    await seedCampaignKeywords();
    expect(stdoutLines.map((line) => parseJson(line))).toEqual([expect.objectContaining({ inserted: 1 })]);
  });
});
