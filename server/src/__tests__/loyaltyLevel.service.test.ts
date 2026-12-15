// loyaltyLevel.service (spec-55 E1): el catálogo de niveles sobre la BD falsa de helpers/loyaltyLevelStore.ts (índice
// único de `number`) y el disco real en el tmp dir de uploads del proyecto "clientes" (setup/clientes.setup.ts). Los
// perfiles que tienen un nivel salen de `ClienteCredito.exists` (frontera falsa). Esperados literales del spec:
// - Siembra (WD; "Bordes del tope y la siembra"): con el catálogo vacío inserta 1 Arranque, 2 Constante ("desbloquea
//   plazos"), 3 Confianza ("aumento pequeño de monto") y 4 Socio, sin imagen y con recompensa "" en el 1 y el 4; con
//   alguno presente no inserta nada; si otro arranque ya sembró (11000) no truena ni duplica; otra falla sube.
// - Alta: un número repetido → 409 "Ya existe el nivel N.". Editar: solo nombre y recompensa; si no existe → 404.
// - Imagen: en uploads/piloto/niveles/nivel-<n>, una vigente (JPG o PNG); si el nivel no existe → 404 sin tocar el disco.
// - Borrar: si algún perfil lo tiene → 409 (solo se edita); si no existe → 404; al borrar se va su imagen.
// Textos de error: "Textos de E1 aprobados por WD".
import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import { clienteMocks as m, tmpUploads } from './helpers/clienteModuleMocks.js';
import { givenLoyaltyLevel, loyaltyLevelDb, loyaltyLevelRows } from './helpers/loyaltyLevelStore.js';
import {
  createLoyaltyLevel,
  deleteLoyaltyLevel,
  findLevelImage,
  listLoyaltyLevels,
  saveLoyaltyLevelImage,
  seedLoyaltyLevels,
  updateLoyaltyLevel
} from '../services/loyaltyLevel.service.js';

const LEVELS_DIR = path.join(tmpUploads.uploadsPath, 'piloto', 'niveles');
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const SEEDED_LEVELS = [
  { number: 1, name: 'Arranque', reward: '' },
  { number: 2, name: 'Constante', reward: 'desbloquea plazos' },
  { number: 3, name: 'Confianza', reward: 'aumento pequeño de monto' },
  { number: 4, name: 'Socio', reward: '' }
];
const SEEDED = SEEDED_LEVELS.map((level) => [level.number, level.name, level.reward]);
const NOT_FOUND = { status: 404, code: 'NIVEL_NO_ENCONTRADO', message: 'Ese nivel ya no existe.' };

/** Los niveles guardados como [número, nombre, recompensa]. */
function levels() {
  return loyaltyLevelRows.map((row) => [row.number, row.name, row.reward]);
}

beforeEach(() => {
  fs.rmSync(LEVELS_DIR, { recursive: true, force: true });
});

describe('seedLoyaltyLevels · los niveles iniciales', () => {
  it('catálogo vacío → los 4 de WD, sin imagen', async () => {
    await seedLoyaltyLevels();
    expect(levels()).toStrictEqual(SEEDED);
    expect(fs.existsSync(LEVELS_DIR)).toBe(false);
    // "Bordes del tope y la siembra": insertMany con `ordered: false` (la BD falsa no distingue la opción; se fija aquí).
    expect(loyaltyLevelDb.insertMany).toHaveBeenCalledWith(expect.any(Array), { ordered: false });
  });

  it('con algún nivel ya guardado → no inserta nada', async () => {
    givenLoyaltyLevel({ level: { number: 7, name: 'Leyenda' } });
    await seedLoyaltyLevels();
    expect([levels(), loyaltyLevelDb.insertMany.mock.calls.length]).toStrictEqual([[[7, 'Leyenda', '']], 0]);
  });

  it('otro arranque sembró entre el conteo y la inserción (11000) → no truena ni duplica', async () => {
    for (const level of SEEDED_LEVELS) givenLoyaltyLevel({ level });
    loyaltyLevelDb.countDocuments.mockResolvedValueOnce(0);
    await expect(seedLoyaltyLevels()).resolves.toBeUndefined();
    expect(levels()).toStrictEqual(SEEDED);
  });

  it('otra falla de la BD → sube', async () => {
    loyaltyLevelDb.insertMany.mockRejectedValueOnce(new Error('Mongo caído'));
    await expect(seedLoyaltyLevels()).rejects.toThrow('Mongo caído');
  });
});

describe('alta, edición y lista', () => {
  it('alta → el nivel sin imagen', async () => {
    expect(await createLoyaltyLevel({ number: 5, name: 'Leyenda', reward: '' })).toStrictEqual({ number: 5, name: 'Leyenda', reward: '', imageUrl: null });
    expect(levels()).toStrictEqual([[5, 'Leyenda', '']]);
  });

  it('alta de un número que ya existe → 409 "Ya existe el nivel 3." y no cambia nada', async () => {
    givenLoyaltyLevel({ level: { number: 3, name: 'Confianza', reward: 'aumento pequeño de monto' } });
    await expect(createLoyaltyLevel({ number: 3, name: 'Otro', reward: '' })).rejects.toMatchObject({ status: 409, code: 'NIVEL_DUPLICADO', message: 'Ya existe el nivel 3.' });
    expect(levels()).toStrictEqual([[3, 'Confianza', 'aumento pequeño de monto']]);
  });

  it('editar → cambia nombre y recompensa, el número no', async () => {
    givenLoyaltyLevel({ level: { number: 2, name: 'Constante', reward: 'desbloquea plazos' } });
    expect(await updateLoyaltyLevel({ number: 2, name: 'Constante+', reward: '' })).toStrictEqual({ number: 2, name: 'Constante+', reward: '', imageUrl: null });
    expect(levels()).toStrictEqual([[2, 'Constante+', '']]);
  });

  it('editar un nivel que no existe → 404', async () => {
    await expect(updateLoyaltyLevel({ number: 9, name: 'X', reward: '' })).rejects.toMatchObject(NOT_FOUND);
  });

  it('la lista: del más bajo al más alto, cada uno con su imagen o null', async () => {
    givenLoyaltyLevel({ level: { number: 3, name: 'Confianza' } });
    givenLoyaltyLevel({ level: { number: 1, name: 'Arranque' } });
    await saveLoyaltyLevelImage({ number: 3, buffer: PNG_BYTES, mimeType: 'image/png' });
    const items = await listLoyaltyLevels();
    expect(items.map((item) => [item.number, item.imageUrl?.split('?')[0] ?? null])).toStrictEqual([[1, null], [3, '/uploads/piloto/niveles/nivel-3.png']]);
  });
});

// spec-55 E2 (WD: "No le llega, que avise que falta la imagen del nivel 3"): sin respaldo al nivel anterior.
describe('findLevelImage · solo la imagen propia del nivel', () => {
  it('el 2 con imagen → la suya; el 3 sin imagen → null aunque el 2 tenga', async () => {
    givenLoyaltyLevel({ level: { number: 2, name: 'Constante' } });
    givenLoyaltyLevel({ level: { number: 3, name: 'Confianza' } });
    await saveLoyaltyLevelImage({ number: 2, buffer: PNG_BYTES, mimeType: 'image/png' });
    expect((await findLevelImage({ number: 2 }))?.filename).toBe('nivel-2.png');
    expect(await findLevelImage({ number: 3 })).toBeNull();
  });
});

describe('saveLoyaltyLevelImage · la imagen del nivel', () => {
  it('guarda nivel-<n> y el nivel la muestra; cambiar de PNG a JPG deja solo la JPG', async () => {
    givenLoyaltyLevel({ level: { number: 3, name: 'Confianza' } });
    const png = await saveLoyaltyLevelImage({ number: 3, buffer: PNG_BYTES, mimeType: 'image/png' });
    expect(png.imageUrl?.startsWith('/uploads/piloto/niveles/nivel-3.png?v=')).toBe(true);
    await saveLoyaltyLevelImage({ number: 3, buffer: JPG_BYTES, mimeType: 'image/jpeg' });
    expect(fs.readdirSync(LEVELS_DIR)).toStrictEqual(['nivel-3.jpg']);
  });

  it('el nivel no existe → 404 sin tocar el disco', async () => {
    await expect(saveLoyaltyLevelImage({ number: 3, buffer: PNG_BYTES, mimeType: 'image/png' })).rejects.toMatchObject(NOT_FOUND);
    expect(fs.existsSync(LEVELS_DIR)).toBe(false);
  });
});

describe('deleteLoyaltyLevel · borrar', () => {
  it('algún perfil tiene ese nivel → 409 y el nivel y su imagen se quedan', async () => {
    givenLoyaltyLevel({ level: { number: 2, name: 'Constante' } });
    await saveLoyaltyLevelImage({ number: 2, buffer: PNG_BYTES, mimeType: 'image/png' });
    m.clienteCreditoExists.mockResolvedValueOnce({ _id: 'perfil-1' });
    await expect(deleteLoyaltyLevel({ number: 2 })).rejects.toMatchObject({
      status: 409, code: 'NIVEL_EN_USO', message: 'Ese nivel lo tienen clientes: no se puede borrar, solo editar.'
    });
    expect([m.clienteCreditoExists.mock.calls, levels(), fs.readdirSync(LEVELS_DIR)]).toStrictEqual([[[{ nivel: 2 }]], [[2, 'Constante', '']], ['nivel-2.png']]);
  });

  it('nadie lo tiene → se borra con su imagen', async () => {
    givenLoyaltyLevel({ level: { number: 2, name: 'Constante' } });
    await saveLoyaltyLevelImage({ number: 2, buffer: PNG_BYTES, mimeType: 'image/png' });
    await deleteLoyaltyLevel({ number: 2 });
    expect([levels(), fs.readdirSync(LEVELS_DIR)]).toStrictEqual([[], []]);
  });

  it('no existe → 404', async () => {
    await expect(deleteLoyaltyLevel({ number: 9 })).rejects.toMatchObject(NOT_FOUND);
  });
});
