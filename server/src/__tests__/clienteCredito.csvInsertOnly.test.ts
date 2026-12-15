// La carga de perfiles del piloto desde el CSV de créditos (services/clienteCredito.service.ts) con "nivel" y
// "renovaciones" (spec-55 E3a, "Respuestas de WD para E3a" (2) y "Bordes de E3a" 6): solo se escriben al CREAR el perfil
// ($setOnInsert); en uno que ya existe los mueve "Renovado" en el panel, no el CSV. Lo demás se sigue actualizando
// ($set). Un nivel inválido sigue rechazando la fila (clienteCreditoCsv.mapper.test.ts). Frontera falsa:
// setup/clientes.setup.ts (ClienteCredito.bulkWrite).
import { beforeEach, describe, expect, it } from 'vitest';
import { clienteMocks, resetClienteMocks } from './helpers/clienteModuleMocks.js';
import { WAID } from './helpers/incomingMessageFixtures.js';
import { loadClientesCreditoFromCsv } from '../services/clienteCredito.service.js';
import type { ProfileUpsertOfInput } from './helpers/renewalAppointmentTest.types.js';

const ROW = { numeroCredito: '000123', waId: '5215512345678', limite: '8000', plazos: '4|8' };

/** La operación que se manda a la BD con esos $set y, si va, $setOnInsert. */
function upsertOf(input: ProfileUpsertOfInput) {
  return [[{ updateOne: { filter: { waId: WAID }, update: input.update, upsert: true, setDefaultsOnInsert: true } }], { ordered: false }];
}

beforeEach(() => {
  resetClienteMocks();
});

describe('nivel y renovaciones del CSV: solo al crear el perfil', () => {
  it.each([
    ['nivel y renovaciones', { nivel: '5', renovaciones: '2' }, { nivel: 5, renovaciones: 2 }],
    ['solo nivel', { nivel: '3' }, { nivel: 3 }],
    ['solo renovaciones', { renovaciones: '0' }, { renovaciones: 0 }]
  ])('%s → en $setOnInsert; lo demás en $set', async (_label, extra, insertOnly) => {
    clienteMocks.clienteCreditoBulkWrite.mockResolvedValue({ upsertedCount: 0, modifiedCount: 1 });
    await loadClientesCreditoFromCsv({ rows: [{ ...ROW, ...extra }] });
    expect(clienteMocks.clienteCreditoBulkWrite.mock.calls).toStrictEqual([
      upsertOf({ update: { $set: { numeroCredito: '000123', limite: 8000, plazos: [4, 8] }, $setOnInsert: insertOnly } })
    ]);
  });

  it('sin nivel ni renovaciones → sin $setOnInsert (como antes)', async () => {
    clienteMocks.clienteCreditoBulkWrite.mockResolvedValue({ upsertedCount: 1, modifiedCount: 0 });
    await loadClientesCreditoFromCsv({ rows: [{ ...ROW, nivel: '', renovaciones: '' }] });
    expect(clienteMocks.clienteCreditoBulkWrite.mock.calls).toStrictEqual([upsertOf({ update: { $set: { numeroCredito: '000123', limite: 8000, plazos: [4, 8] } } })]);
  });
});
