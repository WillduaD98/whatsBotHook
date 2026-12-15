// POST /api/credits/upload/preview (spec-56 E1a, handler previewCreditsUpload): la vista previa del CSV con el formato
// nuevo, con el middleware de upload real (multer), el handler, el servicio y la decisión pura reales. Esperados del spec
// ("APROBADO" y "Bordes de E1"): no escribe nada; dice cuántas cambian de número, cuántas son nuevas, cuántas se
// actualizan y cuáles se rechazan, en la fila real del CSV; sin la columna "Número de cliente" no hay vista previa
// (400, con el texto que aprobó WD).
// spec-56 E1b-2 (cambio de preparación, no de esperado): la vista previa también lee las carteras (R2), así que pasa al
// proyecto "numeroCliente" con la BD falsa de helpers/creditNumberMigrationStore.ts (Credit y CreditPayment que solo se
// leen aquí; ninguna escritura debe ocurrir) y el servidor de helpers/csvUpload.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { previewCreditsUpload } from '../controllers/credits.controller.js';
import { fakeClienteCreditoModule, fakeCreditModule, givenDocs, migrationWrites } from './helpers/creditNumberMigrationStore.js';
import type { CsvUploadInput } from './helpers/credits.types.js';
import { postCsv, startCsvRouteServer } from './helpers/csvUpload.js';
import { stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import { parseJson } from './helpers/json.js';

const HEADER = 'Número de cliente,numeroCredito,nombre,clabe,referencia';
let testServer: HttpTestServer;

/** POST de la vista previa con ese CSV; el cuerpo, ya leído como JSON. */
async function preview(input: CsvUploadInput) {
  const res = await postCsv({ baseUrl: testServer.baseUrl, path: '/credits/upload/preview', csv: input.csv });
  return { status: res.status, body: parseJson(res.text) };
}

/** Lo que la vista previa escribió (debe ser nada): escrituras de la migración y cargas de siempre. */
function writesMade(): number {
  return migrationWrites.length + fakeCreditModule.Credit.bulkWrite.mock.calls.length + fakeClienteCreditoModule.ClienteCredito.bulkWrite.mock.calls.length;
}

beforeAll(async () => {
  testServer = await startCsvRouteServer({ path: '/credits/upload/preview', handler: previewCreditsUpload });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

describe('POST /api/credits/upload/preview', () => {
  it('sin archivo → 400 "file is required"', async () => {
    expect(await preview({ csv: null })).toStrictEqual({ status: 400, body: { message: 'file is required' } });
  });

  // Texto del 400 aprobado por WD (spec-56, "Textos de E1a APROBADOS").
  it('formato viejo (sin "Número de cliente") → 400 con el texto de WD, sin leer la BD', async () => {
    const result = await preview({ csv: 'numeroCredito,nombre,clabe,referencia\n1234,Ana,C1,R1\n' });
    const message = 'Este archivo no trae la columna NumeroCliente; la vista previa es para el formato nuevo.';
    expect([result.status, result.body, fakeCreditModule.Credit.find.mock.calls.length]).toStrictEqual([400, { message }, 0]);
  });

  it('el resumen: cambia de número, nueva, se actualiza y rechazos en su fila real del CSV; sin escribir', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }, { numeroCredito: '3333', numeroCliente: '3456' }, { numeroCredito: '7000', numeroCliente: '9999' }] });
    const csv = [
      HEADER,
      '1234,7777,Ana,C1,R1', // fila 0: cv sin número de cliente → cambia a 7777
      'Ruiz, Alberto,8888,X,C2,R2', // fila 1: columna de más (formato) → rechazada antes de decidir
      '2345,8888,Luis,C3,R3', // fila 2: nueva
      '3456,3333,Eva,C4,R4', // fila 3: ya migrada → se actualiza
      '4567,7000,Paz,C5,R5' // fila 4: 7000 es de otro cliente → rechazada
    ].join('\n');
    const result = await preview({ csv });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ recibidos: 5, omitidos: 2, migrados: 1, nuevos: 1, actualizados: 1 });
    expect(Reflect.get(result.body, 'errores')).toStrictEqual([expect.objectContaining({ fila: 1 }), { fila: 4, motivo: 'Ese NumeroCredito ya es de otro cliente' }]);
    expect(writesMade()).toBe(0);
    expect(fakeCreditModule.Credit.find.mock.calls[0]?.[0]).toStrictEqual({
      $or: [{ numeroCredito: { $in: expect.arrayContaining(['1234', '7777', '2345', '8888', '3456', '3333', '4567', '7000']) } }, { numeroCliente: { $in: expect.arrayContaining(['1234', '7777']) } }]
    });
  });

  // E1a R3 (Opción A, caracterización): el modelo ya no normaliza; la vista previa lee la BD con los dos números ya en
  // solo dígitos, así que "12-34" y " 1234 " siguen encontrando el crédito 1234 (como cv y como cn).
  it.each(['12-34', ' 1234 '])('número de cliente %j → el crédito 1234 sin número de cliente cambia de número', async (written) => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }] });
    const result = await preview({ csv: `${HEADER}\n"${written}",7777,Ana,C1,R1\n` });
    expect([result.status, result.body]).toMatchObject([200, { recibidos: 1, migrados: 1, omitidos: 0 }]);
  });

  it.each(['12-34', ' 1234 '])('número de crédito %j → el crédito 1234 ya migrado se actualiza', async (written) => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234', numeroCliente: '5678' }] });
    const result = await preview({ csv: `${HEADER}\n5678,"${written}",Ana,C1,R1\n` });
    expect([result.status, result.body]).toMatchObject([200, { recibidos: 1, actualizados: 1, omitidos: 0 }]);
  });

  // E1b R2 (Arquitecto): una cartera sin su crédito también ocupa el número.
  it('cn ya es una cartera sin su crédito → esa fila se rechaza con el texto de WD', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }] });
    givenDocs({ model: 'CreditPayment', docs: [{ numeroCredito: '7777' }] });
    const result = await preview({ csv: `${HEADER}\n1234,7777,Ana,C1,R1\n` });
    expect([result.status, result.body]).toMatchObject([200, { recibidos: 1, migrados: 0, omitidos: 1, errores: [{ fila: 0, motivo: 'Ese NumeroCredito ya es de otro cliente' }] }]);
  });

  // spec-55 E3b, protección 2: el mismo rechazo en la vista previa (la misma clasificación que al aplicar).
  it('fila NUEVA cuyo NumeroCliente ya tiene un crédito vigente → rechazada con el texto de WD', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '5555', numeroCliente: '2345', activo: true }] });
    const result = await preview({ csv: `${HEADER}\n2345,8888,Luis,C3,R3\n` });
    expect([result.status, result.body]).toMatchObject([200, { nuevos: 0, omitidos: 1, errores: [{ fila: 0, motivo: 'Ese NumeroCliente ya tiene un crédito vigente con otro NumeroCredito' }] }]);
  });

  // E1a R1: el encabezado se reconoce como "Número de cliente" / "Número de crédito" y como numeroCliente / numeroCredito.
  it.each([
    ['Número de cliente,Número de crédito'],
    ['numeroCliente,numeroCredito'],
    ['NUMERO CLIENTE,numero credito']
  ])('encabezados %s → formato nuevo con su vista previa', async (numbers) => {
    const result = await preview({ csv: `${numbers},nombre,clabe,referencia\n2345,8888,Luis,C3,R3\n` });
    expect([result.status, result.body]).toStrictEqual([200, expect.objectContaining({ recibidos: 1, nuevos: 1 })]);
  });
});
