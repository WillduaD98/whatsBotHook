// ¿Es cliente? (spec-43, services/clienteCredito.service.ts isKnownClient). La regla de los prospectos cerrados no toca
// a los clientes: esperados desde el spec (Parte B 4, "Decisiones con el inventario de Tests" 3 y la decisión (b) del
// Arquitecto): cliente = chat verificado o de cliente/renovación (sin consultar nada), o un perfil del piloto, o un
// Credit con ese teléfono en sus dos formas (52/521), aunque el chat no esté verificado.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  clienteExists: vi.fn((_filter: object): Promise<object | null> => Promise.resolve(null)),
  creditExists: vi.fn((_filter: object): Promise<object | null> => Promise.resolve(null))
}));
vi.mock('../models/ClienteCredito.js', () => ({ ClienteCredito: { exists: fakes.clienteExists } }));
vi.mock('../models/Credit.js', () => ({ Credit: { exists: fakes.creditExists } }));

import { isKnownClient } from '../services/clienteCredito.service.js';

const WAID = '525512345678';
const UNVERIFIED = { stage: 'start', clienteVerificado: false };

beforeEach(() => {
  fakes.clienteExists.mockReset().mockResolvedValue(null);
  fakes.creditExists.mockReset().mockResolvedValue(null);
});

describe('isKnownClient', () => {
  it.each([
    { label: 'chat verificado', conversation: { stage: 'start', clienteVerificado: true } },
    { label: 'en su flujo de cliente', conversation: { stage: 'CLIENTE:MENU', clienteVerificado: false } },
    { label: 'en su renovación', conversation: { stage: 'RENOVACION:MONTO', clienteVerificado: false } }
  ])('$label → cliente, sin consultar la BD', async ({ conversation }) => {
    expect(await isKnownClient({ waId: WAID, conversation })).toBe(true);
    expect([fakes.clienteExists.mock.calls, fakes.creditExists.mock.calls]).toStrictEqual([[], []]);
  });

  it('chat sin verificar con perfil del piloto → cliente', async () => {
    fakes.clienteExists.mockResolvedValue({ _id: 'x' });
    expect(await isKnownClient({ waId: WAID, conversation: UNVERIFIED })).toBe(true);
  });

  it('chat sin verificar, sin perfil, con un Credit con su teléfono (52 o 521) → cliente', async () => {
    fakes.creditExists.mockResolvedValue({ _id: 'x' });
    expect(await isKnownClient({ waId: WAID, conversation: UNVERIFIED })).toBe(true);
    expect(fakes.creditExists.mock.calls).toStrictEqual([[{ waId: { $in: [WAID, '5215512345678'] } }]]);
  });

  it('nada de eso → no es cliente', async () => {
    expect(await isKnownClient({ waId: WAID, conversation: UNVERIFIED })).toBe(false);
  });
});
