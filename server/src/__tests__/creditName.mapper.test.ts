// El crédito que se muestra de cada teléfono (spec-16), sin BD: el pipeline (services/creditNamePipeline.ts) y los
// mappers de credit.mapper.ts. Esperados desde spec-16:
// - "Dónde se guarda": varios créditos con el mismo teléfono → el activo más reciente; si no hay activo, el más reciente.
// - "Inventario: decisiones" (5): `$match $in` → `$sort { activo: -1, createdAt: -1, numeroCredito: -1 }` (en empate,
//   el número mayor) → `$group` con `$first`; (3): los campos se llaman `creditName` y `creditNumber`.
// - "Regla del teléfono" 2: "521…" y "52…" son el mismo teléfono.
import { describe, expect, it } from 'vitest';
import { creditContactOf, toCreditContactsByWaId } from '../mappers/credit.mapper.js';
import { buildCreditNamePipeline } from '../services/creditNamePipeline.js';

const ANA = { creditName: 'Ana Ruiz', creditNumber: '000123' };

describe('buildCreditNamePipeline · un crédito por teléfono', () => {
  it('los de esos teléfonos → activo primero, luego el más reciente, luego el número mayor → el primero de cada uno', () => {
    expect(buildCreditNamePipeline({ waIds: ['525512345678', '525598765432'] })).toStrictEqual([
      { $match: { waId: { $in: ['525512345678', '525598765432'] } } },
      { $sort: { activo: -1, createdAt: -1, numeroCredito: -1 } },
      { $group: { _id: '$waId', creditName: { $first: '$nombre' }, creditNumber: { $first: '$numeroCredito' } } }
    ]);
  });
});

describe('toCreditContactsByWaId / creditContactOf', () => {
  const contacts = toCreditContactsByWaId({ rows: [{ _id: '525512345678', ...ANA }] });

  it('cada fila → su nombre y número por teléfono (solo esos dos campos)', () => {
    expect([...contacts]).toStrictEqual([['525512345678', ANA]]);
  });

  it.each(['525512345678', '5215512345678'])('teléfono %j → su crédito (521 y 52 son el mismo)', (waId) => {
    expect(creditContactOf({ contacts, waId })).toStrictEqual(ANA);
  });

  it('teléfono sin crédito → null', () => {
    expect(creditContactOf({ contacts, waId: '525598765432' })).toBeNull();
  });
});
