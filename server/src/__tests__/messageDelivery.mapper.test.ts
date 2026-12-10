// El error de entrega de un mensaje (spec-40, mappers/messageDelivery.mapper.ts, puro). Esperados desde el spec
// (Parte B 1 y 2, "Decisiones con el inventario de Tests" 2, punto 9 y punto 10): el code tal cual; el título y el
// detalle de Meta recortados a 300 caracteres (tope literal, punto 10) con "…"; un detalle vacío o que no vino → null.
// Al enviar: el título es `error_user_title` o, si no vino, `message`; un body sin `error.code` no es un rechazo (null).
import { describe, expect, it } from 'vitest';
import { toMessageDeliveryError, toMetaSendRejection } from '../mappers/messageDelivery.mapper.js';
import { MESSAGE_DELIVERY_ERROR_TEXT_MAX_LENGTH } from '../shared/limits.constants.js';

const AT_LIMIT = 'a'.repeat(MESSAGE_DELIVERY_ERROR_TEXT_MAX_LENGTH);
const OVER_LIMIT = `${AT_LIMIT}b`;

describe('toMessageDeliveryError · lo que se guarda', () => {
  it('code tal cual; título y detalle de hasta 300 caracteres, tal cual', () => {
    expect(toMessageDeliveryError({ code: 131026, title: AT_LIMIT, details: AT_LIMIT })).toStrictEqual({ code: 131026, title: AT_LIMIT, details: AT_LIMIT });
    expect(AT_LIMIT).toHaveLength(300);
  });

  it('de 301 → los primeros 300 y "…"', () => {
    expect(toMessageDeliveryError({ code: 131026, title: OVER_LIMIT, details: OVER_LIMIT })).toStrictEqual({ code: 131026, title: `${AT_LIMIT}…`, details: `${AT_LIMIT}…` });
  });

  it.each([{ label: 'vacío', details: '' }, { label: 'que no vino', details: undefined }])('detalle $label → null', ({ details }) => {
    expect(toMessageDeliveryError({ code: 131026, title: 'Message undeliverable', details })).toStrictEqual({
      code: 131026, title: 'Message undeliverable', details: null
    });
  });
});

describe('toMetaSendRejection · el rechazo de Graph al enviar', () => {
  it('con error_user_title → ese título; el detalle de error_data; el subcódigo aparte', () => {
    const response = { error: { code: 131026, message: 'Message undeliverable', error_user_title: 'No se pudo entregar', error_subcode: 2494010, error_data: { details: 'Receiver is incapable' } } };
    expect(toMetaSendRejection({ response })).toStrictEqual({
      deliveryError: { code: 131026, title: 'No se pudo entregar', details: 'Receiver is incapable' },
      subcode: 2494010
    });
  });

  it('sin error_user_title → el message de Graph; sin subcódigo → null', () => {
    expect(toMetaSendRejection({ response: { error: { code: 132001, message: 'Template name does not exist' } } })).toStrictEqual({
      deliveryError: { code: 132001, title: 'Template name does not exist', details: null },
      subcode: null
    });
  });

  it('sin error.code → null (no es un rechazo que se pueda mostrar)', () => {
    expect(toMetaSendRejection({ response: { error: { message: 'algo' } } })).toBeNull();
    expect(toMetaSendRejection({ response: {} })).toBeNull();
  });
});
