// Quitar las llaves `undefined` antes de escribir en Mongo (spec-39, utils/definedFields.ts). Esperados desde la
// decisión 5 del spec: "se guarda exactamente lo mismo que hoy" (mongoose 8 no escribía una llave `undefined`); se
// conservan `null`, `0`, `""` y `false`, que sí son valores; solo las llaves propias; la entrada no cambia.
import { describe, expect, it } from 'vitest';
import { withoutUndefined } from '../utils/definedFields.js';

describe('withoutUndefined', () => {
  it.each([
    { label: 'objeto vacío', fields: {}, expected: {} },
    { label: 'sin undefined → igual', fields: { waId: '525512345678', type: 'text' }, expected: { waId: '525512345678', type: 'text' } },
    { label: 'con undefined → sin esas llaves', fields: { waId: '525512345678', mediaUrl: undefined, caption: undefined }, expected: { waId: '525512345678' } },
    {
      label: 'null, 0, "" y false se quedan',
      fields: { lostReason: null, amount: 0, caption: '', active: false, from: undefined },
      expected: { lostReason: null, amount: 0, caption: '', active: false }
    }
  ])('$label', ({ fields, expected }) => {
    expect(withoutUndefined({ fields })).toStrictEqual(expected);
  });

  it('no modifica la entrada', () => {
    const fields = { waId: '525512345678', caption: undefined };
    withoutUndefined({ fields });
    expect(Object.keys(fields)).toStrictEqual(['waId', 'caption']);
  });

  it('solo las llaves propias: lo heredado no se copia', () => {
    const fields: { own: string; inherited?: string } = Object.create({ inherited: 'del prototipo' });
    fields.own = 'propia';
    expect(withoutUndefined({ fields })).toStrictEqual({ own: 'propia' });
  });
});
