// POST /api/credits/upload con el formato nuevo (spec-56 E1b-2, services/clientNumberApply.service.ts): la aplicación
// real (upload, handler, decisión, cambio de número y carga de siempre) sobre la BD falsa con transacciones
// (helpers/creditNumberMigrationStore.ts, proyecto "numeroCliente"). Esperados del spec ("Bordes de E1", "Notas del
// Revisor" 7 y 11, "Bordes de E1b" 1, 2, 6 y 8, R2):
// - recalcula contra la BD del momento: cambia de número las filas MIGRAR y después carga todas las no rechazadas, con su
//   número de cliente en el crédito y en el perfil; las rechazadas salen en `errores` con su fila real y su motivo;
// - responde el resumen de siempre más "migrados" (su texto en el panel va a WD);
// - spec-56 L406 (cambio declarado): "actualizados" con el formato nuevo se cuenta por decisiones: las filas ACTUALIZAR
//   que no salieron en `errores` (no cuenta las que cambiaron de número, no se resta nada); "Subir" con el formato viejo
//   sigue con lo que reporta la BD (modifiedCount);
// - dos corridas del mismo archivo: la segunda no cambia nada (lo migrado ya se actualiza);
// - si truena el crédito N: 500, los anteriores quedan aplicados, N queda como estaba y no corre ninguna carga; otra carga
//   del mismo archivo lo termina sin duplicar.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { uploadCredits } from '../controllers/credits.controller.js';
import { bulkWriteFailure } from './helpers/bulkWriteFailure.js';
import { docsOf, failOn, fakeCreditModule, givenDocs } from './helpers/creditNumberMigrationStore.js';
import type { CsvUploadInput } from './helpers/credits.types.js';
import { postCsv, startCsvRouteServer } from './helpers/csvUpload.js';
import { stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import { parseJson } from './helpers/json.js';

const HEADER = 'Número de cliente,numeroCredito,nombre,clabe,referencia';
/** Sin columnas del piloto: el resumen del piloto queda en ceros. */
const NO_PILOT = { recibidos: 0, insertados: 0, actualizados: 0, omitidos: 0, errores: [] };
let testServer: HttpTestServer;

/** "Aplicar": el mismo POST de la carga con el archivo; el cuerpo, ya leído como JSON. */
async function apply(input: CsvUploadInput) {
  const res = await postCsv({ baseUrl: testServer.baseUrl, path: '/credits/upload', csv: input.csv });
  return { status: res.status, body: parseJson(res.text) };
}

/** Los números guardados de cada crédito, [numeroCredito, numeroCliente]. */
function creditNumbers() {
  return docsOf({ model: 'Credit' }).map((doc) => [doc.numeroCredito, doc.numeroCliente ?? null]);
}

beforeAll(async () => {
  testServer = await startCsvRouteServer({ path: '/credits/upload', handler: uploadCredits });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

// vitest 4 (spec-39): el espía de stderr se restaura en cada caso.
afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/credits/upload · formato nuevo', () => {
  /** 1234 (de hoy, con su cartera y su perfil), 3333 ya migrado (cliente 3456) y 7000 de otro cliente (9999). */
  function givenFirstLoadDb(): void {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }, { numeroCredito: '3333', numeroCliente: '3456' }, { numeroCredito: '7000', numeroCliente: '9999' }] });
    givenDocs({ model: 'CreditPayment', docs: [{ numeroCredito: '1234' }, { numeroCredito: '3333' }] });
    givenDocs({ model: 'ClienteCredito', docs: [{ numeroCredito: '1234', waId: '525512345678' }] });
  }
  const csv = [HEADER, '1234,7777,Ana,C1,R1', '2345,8888,Luis,C3,R3', '3456,3333,Eva,C4,R4', '4567,7000,Paz,C5,R5'].join('\n');

  it('cambia de número, crea, actualiza y rechaza en su fila; el resumen de siempre más "migrados"', async () => {
    givenFirstLoadDb();
    const result = await apply({ csv });
    expect([result.status, result.body]).toStrictEqual([200, {
      recibidos: 4, insertados: 1, actualizados: 1, omitidos: 1, keptCoveredPayments: 0, keptProgress: 0,
      errores: [{ fila: 3, motivo: 'Ese NumeroCredito ya es de otro cliente' }],
      piloto: NO_PILOT,
      migrados: 1
    }]);
    expect(creditNumbers()).toStrictEqual([['7777', '1234'], ['3333', '3456'], ['7000', '9999'], ['8888', '2345']]);
    expect([docsOf({ model: 'CreditPayment' }), docsOf({ model: 'ClienteCredito' })]).toStrictEqual([
      [{ numeroCredito: '7777' }, { numeroCredito: '3333' }],
      [{ numeroCredito: '7777', waId: '525512345678', numeroCliente: '1234' }]
    ]);
  });

  it('dos corridas del mismo archivo: la segunda no cambia de número a nadie y la BD queda igual', async () => {
    givenFirstLoadDb();
    await apply({ csv });
    const afterFirst = [docsOf({ model: 'Credit' }), docsOf({ model: 'CreditPayment' }), docsOf({ model: 'ClienteCredito' })];
    const second = await apply({ csv });
    expect([second.status, second.body]).toMatchObject([200, { recibidos: 4, insertados: 0, actualizados: 3, omitidos: 1, migrados: 0 }]);
    expect([docsOf({ model: 'Credit' }), docsOf({ model: 'CreditPayment' }), docsOf({ model: 'ClienteCredito' })]).toStrictEqual(afterFirst);
  });

  // R2 (Arquitecto): una cartera sin su crédito ocupa el número también al aplicar.
  it('cn ya es una cartera sin su crédito → se rechaza y 1234 no cambia de número', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }] });
    givenDocs({ model: 'CreditPayment', docs: [{ numeroCredito: '7777' }] });
    const result = await apply({ csv: `${HEADER}\n1234,7777,Ana,C1,R1\n` });
    expect([result.status, result.body]).toMatchObject([200, { migrados: 0, omitidos: 1, errores: [{ fila: 0, motivo: 'Ese NumeroCredito ya es de otro cliente' }] }]);
    expect(creditNumbers()).toStrictEqual([['1234', null]]);
  });

  // "Bordes de E1" 10 y "Bordes de E1b" 6: el perfil del piloto lleva el número de cliente de su fila.
  it('con columnas del piloto: el perfil (ya en cn) se actualiza por su teléfono con su número de cliente', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }] });
    givenDocs({ model: 'ClienteCredito', docs: [{ numeroCredito: '1234', waId: '525512345678' }] });
    const result = await apply({ csv: `${HEADER},waId,limite,plazos\n1234,7777,Ana,C1,R1,525512345678,10000,4|8\n` });
    expect([result.status, result.body]).toMatchObject([200, { migrados: 1, piloto: { recibidos: 1, actualizados: 1, omitidos: 0 } }]);
    expect(docsOf({ model: 'ClienteCredito' })).toMatchObject([{ numeroCredito: '7777', numeroCliente: '1234', waId: '525512345678' }]);
  });
});

describe('POST /api/credits/upload · truena en el crédito N ("Bordes de E1b" 1 y 2)', () => {
  const csv = [HEADER, '1234,7777,Ana,C1,R1', '2222,6666,Luis,C2,R2'].join('\n');

  /** Dos créditos de hoy, cada uno con su cartera. */
  function givenTwoCredits(): void {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }, { numeroCredito: '2222' }] });
    givenDocs({ model: 'CreditPayment', docs: [{ numeroCredito: '1234' }, { numeroCredito: '2222' }] });
  }

  it('el 2.º truena → 500; el 1.º quedó aplicado, el 2.º como estaba y no corrió ninguna carga; el log, sin números', async () => {
    givenTwoCredits();
    failOn({ model: 'Message', call: 2 });
    const logged: string[] = [];
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => logged.push(String(chunk)) > 0);
    const result = await apply({ csv });
    expect([logged.join('').includes('error no controlado'), ['1234', '7777', '2222', '6666'].filter((number) => logged.join('').includes(number))]).toStrictEqual([true, []]);
    expect([result.status, result.body]).toStrictEqual([500, { message: 'Error interno del servidor' }]);
    expect(creditNumbers()).toStrictEqual([['7777', '1234'], ['2222', null]]);
    expect(docsOf({ model: 'CreditPayment' })).toStrictEqual([{ numeroCredito: '7777' }, { numeroCredito: '2222' }]);
    expect(fakeCreditModule.Credit.bulkWrite).not.toHaveBeenCalled();
  });

  it('otra carga del mismo archivo lo termina: solo migra el 2.º y no duplica nada', async () => {
    givenTwoCredits();
    failOn({ model: 'Message', call: 2 });
    await apply({ csv });
    // El fallo inyectado era la 2.ª escritura de Message; en la carga reanudada ya no se repite.
    const resumed = await apply({ csv });
    expect([resumed.status, resumed.body]).toMatchObject([200, { recibidos: 2, insertados: 0, actualizados: 1, omitidos: 0, migrados: 1 }]);
    expect(creditNumbers()).toStrictEqual([['7777', '1234'], ['6666', '2222']]);
    expect(docsOf({ model: 'CreditPayment' })).toStrictEqual([{ numeroCredito: '7777' }, { numeroCredito: '6666' }]);
  });
});

describe('"actualizados" por decisiones (spec-56 L406)', () => {
  it('una fila ACTUALIZAR cuyo upsert falla no cuenta: sale en errores con su fila', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '3333', numeroCliente: '3456' }, { numeroCredito: '5555', numeroCliente: '5678' }] });
    // La que sí se escribió ya estaba igual (Mongo no la cuenta como modificada): aun así es una fila ACTUALIZAR que cuenta.
    fakeCreditModule.Credit.bulkWrite.mockRejectedValueOnce(bulkWriteFailure({ upsertedCount: 0, modifiedCount: 0, writeErrors: [{ index: 1, errmsg: 'E11000 duplicate key' }] }));
    const result = await apply({ csv: [HEADER, '3456,3333,Eva,C4,R4', '5678,5555,Paz,C5,R5'].join('\n') });
    expect([result.status, result.body]).toMatchObject([200, { recibidos: 2, insertados: 0, actualizados: 1, omitidos: 1, migrados: 0, errores: [{ fila: 1 }] }]);
  });

  it('una fila MIGRAR cuyo upsert falla no resta: la ACTUALIZAR sigue contando 1', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }, { numeroCredito: '3333', numeroCliente: '3456' }] });
    fakeCreditModule.Credit.bulkWrite.mockRejectedValueOnce(bulkWriteFailure({ upsertedCount: 0, modifiedCount: 1, writeErrors: [{ index: 0, errmsg: 'E11000 duplicate key' }] }));
    const result = await apply({ csv: [HEADER, '1234,7777,Ana,C1,R1', '3456,3333,Eva,C4,R4'].join('\n') });
    expect([result.status, result.body]).toMatchObject([200, { recibidos: 2, actualizados: 1, omitidos: 1, migrados: 1, errores: [{ fila: 0 }] }]);
  });

  it('"Subir" con el formato viejo: actualizados = lo que la BD modificó (un crédito que ya estaba igual no cuenta)', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234' }] });
    fakeCreditModule.Credit.bulkWrite.mockResolvedValueOnce({ upsertedCount: 1, modifiedCount: 0 });
    const result = await apply({ csv: 'numeroCredito,nombre,clabe,referencia\n1234,Ana,C1,R1\n5555,Luis,C2,R2\n' });
    expect([result.status, result.body]).toStrictEqual([200, {
      recibidos: 2, insertados: 1, actualizados: 0, omitidos: 0, keptCoveredPayments: 0, keptProgress: 0, errores: [], piloto: NO_PILOT
    }]);
  });
});
