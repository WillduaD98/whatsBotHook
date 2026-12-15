// Rutas del catálogo de niveles del panel 🔥 Piloto (spec-55 E1) por HTTP, con el router, requireAuth, Zod, controller,
// service, mapper y errorHandler reales. Frontera falsa: setup/clientes.setup.ts (BD falsa de niveles,
// ClienteCredito.exists y uploads en un tmp dir). Esperados literales del spec:
// - Todas privadas: sin token → 401 sin tocar el catálogo (§23).
// - Lo que escribe una persona (WD): número de 1 a 24 (el 24 entra, el 25 → 400), nombre no vacío, recompensa que
//   puede ir vacía; Zod estricto (un campo de más → 400). El PATCH no cambia el número: si lo trae → 400 (Arquitecto).
// - 409 "Ya existe el nivel N." / "Ese nivel lo tienen clientes: no se puede borrar, solo editar."; 404 "Ese nivel ya no
//   existe." ("Textos de E1 aprobados por WD").
import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import { clienteMocks as m, tmpUploads } from './helpers/clienteModuleMocks.js';
import { givenLoyaltyLevel, loyaltyLevelRows } from './helpers/loyaltyLevelStore.js';
import { parseJson } from './helpers/json.js';
import { panelRequest } from './helpers/panelRoutesHarness.js';

const BASE = '/piloto/niveles';
const INVALID = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const NOT_FOUND = { message: 'Ese nivel ya no existe.', code: 'NIVEL_NO_ENCONTRADO' };
/** PNG real de 1×1 (pasa la revisión de contenido del upload). */
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** Los niveles guardados como [número, nombre, recompensa]. */
function levels() {
  return loyaltyLevelRows.map((row) => [row.number, row.name, row.reward]);
}

/** El formulario de "Subir imagen" como lo manda el panel (campo `imagen`). */
function imageForm(): FormData {
  const form = new FormData();
  form.append('imagen', new Blob([PNG_1X1], { type: 'image/png' }), 'cofre.png');
  return form;
}

beforeEach(() => {
  // Cada caso arranca sin imágenes de niveles en el disco (el tmp de uploads es del proyecto, no del caso).
  fs.rmSync(path.join(tmpUploads.uploadsPath, 'piloto', 'niveles'), { recursive: true, force: true });
  givenLoyaltyLevel({ level: { number: 1, name: 'Arranque', reward: '' } });
  givenLoyaltyLevel({ level: { number: 2, name: 'Constante', reward: 'desbloquea plazos' } });
});

describe('las rutas de niveles son privadas (requireAuth, §23)', () => {
  it.each([
    ['GET', BASE],
    ['POST', BASE],
    ['PATCH', `${BASE}/2`],
    ['POST', `${BASE}/2/imagen`],
    ['DELETE', `${BASE}/2`]
  ] as const)('%s %s sin token → 401 sin tocar el catálogo', async (method, path) => {
    const json = method === 'GET' || method === 'DELETE' ? undefined : { name: 'X', reward: '' };
    expect((await panelRequest({ method, path, json, authorization: null })).status).toBe(401);
    expect(levels()).toStrictEqual([[1, 'Arranque', ''], [2, 'Constante', 'desbloquea plazos']]);
  });
});

describe('GET y POST /api/piloto/niveles', () => {
  it('GET → { items } del más bajo al más alto, sin imagen', async () => {
    const result = await panelRequest({ method: 'GET', path: BASE });
    expect([result.status, parseJson(result.text)]).toStrictEqual([200, {
      items: [
        { number: 1, name: 'Arranque', reward: '', imageUrl: null },
        { number: 2, name: 'Constante', reward: 'desbloquea plazos', imageUrl: null }
      ]
    }]);
  });

  // spec-55 E2 (WD, cambio declarado): sin respaldo al nivel anterior; cada nivel muestra solo su imagen propia.
  it('GET con imagen solo en el 2 → el 1 y el 3 sin imagen, el 2 la suya', async () => {
    givenLoyaltyLevel({ level: { number: 3, name: 'Confianza', reward: '' } });
    await panelRequest({ method: 'POST', path: `${BASE}/2/imagen`, form: imageForm() });
    expect(parseJson((await panelRequest({ method: 'GET', path: BASE })).text)).toStrictEqual({
      items: [
        { number: 1, name: 'Arranque', reward: '', imageUrl: null },
        { number: 2, name: 'Constante', reward: 'desbloquea plazos', imageUrl: expect.any(String) },
        { number: 3, name: 'Confianza', reward: '', imageUrl: null }
      ]
    });
  });

  it('POST el nivel 24 → 201 con el nivel', async () => {
    const result = await panelRequest({ method: 'POST', path: BASE, json: { number: 24, name: 'Dos años', reward: '' } });
    expect([result.status, parseJson(result.text)]).toStrictEqual([201, { number: 24, name: 'Dos años', reward: '', imageUrl: null }]);
  });

  it.each([
    ['el nivel 25', { number: 25, name: 'X', reward: '' }],
    ['nombre vacío', { number: 5, name: '', reward: '' }],
    ['un campo de más', { number: 5, name: 'X', reward: '', imageUrl: '/x.png' }]
  ])('POST con %s → 400 sin guardar', async (_label, json) => {
    const result = await panelRequest({ method: 'POST', path: BASE, json });
    expect([result.status, parseJson(result.text), levels().length]).toStrictEqual([400, INVALID, 2]);
  });

  it('POST un número que ya existe → 409 "Ya existe el nivel 2."', async () => {
    const result = await panelRequest({ method: 'POST', path: BASE, json: { number: 2, name: 'Otro', reward: '' } });
    expect([result.status, parseJson(result.text)]).toStrictEqual([409, { message: 'Ya existe el nivel 2.', code: 'NIVEL_DUPLICADO' }]);
  });
});

describe('PATCH /api/piloto/niveles/:number', () => {
  it('nombre y recompensa → 200 con el nivel editado', async () => {
    const result = await panelRequest({ method: 'PATCH', path: `${BASE}/2`, json: { name: 'Constante', reward: '' } });
    expect([result.status, parseJson(result.text)]).toStrictEqual([200, { number: 2, name: 'Constante', reward: '', imageUrl: null }]);
  });

  it('trae el número en el body → 400 y el nivel no cambia', async () => {
    const result = await panelRequest({ method: 'PATCH', path: `${BASE}/2`, json: { number: 3, name: 'Constante', reward: '' } });
    expect([result.status, parseJson(result.text), levels()[1]]).toStrictEqual([400, INVALID, [2, 'Constante', 'desbloquea plazos']]);
  });

  it.each([['25'], ['0'], ['abc']])('número "%s" en la ruta → 400', async (number) => {
    const result = await panelRequest({ method: 'PATCH', path: `${BASE}/${number}`, json: { name: 'X', reward: '' } });
    expect([result.status, parseJson(result.text)]).toStrictEqual([400, INVALID]);
  });

  it('un nivel que no existe → 404', async () => {
    const result = await panelRequest({ method: 'PATCH', path: `${BASE}/9`, json: { name: 'X', reward: '' } });
    expect([result.status, parseJson(result.text)]).toStrictEqual([404, NOT_FOUND]);
  });
});

describe('POST /api/piloto/niveles/:number/imagen', () => {
  it('PNG → 200 con la URL de la imagen del nivel', async () => {
    const result = await panelRequest({ method: 'POST', path: `${BASE}/2/imagen`, form: imageForm() });
    const body = parseJson(result.text);
    expect([result.status, body.number, String(body.imageUrl).split('?')[0]]).toStrictEqual([200, 2, '/uploads/piloto/niveles/nivel-2.png']);
  });

  it('sin archivo → 400', async () => {
    const result = await panelRequest({ method: 'POST', path: `${BASE}/2/imagen`, form: new FormData() });
    expect([result.status, parseJson(result.text)]).toStrictEqual([400, INVALID]);
  });

  it('un nivel que no existe → 404', async () => {
    const result = await panelRequest({ method: 'POST', path: `${BASE}/9/imagen`, form: imageForm() });
    expect([result.status, parseJson(result.text)]).toStrictEqual([404, NOT_FOUND]);
  });
});

describe('DELETE /api/piloto/niveles/:number', () => {
  it('nadie lo tiene → 204 y se va del catálogo', async () => {
    const result = await panelRequest({ method: 'DELETE', path: `${BASE}/2` });
    expect([result.status, result.text, levels()]).toStrictEqual([204, '', [[1, 'Arranque', '']]]);
  });

  it('algún perfil lo tiene → 409 y se queda', async () => {
    m.clienteCreditoExists.mockResolvedValueOnce({ _id: 'perfil-1' });
    const result = await panelRequest({ method: 'DELETE', path: `${BASE}/2` });
    expect([result.status, parseJson(result.text), levels().length]).toStrictEqual([
      409, { message: 'Ese nivel lo tienen clientes: no se puede borrar, solo editar.', code: 'NIVEL_EN_USO' }, 2
    ]);
  });

  it('no existe → 404', async () => {
    const result = await panelRequest({ method: 'DELETE', path: `${BASE}/9` });
    expect([result.status, parseJson(result.text)]).toStrictEqual([404, NOT_FOUND]);
  });
});

// spec-55 E2 (WD, cambio declarado): se quita la imagen única del gancho; sus rutas ya no existen.
describe('/api/piloto/gancho-imagen ya no existe', () => {
  it.each(['GET', 'POST'] as const)('%s → 404', async (method) => {
    const form = method === 'POST' ? imageForm() : undefined;
    expect((await panelRequest({ method, path: '/piloto/gancho-imagen', ...(form && { form }) })).status).toBe(404);
  });
});
