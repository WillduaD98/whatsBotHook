// spec-60 E1: confirmar "mismo cliente" por las rutas reales de la vista previa y de la carga (multer, controller,
// services y mappers reales; BD falsa con transacciones del proyecto "numeroCliente"). Esperados del spec ("WD APRUEBA",
// "Bordes de Tests", B6, H1-H2 y la entrada aprobada):
// - Credit 66049 sin número de cliente y la fila "12345, 66049" (12345 libre) → en la vista previa sale "para
//   confirmar" (porConfirmar y filasPorConfirmar con lo guardado, lo del CSV y si el WhatsApp coincide), sin rechazo;
// - al aplicar CON su confirmación ({ fila real, numeroCliente, numeroCredito }) → ACTUALIZAR: el Credit (y su perfil sin
//   número de cliente) recibe 12345 y conserva 66049; SIN ella, con otro par, o sobre una fila que ya no es para
//   confirmar → la fila se rechaza con "Ese NumeroCredito ya es de otro cliente";
// - una confirmación de una fila que no existe o repetida, o mal formada → 400 DATOS_INVALIDOS sin aplicar nada;
// - si el Credit cambió en medio (la asignación no lo encuentra) → la fila se rechaza y no se escribe nada.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { previewCreditsUpload, uploadCredits } from '../controllers/credits.controller.js';
import { docsOf, fakeCreditModule, givenDocs } from './helpers/creditNumberMigrationStore.js';
import type { ConfirmUploadInput } from './helpers/creditNumberMigrationTest.types.js';
import { postCsv, startCsvRouteServer } from './helpers/csvUpload.js';
import { stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import { parseJson } from './helpers/json.js';

const HEADER = 'Número de cliente,numeroCredito,nombre,clabe,referencia,waId';
const TAKEN = 'Ese NumeroCredito ya es de otro cliente';
const INVALID = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const CONFIRM_66049 = JSON.stringify([{ fila: 0, numeroCliente: '12345', numeroCredito: '66049' }]);
let uploadServer: HttpTestServer;
let previewServer: HttpTestServer;

/** Credit 66049 guardado sin número de cliente (su WhatsApp con 52) y su perfil del piloto, también sin él. */
function givenSavedCredit(): void {
  givenDocs({ model: 'Credit', docs: [{ numeroCredito: '66049', nombre: 'Ana Guardada', waId: '525512345678', activo: true }] });
  givenDocs({ model: 'ClienteCredito', docs: [{ numeroCredito: '66049', waId: '525512345678', activo: true }] });
}

/** La carga (o la vista previa) con ese CSV y, si trae, el campo `confirmaciones`. */
async function send(input: ConfirmUploadInput) {
  const server = input.preview ? previewServer : uploadServer;
  const fields = input.confirmations === undefined ? {} : { confirmaciones: input.confirmations };
  const res = await postCsv({ baseUrl: server.baseUrl, path: input.preview ? '/credits/upload/preview' : '/credits/upload', csv: input.csv, fields });
  return { status: res.status, body: parseJson(res.text) };
}

beforeAll(async () => {
  uploadServer = await startCsvRouteServer({ path: '/credits/upload', handler: uploadCredits });
  previewServer = await startCsvRouteServer({ path: '/credits/upload/preview', handler: previewCreditsUpload });
});

afterAll(async () => {
  await stopHttpTestServer(uploadServer);
  await stopHttpTestServer(previewServer);
});

describe('vista previa · para confirmar', () => {
  it.each([
    { label: 'mismo WhatsApp (521 en el CSV)', waId: '5215512345678', waIdCsv: '525512345678', coincide: true },
    { label: 'otro WhatsApp', waId: '525599990000', waIdCsv: '525599990000', coincide: false },
    { label: 'sin WhatsApp en el CSV', waId: '', waIdCsv: null, coincide: false }
  ])('$label → porConfirmar 1 con lo guardado y lo del CSV; sin rechazo', async ({ waId, waIdCsv, coincide }) => {
    givenSavedCredit();
    const result = await send({ preview: true, csv: `${HEADER}\n12345,66049,Ana Csv,C1,R1,${waId}\n` });
    expect([result.status, result.body]).toMatchObject([200, { recibidos: 1, porConfirmar: 1, omitidos: 0, nuevos: 0, actualizados: 0, migrados: 0, errores: [] }]);
    expect(Reflect.get(result.body, 'filasPorConfirmar')).toStrictEqual([{
      fila: 0, numeroCredito: '66049', numeroCliente: '12345', nombreGuardado: 'Ana Guardada', waIdGuardado: '525512345678', nombreCsv: 'Ana Csv', waIdCsv, whatsappCoincide: coincide
    }]);
  });
});

describe('aplicar · con y sin la confirmación', () => {
  const csv = `${HEADER}\n12345,66049,Ana Csv,C1,R1,525512345678\n`;

  it('confirmada → ACTUALIZAR: 66049 recibe el NumeroCliente 12345 y conserva su número; también su perfil', async () => {
    givenSavedCredit();
    const result = await send({ csv, confirmations: CONFIRM_66049 });
    expect([result.status, result.body]).toMatchObject([200, { recibidos: 1, actualizados: 1, omitidos: 0, migrados: 0, errores: [] }]);
    expect([docsOf({ model: 'Credit' }).map((doc) => [doc.numeroCredito, doc.numeroCliente]), docsOf({ model: 'ClienteCredito' })[0]?.numeroCliente]).toStrictEqual([[['66049', '12345']], '12345']);
  });

  it('el Credit guardado con numeroCliente "" también se confirma', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '66049', numeroCliente: '', nombre: 'Ana Guardada', waId: '525512345678', activo: true }] });
    await send({ csv, confirmations: CONFIRM_66049 });
    expect(docsOf({ model: 'Credit' }).map((doc) => doc.numeroCliente)).toStrictEqual(['12345']);
  });

  it.each([
    { label: 'sin confirmación', confirmations: undefined },
    { label: 'confirmada con otro par', confirmations: JSON.stringify([{ fila: 0, numeroCliente: '99999', numeroCredito: '66049' }]) }
  ])('$label → la fila se rechaza con el texto de hoy y nada cambia', async ({ confirmations }) => {
    givenSavedCredit();
    const result = await send(confirmations === undefined ? { csv } : { csv, confirmations });
    expect([result.status, result.body]).toMatchObject([200, { actualizados: 0, omitidos: 1, errores: [{ fila: 0, motivo: TAKEN }] }]);
    expect(docsOf({ model: 'Credit' }).map((doc) => doc.numeroCliente ?? null)).toStrictEqual([null]);
  });

  it('una confirmación sobre una fila que ya no es para confirmar (sale NUEVO) → esa fila se rechaza', async () => {
    const result = await send({ csv: `${HEADER}\n12345,66049,Ana Csv,C1,R1,525512345678\n`, confirmations: CONFIRM_66049 });
    expect([result.status, result.body]).toMatchObject([200, { insertados: 0, omitidos: 1, errores: [{ fila: 0, motivo: TAKEN }] }]);
    expect(docsOf({ model: 'Credit' })).toStrictEqual([]);
  });

  it('el Credit cambió en medio (la asignación no lo encuentra) → la fila se rechaza y no se escribe nada', async () => {
    givenSavedCredit();
    fakeCreditModule.Credit.updateOne.mockResolvedValueOnce({ matchedCount: 0, modifiedCount: 0 });
    const result = await send({ csv, confirmations: CONFIRM_66049 });
    expect([result.status, result.body]).toMatchObject([200, { actualizados: 0, omitidos: 1, errores: [{ fila: 0, motivo: TAKEN }] }]);
    expect([docsOf({ model: 'Credit' })[0]?.numeroCliente, docsOf({ model: 'ClienteCredito' })[0]?.numeroCliente]).toStrictEqual([undefined, undefined]);
  });
});

describe('aplicar · confirmaciones mal formadas → 400 sin aplicar nada', () => {
  it.each([
    { label: 'una fila que no existe en el archivo', confirmations: JSON.stringify([{ fila: 5, numeroCliente: '12345', numeroCredito: '66049' }]) },
    { label: 'la misma fila dos veces', confirmations: JSON.stringify([{ fila: 0, numeroCliente: '12345', numeroCredito: '66049' }, { fila: 0, numeroCliente: '12345', numeroCredito: '66049' }]) },
    { label: 'una llave de más', confirmations: JSON.stringify([{ fila: 0, numeroCliente: '12345', numeroCredito: '66049', extra: 1 }]) },
    { label: 'no es JSON', confirmations: 'fila 0' },
    { label: 'no es una lista', confirmations: JSON.stringify({ fila: 0 }) }
  ])('$label', async ({ confirmations }) => {
    givenSavedCredit();
    const result = await send({ csv: `${HEADER}\n12345,66049,Ana Csv,C1,R1,525512345678\n`, confirmations });
    expect([result.status, result.body]).toStrictEqual([400, INVALID]);
    expect(docsOf({ model: 'Credit' }).map((doc) => doc.numeroCliente ?? null)).toStrictEqual([null]);
  });
});

describe('errores de multer que no son de tamaño (H2)', () => {
  it('un segundo campo de texto → 400 "Error al subir archivo", sin aplicar nada', async () => {
    givenSavedCredit();
    const res = await postCsv({ baseUrl: uploadServer.baseUrl, path: '/credits/upload', csv: `${HEADER}\n12345,66049,Ana Csv,C1,R1,525512345678\n`, fields: { confirmaciones: CONFIRM_66049, otro: 'x' } });
    expect([res.status, parseJson(res.text)]).toStrictEqual([400, { message: 'Error al subir archivo' }]);
    expect(docsOf({ model: 'Credit' }).map((doc) => doc.numeroCliente ?? null)).toStrictEqual([null]);
  });
});
