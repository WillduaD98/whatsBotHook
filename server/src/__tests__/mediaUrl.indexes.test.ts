// Tests de los índices de `mediaUrl` (spec-00-F1 T6), sin BD real: se lee la definición de índices del schema
// (`schema.indexes()`), que es lo que Mongoose crea al arrancar. Regla: `findRegisteredMedia` busca por `mediaUrl`
// en cada GET /api/media/:filename → Message lo indexa PARCIAL (solo si `mediaUrl` es string) y PaymentProof lo
// indexa completo (es required); ninguno es unique; los índices que ya existían no cambian.
import { describe, expect, it } from 'vitest';
import { Message } from '../models/Message.js';
import { PaymentProof } from '../models/PaymentProof.js';
import type { SchemaIndexEntry } from './helpers/appTest.types.js';

/** Índices del schema como pares { keys, options } (la forma que Mongoose manda a createIndex). */
function readIndexes(schema: { indexes(): ReadonlyArray<readonly [object, object?]> }): SchemaIndexEntry[] {
  return schema.indexes().map(([keys, options]) => ({ keys: { ...keys }, options: { ...(options ?? {}) } }));
}

/** El único índice cuyas claves (y su orden) son exactamente `keys`. */
function findIndex(entries: SchemaIndexEntry[], keys: Record<string, 1 | -1>): SchemaIndexEntry {
  const matches = entries.filter(
    (entry) => JSON.stringify(Object.entries(entry.keys)) === JSON.stringify(Object.entries(keys))
  );
  expect(matches).toHaveLength(1);
  return matches[0];
}

describe('Message · índice de mediaUrl', () => {
  const indexes = readIndexes(Message.schema);

  it('existe { mediaUrl: 1 } parcial con { mediaUrl: { $type: "string" } } y NO unique', () => {
    const index = findIndex(indexes, { mediaUrl: 1 });
    expect(index.options.partialFilterExpression).toEqual({ mediaUrl: { $type: 'string' } });
    expect(index.options.unique).not.toBe(true);
  });

  it('los índices previos siguen igual: waId, messageId y { waId, messageId } unique parcial', () => {
    expect(findIndex(indexes, { waId: 1 }).options.unique).not.toBe(true);
    expect(findIndex(indexes, { messageId: 1 }).options.unique).not.toBe(true);
    const compound = findIndex(indexes, { waId: 1, messageId: 1 });
    expect(compound.options.unique).toBe(true);
    expect(compound.options.partialFilterExpression).toEqual({ messageId: { $exists: true, $ne: null } });
  });

  // spec-40 (cambio declarado): + el del último recordatorio de cada crédito de la Cartera. spec-49 (M7): + el del chat
  // por páginas.
  it('no aparece ningún otro índice (los 3 previos + mediaUrl + pendientes de spec-14 A6b + recordatorios de spec-40 + chat por páginas de spec-49)', () => {
    expect(indexes).toHaveLength(7);
  });

  // spec-49 M7: el chat se lee por páginas, los más recientes de un teléfono en el orden (createdAt, _id).
  it('existe { waId: 1, createdAt: -1, _id: -1 } (en ese orden) y NO unique ni parcial', () => {
    const index = findIndex(indexes, { waId: 1, createdAt: -1, _id: -1 });
    expect([index.options.unique, index.options.partialFilterExpression]).toStrictEqual([undefined, undefined]);
  });

  // spec-40 (decisión 4): el último recordatorio de un crédito se lee por número y fecha, solo de los que lo llevan.
  it('existe { numeroCredito: 1, createdAt: -1 } parcial (solo si existe numeroCredito) y NO unique', () => {
    const index = findIndex(indexes, { numeroCredito: 1, createdAt: -1 });
    expect([index.options.unique, index.options.partialFilterExpression]).toStrictEqual([undefined, { numeroCredito: { $exists: true } }]);
  });

  // spec-14 "Inventario A6" (1): los mensajes sin responder de la pestaña de atención leen por teléfono, dirección y fecha.
  it('existe { waId, direction, createdAt } (en ese orden) y NO unique ni parcial', () => {
    const index = findIndex(indexes, { waId: 1, direction: 1, createdAt: 1 });
    expect([index.options.unique, index.options.partialFilterExpression]).toStrictEqual([undefined, undefined]);
  });
});

describe('PaymentProof · índice de mediaUrl', () => {
  const indexes = readIndexes(PaymentProof.schema);

  it('existe { mediaUrl: 1 } completo (sin filtro parcial) y NO unique', () => {
    const index = findIndex(indexes, { mediaUrl: 1 });
    expect(index.options.partialFilterExpression).toBeUndefined();
    expect(index.options.unique).not.toBe(true);
  });

  it('los índices previos siguen igual: waId, numeroCredito y status, ninguno unique', () => {
    for (const keys of [{ waId: 1 }, { numeroCredito: 1 }, { status: 1 }] as const) {
      const index = findIndex(indexes, keys);
      expect(index.options.unique).not.toBe(true);
      expect(index.options.partialFilterExpression).toBeUndefined();
    }
  });

  it('no aparece ningún otro índice (los 3 previos + el de mediaUrl)', () => {
    expect(indexes).toHaveLength(4);
  });
});
