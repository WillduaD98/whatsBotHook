// Tests de POST /api/credits/upload (handler uploadCredits, spec-03b 2c-1): el handler quedó delgado, pero responde
// igual que hoy. Reglas:
// - Sin archivo → 400 { message: 'file is required' }; CSV sin filas → 400 'El CSV está vacío'; faltan columnas
//   obligatorias → 400 'Encabezados faltantes: …'. En los tres casos no se carga nada.
// - CSV válido → las filas alineadas van, las mismas, a la carga del catálogo y a la del piloto; la respuesta (200)
//   numera los errores por la fila real del CSV y suma al catálogo las filas rechazadas por formato.
// - spec-56 E1b-2: formato viejo con algún crédito que ya tiene número de cliente → 400 FORMATO_ANTERIOR.
// - Si una carga falla → 500 { message: 'Error interno del servidor' } (spec-41, cambio declarado: asyncHandler y
//   errorHandler) y el log no lleva el contenido del CSV.
// Se usan el middleware de upload real (multer) y el handler real; solo se aíslan las dos cargas (BD).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { upsertCredits, loadClientesCreditoFromCsv } = vi.hoisted(() => ({
  upsertCredits: vi.fn(),
  loadClientesCreditoFromCsv: vi.fn()
}));
vi.mock('../services/credit.service.js', () => ({ upsertCredits, listCredits: vi.fn() }));
vi.mock('../services/clienteCredito.service.js', () => ({ loadClientesCreditoFromCsv }));
// spec-56 E1b-2: con el formato viejo, la carga primero pregunta a la BD si ya hay créditos con número de cliente. Hoy
// no hay ninguno (estado real antes de la primera carga nueva): `exists` → null. Un caso lo cambia para el 400.
const { creditExists } = vi.hoisted(() => ({ creditExists: vi.fn() }));
vi.mock('../models/Credit.js', () => ({ Credit: { exists: creditExists } }));
// spec-41: antes de cargar se leen (de la BD) los teléfonos corregidos a mano; aquí nadie los corrigió.
vi.mock('../services/creditPhone.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/creditPhone.service.js')>()),
  readEditedPhones: vi.fn(() => Promise.resolve(new Map()))
}));

import { uploadCredits } from '../controllers/credits.controller.js';
import { readEditedPhones } from '../services/creditPhone.service.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import type { CsvUploadInput, RejectedUploadInput } from './helpers/credits.types.js';
import { postCsv, startCsvRouteServer } from './helpers/csvUpload.js';
import { stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import { parseJson } from './helpers/json.js';

/** Marca en el contenido del CSV: si aparece en un log, se filtró el archivo. */
const CONTENT_MARKER = 'CSV-MARKER-must-not-be-logged';
const EXTRA_COLUMN_REASON = 'La fila tiene 1 columna(s) de más: revisa que ningún campo (ej. nombre) lleve comas';

let testServer: HttpTestServer;

/** POST de la carga con ese CSV (sin archivo si `csv` es null). */
function uploadCsv(input: CsvUploadInput): Promise<HttpText> {
  return postCsv({ baseUrl: testServer.baseUrl, path: '/credits/upload', csv: input.csv });
}

/** 400 con ese mensaje y ninguna carga se ejecutó. */
function expectRejectedWithoutLoading(input: RejectedUploadInput): void {
  expect(input.status).toBe(400);
  expect(parseJson(input.text)).toStrictEqual({ message: input.message });
  expect(upsertCredits).not.toHaveBeenCalled();
  expect(loadClientesCreditoFromCsv).not.toHaveBeenCalled();
}

beforeAll(async () => {
  // Como la ruta real (spec-41): asyncHandler y errorHandler.
  testServer = await startCsvRouteServer({ path: '/credits/upload', handler: uploadCredits });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

beforeEach(() => {
  upsertCredits.mockReset();
  loadClientesCreditoFromCsv.mockReset();
  creditExists.mockReset().mockResolvedValue(null);
});

// vitest 4 (spec-39): sin restaurar, cada `vi.spyOn` del caso siguiente reusa el mismo espía y sus llamadas se
// acumulan (los logs de un caso aparecían en otro). Solo se restauran los espías; los `vi.fn` se reinician arriba.
afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/credits/upload · 400 (sin cambio)', () => {
  it('sin archivo → "file is required"', async () => {
    expectRejectedWithoutLoading({ ...(await uploadCsv({ csv: null })), message: 'file is required' });
  });

  it('CSV con solo líneas vacías → "El CSV está vacío"', async () => {
    expectRejectedWithoutLoading({ ...(await uploadCsv({ csv: '\n\n' })), message: 'El CSV está vacío' });
  });

  it('faltan columnas obligatorias → "Encabezados faltantes: clabe, referencia"', async () => {
    const res = await uploadCsv({ csv: 'Número Crédito,Nombre\n1,Ana' });
    expectRejectedWithoutLoading({ ...res, message: 'Encabezados faltantes: clabe, referencia' });
  });
});

// spec-56 "Bordes de E1b" 3: con el formato viejo, si ya existe algún crédito con número de cliente → 400 con código
// propio y el texto aprobado por WD; no se carga nada. Se pregunta solo por créditos con número de cliente (texto).
describe('POST /api/credits/upload · formato viejo después de la primera carga nueva', () => {
  it('ya hay un crédito con número de cliente → 400 FORMATO_ANTERIOR, sin cargar', async () => {
    creditExists.mockResolvedValue({ _id: 'x' });
    const res = await uploadCsv({ csv: 'numeroCredito,nombre,clabe,referencia\n1234,Ana,C1,R1\n' });
    const message = 'Este archivo usa el formato anterior. Para cargar créditos ahora hace falta el formato nuevo, con la columna NumeroCliente.';
    expect([res.status, parseJson(res.text)]).toStrictEqual([400, { message, code: 'FORMATO_ANTERIOR' }]);
    expect(creditExists).toHaveBeenCalledWith({ numeroCliente: { $type: 'string' } });
    expect([upsertCredits.mock.calls.length, loadClientesCreditoFromCsv.mock.calls.length]).toStrictEqual([0, 0]);
  });
});

describe('POST /api/credits/upload · 200', () => {
  it('las mismas filas alineadas van a ambas cargas; errores en la fila real del CSV', async () => {
    // Fila 1 del CSV: nombre con coma sin comillas → rechazada por formato, no llega a ninguna carga.
    const csv = 'numero_credito,NOMBRE,Clabe,Referencia,waId\n1,Ana,C1,R1,5215512345678\n2,Ruiz, Alberto,C2,R2,\n3,Luis,,R3,\n';
    upsertCredits.mockResolvedValue({
      recibidos: 2, insertados: 1, actualizados: 0, omitidos: 1, errores: [{ fila: 1, motivo: 'clabe requerida' }]
    });
    loadClientesCreditoFromCsv.mockResolvedValue({
      recibidos: 2, insertados: 1, actualizados: 0, omitidos: 1, errores: [{ fila: 1, motivo: 'waId requerido' }]
    });

    const res = await uploadCsv({ csv });

    const rows = [
      { numeroCredito: '1', nombre: 'Ana', clabe: 'C1', referencia: 'R1', waId: '5215512345678' },
      { numeroCredito: '3', nombre: 'Luis', clabe: '', referencia: 'R3', waId: '' }
    ];
    expect(upsertCredits).toHaveBeenCalledWith({ rows });
    expect(loadClientesCreditoFromCsv).toHaveBeenCalledWith({ rows });
    expect(res.status).toBe(200);
    expect(parseJson(res.text)).toStrictEqual({
      recibidos: 3,
      insertados: 1,
      actualizados: 0,
      omitidos: 2,
      errores: [
        { fila: 1, motivo: EXTRA_COLUMN_REASON },
        { fila: 2, motivo: 'clabe requerida' }
      ],
      piloto: { recibidos: 2, insertados: 1, actualizados: 0, omitidos: 1, errores: [{ fila: 2, motivo: 'waId requerido' }] }
    });
  });

  // spec-18 regla 1: "Fecha de pago" y "Monto" llegan a las cargas (el catálogo arma con ellas el pago que toca).
  it('CSV con Fecha de pago y Monto → las cargas reciben las dos columnas tal cual', async () => {
    const csv = 'numeroCredito,nombre,clabe,referencia,Fecha de pago,Monto\n1,Ana,C1,R1,07/12/2026,$750.00\n';
    const summary = { recibidos: 1, insertados: 1, actualizados: 0, omitidos: 0, errores: [] };
    upsertCredits.mockResolvedValue(summary);
    loadClientesCreditoFromCsv.mockResolvedValue(summary);
    await uploadCsv({ csv });
    const rows = [{ numeroCredito: '1', nombre: 'Ana', clabe: 'C1', referencia: 'R1', fechaPago: '07/12/2026', monto: '$750.00' }];
    expect(upsertCredits).toHaveBeenCalledWith({ rows });
    expect(loadClientesCreditoFromCsv).toHaveBeenCalledWith({ rows });
  });

  // spec-16 regla 5: la columna NumeroWhatsapp llega a las dos cargas (cada una resuelve el mismo teléfono de la fila).
  it('CSV con NumeroWhatsapp y waId → las dos cargas reciben las dos columnas', async () => {
    const csv = 'NumeroWhatsapp,numeroCredito,nombre,clabe,referencia,waId\n525511112222,1,Ana,C1,R1,5215512345678\n';
    const summary = { recibidos: 1, insertados: 1, actualizados: 0, omitidos: 0, errores: [] };
    upsertCredits.mockResolvedValue(summary);
    loadClientesCreditoFromCsv.mockResolvedValue(summary);

    const res = await uploadCsv({ csv });

    const rows = [{ numeroWhatsapp: '525511112222', numeroCredito: '1', nombre: 'Ana', clabe: 'C1', referencia: 'R1', waId: '5215512345678' }];
    expect(upsertCredits).toHaveBeenCalledWith({ rows });
    expect(loadClientesCreditoFromCsv).toHaveBeenCalledWith({ rows });
    expect(parseJson(res.text)).toStrictEqual({ ...summary, piloto: summary });
  });
});

// spec-41 (WD 2A y "Huecos" H1): el CSV no pisa un teléfono corregido a mano. Las dos cargas reciben la fila con el
// teléfono actual del crédito (el catálogo no lo cambia y el piloto cae en el perfil ya movido, sin duplicar); los
// demás datos llegan del CSV.
describe('POST /api/credits/upload · teléfono corregido a mano', () => {
  it('la fila de un crédito corregido llega a las dos cargas con su teléfono actual; las demás, tal cual', async () => {
    vi.mocked(readEditedPhones).mockResolvedValueOnce(new Map([['1', '525512345678']]));
    const csv = 'NumeroWhatsapp,numeroCredito,nombre,clabe,referencia\n525500000000,1,Ana Nueva,C1,R1\n525511112222,2,Luis,C2,R2\n';
    const summary = { recibidos: 2, insertados: 0, actualizados: 2, omitidos: 0, keptCoveredPayments: 0, errores: [] };
    upsertCredits.mockResolvedValue(summary);
    loadClientesCreditoFromCsv.mockResolvedValue(summary);
    await uploadCsv({ csv });
    const rows = [
      { numeroWhatsapp: '525512345678', numeroCredito: '1', nombre: 'Ana Nueva', clabe: 'C1', referencia: 'R1', waId: '525512345678' },
      { numeroWhatsapp: '525511112222', numeroCredito: '2', nombre: 'Luis', clabe: 'C2', referencia: 'R2' }
    ];
    expect(readEditedPhones).toHaveBeenCalledWith({ numerosCredito: ['1', '2'] });
    expect([upsertCredits.mock.calls, loadClientesCreditoFromCsv.mock.calls]).toStrictEqual([[[{ rows }]], [[{ rows }]]]);
  });
});

describe('POST /api/credits/upload · 500', () => {
  it('una carga falla → mensaje seguro y el log no lleva el contenido del CSV', async () => {
    upsertCredits.mockRejectedValue(new Error('connection lost'));
    loadClientesCreditoFromCsv.mockResolvedValue({ recibidos: 1, insertados: 1, actualizados: 0, omitidos: 0, errores: [] });
    const logged: string[] = [];
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
      logged.push(String(chunk));
      return true;
    });

    const res = await uploadCsv({ csv: `numeroCredito,nombre,clabe,referencia\n1,${CONTENT_MARKER},C1,R1` });
    stderrWrite.mockRestore();

    expect(res.status).toBe(500);
    // spec-41 (cambio declarado): el 500 y su log salen del errorHandler ("error no controlado").
    expect(parseJson(res.text)).toStrictEqual({ message: 'Error interno del servidor' });
    expect(logged.join('')).toContain('error no controlado');
    expect(logged.join('')).not.toContain(CONTENT_MARKER);
  });
});
