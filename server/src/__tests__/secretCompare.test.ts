// Tests puros de utils/secretCompare.ts (spec-06 E1b, "Precisiones"): la comparación de secretos en tiempo constante
// que comparten la firma HMAC del webhook y la verificación del token del GET. Regla: true solo si los dos textos son
// exactamente iguales; cualquier diferencia (un carácter, mayúsculas, largo distinto) → false, sin lanzar nunca
// (crypto.timingSafeEqual lanza con largos distintos: la función no debe heredarlo).
import { describe, expect, it } from 'vitest';
import { timingSafeEqualText } from '../utils/secretCompare.js';

const TOKEN = 'token-de-verificacion-123';

describe('timingSafeEqualText', () => {
  it.each([
    ['iguales', TOKEN],
    ['iguales con acentos y emoji', 'contraseña-✓-🔐'],
    ['ambos vacíos', '']
  ])('%s → true', (_label, text) => {
    expect(timingSafeEqualText({ received: text, expected: text })).toBe(true);
  });

  it.each([
    ['mismo largo, último carácter distinto', 'token-de-verificacion-124'],
    ['otra mayúscula/minúscula', TOKEN.toUpperCase()],
    ['más corto (prefijo del correcto)', 'token-de'],
    ['más largo (correcto + extra)', `${TOKEN}0`],
    ['con espacio al final', `${TOKEN} `],
    ['vacío', '']
  ])('%s → false, sin lanzar', (_label, received) => {
    expect(timingSafeEqualText({ received, expected: TOKEN })).toBe(false);
  });

  it('esperado vacío y recibido no vacío → false', () => {
    expect(timingSafeEqualText({ received: TOKEN, expected: '' })).toBe(false);
  });
});
