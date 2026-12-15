// Tests de upsertCredits (services/credit.service.ts, spec-03b 2c-1): carga del catálogo de créditos. Solo se aísla
// el modelo Credit (la BD); la validación de filas y la lectura del error son las reales. Reglas:
// - Las filas inválidas no llegan a BD; se reportan con su índice y motivo. Sin filas válidas no se escribe.
// - Cada fila válida es un upsert por número de crédito (solo dígitos) con sus 4 campos, todo en un solo
//   `bulkWrite` sin orden (una falla no detiene las demás).
//   spec-16: con teléfono, también `waId` (52 + 10 dígitos); sin teléfono no se manda (no borra el guardado).
// - spec-16 "Inventario" (5): el crédito de varios teléfonos en UNA consulta (teléfonos normalizados y sin repetir);
//   sin teléfonos no se consulta. El pipeline (activo primero, luego el más reciente, luego el número mayor) se fija en
//   creditName.mapper.test.ts.
// - Si BD rechaza algunas operaciones (MongoBulkWriteError), la carga NO falla: se reportan esas filas (índice
//   original, mensaje de BD o "Error al escribir en la base de datos") y se conservan los conteos de lo escrito.
// - Cualquier otro error (red, BD caída, o uno sin operaciones rechazadas) sube tal cual → 500 (§9).
// El error parcial es un `MongoBulkWriteError` REAL del driver (helpers/bulkWriteFailure.ts).
// spec-41 (cambio declarado): el resumen de la carga suma keptCoveredPayments (pagos ya cubiertos que se conservaron);
// spec-42 (cambio declarado): y keptProgress (créditos a los que se les dejó el avance del sistema).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bulkWriteFailure } from './helpers/bulkWriteFailure.js';

const { bulkWrite, aggregate } = vi.hoisted(() => ({ bulkWrite: vi.fn(), aggregate: vi.fn() }));
vi.mock('../models/Credit.js', () => ({ Credit: { bulkWrite, aggregate } }));

import { buildCreditNamePipeline } from '../services/creditNamePipeline.js';
import { readCreditNamesByWaId, upsertCredits } from '../services/credit.service.js';

const VALID_ROW = { numeroCredito: 'CR-000.101', nombre: ' Ana ', clabe: 'C1', referencia: 'R1' };
const OTHER_VALID_ROW = { numeroCredito: '202', nombre: 'Luis', clabe: 'C2', referencia: 'R2', waId: '5215512345678' };
const INVALID_ROW = { numeroCredito: '303', nombre: 'Eva', clabe: '', referencia: 'R3' };

beforeEach(() => {
  bulkWrite.mockReset();
  aggregate.mockReset();
});

describe('upsertCredits · filas inválidas', () => {
  it('sin filas → resumen en ceros y no toca BD', async () => {
    expect(await upsertCredits({ rows: [] })).toEqual({ recibidos: 0, insertados: 0, actualizados: 0, omitidos: 0, keptCoveredPayments: 0, keptProgress: 0, errores: [] });
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it('todas inválidas → se omiten con su motivo y no toca BD', async () => {
    const result = await upsertCredits({ rows: [INVALID_ROW, { numeroCredito: 'sin dígitos' }] });

    expect(result).toEqual({
      recibidos: 2,
      insertados: 0,
      actualizados: 0,
      omitidos: 2,
      keptCoveredPayments: 0, keptProgress: 0,
      errores: [
        { fila: 0, motivo: 'clabe requerida' },
        { fila: 1, motivo: 'NumeroCredito vacío o inválido' }
      ]
    });
    expect(bulkWrite).not.toHaveBeenCalled();
  });
});

// spec-16 regla 4b: una fila solo del catálogo (sin datos del piloto) con teléfono inválido se rechaza completa.
it('fila con teléfono inválido → omitida con "waId inválido" y no toca BD', async () => {
  const result = await upsertCredits({ rows: [{ numeroCredito: '2', nombre: 'Eva', clabe: 'C', referencia: 'R', waId: 'abc' }] });
  expect(result).toEqual({
    recibidos: 1, insertados: 0, actualizados: 0, omitidos: 1, keptCoveredPayments: 0, keptProgress: 0, errores: [{ fila: 0, motivo: 'waId inválido (usa 52 + 10 dígitos)' }]
  });
  expect(bulkWrite).not.toHaveBeenCalled();
});

describe('upsertCredits · escritura', () => {
  it('solo las válidas van a un único bulkWrite sin orden, como upsert por número (solo dígitos)', async () => {
    bulkWrite.mockResolvedValue({ upsertedCount: 1, modifiedCount: 1 });

    const result = await upsertCredits({ rows: [VALID_ROW, INVALID_ROW, OTHER_VALID_ROW] });

    expect(bulkWrite).toHaveBeenCalledTimes(1);
    expect(bulkWrite).toHaveBeenCalledWith(
      [
        {
          updateOne: {
            filter: { numeroCredito: '000101' },
            update: { $set: { numeroCredito: '000101', nombre: 'Ana', clabe: 'C1', referencia: 'R1' } },
            upsert: true,
            setDefaultsOnInsert: true
          }
        },
        {
          updateOne: {
            filter: { numeroCredito: '202' },
            update: { $set: { numeroCredito: '202', nombre: 'Luis', clabe: 'C2', referencia: 'R2', waId: '525512345678' } },
            upsert: true,
            setDefaultsOnInsert: true
          }
        }
      ],
      { ordered: false }
    );
    expect(result).toEqual({
      recibidos: 3,
      insertados: 1,
      actualizados: 1,
      omitidos: 1,
      keptCoveredPayments: 0, keptProgress: 0,
      errores: [{ fila: 1, motivo: 'clabe requerida' }]
    });
  });
});

describe('upsertCredits · BD rechaza algunas operaciones (MongoBulkWriteError)', () => {
  it('reporta la fila ORIGINAL de cada operación rechazada y conserva los conteos de lo escrito', async () => {
    // Operaciones: [fila 0, fila 2]; BD rechaza la operación 1 → es la fila 2 del CSV.
    bulkWrite.mockRejectedValue(
      bulkWriteFailure({ upsertedCount: 1, modifiedCount: 0, writeErrors: [{ index: 1, errmsg: 'E11000 duplicate key' }] })
    );

    const result = await upsertCredits({ rows: [VALID_ROW, INVALID_ROW, OTHER_VALID_ROW] });

    expect(result.recibidos).toBe(3);
    expect(result.insertados).toBe(1);
    expect(result.actualizados).toBe(0);
    expect(result.omitidos).toBe(2);
    expect(result.errores).toHaveLength(2);
    expect(result.errores).toEqual(
      expect.arrayContaining([
        { fila: 1, motivo: 'clabe requerida' },
        { fila: 2, motivo: 'E11000 duplicate key' }
      ])
    );
  });

  it('operación rechazada sin mensaje de BD → "Error al escribir en la base de datos"', async () => {
    bulkWrite.mockRejectedValue(bulkWriteFailure({ upsertedCount: 0, modifiedCount: 1, writeErrors: [{ index: 0, errmsg: '' }] }));

    expect(await upsertCredits({ rows: [VALID_ROW, OTHER_VALID_ROW] })).toEqual({
      recibidos: 2,
      insertados: 0,
      actualizados: 1,
      omitidos: 1,
      keptCoveredPayments: 0, keptProgress: 0,
      errores: [{ fila: 0, motivo: 'Error al escribir en la base de datos' }]
    });
  });

  it('MongoBulkWriteError sin operaciones rechazadas → sube tal cual (no es escritura parcial)', async () => {
    const failure = bulkWriteFailure({ upsertedCount: 0, modifiedCount: 0, writeErrors: [] });
    bulkWrite.mockRejectedValue(failure);

    await expect(upsertCredits({ rows: [VALID_ROW] })).rejects.toBe(failure);
  });
});

describe('upsertCredits · fallas nuestras suben tal cual (§9)', () => {
  it('error de red / BD caída → se relanza el mismo error', async () => {
    const networkError = new Error('connection lost');
    bulkWrite.mockRejectedValue(networkError);

    await expect(upsertCredits({ rows: [VALID_ROW] })).rejects.toBe(networkError);
  });

  it('objeto con writeErrors que NO es MongoBulkWriteError → se relanza (cambio declarado en 2c-1)', async () => {
    const lookalike = { writeErrors: [{ index: 0, errmsg: 'dup' }] };
    bulkWrite.mockRejectedValue(lookalike);

    await expect(upsertCredits({ rows: [VALID_ROW] })).rejects.toBe(lookalike);
  });
});

describe('readCreditNamesByWaId · el crédito de varios teléfonos', () => {
  it('una sola consulta con los teléfonos normalizados y sin repetir → nombre y número por teléfono', async () => {
    aggregate.mockResolvedValue([{ _id: '525512345678', creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: null }]);
    const contacts = await readCreditNamesByWaId({ waIds: ['5215512345678', '525512345678', '525598765432'] });
    expect(aggregate.mock.calls).toStrictEqual([[buildCreditNamePipeline({ waIds: ['525512345678', '525598765432'] })]]);
    // spec-56 E1c (cambio declarado): con su número de cliente (null si no tiene).
    expect([...contacts]).toStrictEqual([['525512345678', { creditName: 'Ana Ruiz', creditNumber: '000123', clientNumber: null }]]);
  });

  it('sin teléfonos → no consulta', async () => {
    expect([...(await readCreditNamesByWaId({ waIds: [] }))]).toStrictEqual([]);
    expect(aggregate).not.toHaveBeenCalled();
  });
});
