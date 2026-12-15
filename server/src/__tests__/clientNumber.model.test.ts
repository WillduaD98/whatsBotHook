// Credit guarda el número de cliente (spec-56 E1a): es opcional, un crédito de antes no lo tiene. Sin BD: el schema real.
// spec-56 E1a R3 (Opción A, cambio declarado): el modelo ya no normaliza los números; los casos "CR-000.123" → "000123"
// se movieron a cada entrada (creditNumberEntries.test.ts y credits.preview.test.ts).
import { describe, expect, it } from 'vitest';
import { Credit } from '../models/Credit.js';

const CREDIT = { nombre: 'Ana Ruiz', clabe: '012180001234567890', referencia: 'REF-1' };

describe('Credit', () => {
  it('sin número de cliente → no lo tiene', () => {
    expect(new Credit({ ...CREDIT, numeroCredito: '1234' }).numeroCliente).toBeUndefined();
  });
});
