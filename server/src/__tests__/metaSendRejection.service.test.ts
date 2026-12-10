// El envío que registra el rechazo de Meta (services/metaSendRejection.service.ts sendRecordingRejection, spec-40 y
// spec-44). Se aísla solo el guardado en el chat (context.service saveOutgoingMessage); el envío es la función que se
// le pasa. Esperados desde el spec (spec-44, decisión del Arquitecto sobre la nota 2):
// - Meta acepta → SENT con su id;
// - Meta rechaza con el body de error de Graph (con code) → se guarda el mensaje "failed" con su error y REJECTED;
// - sin respuesta (timeout, red), con un body que no es de Graph o sin code → UNANSWERED con el mismo error, sin guardar;
// - si guardar el "failed" falla (BD), ese error sube: no se disfraza de "no contestó".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { metaRejectionWithBody, metaTimeout } from './helpers/metaRejection.js';

const fakes = vi.hoisted(() => ({ saveOutgoingMessage: vi.fn((_record: object) => Promise.resolve({})) }));
vi.mock('../services/context.service.js', () => ({ saveOutgoingMessage: fakes.saveOutgoingMessage }));

import { sendRecordingRejection } from '../services/metaSendRejection.service.js';

const RECORD = { waId: '525512345678', text: 'Hola' };
const GRAPH_ERROR = {
  code: 131047, message: 'Re-engagement message', error_user_title: 'Mensaje de reactivación', error_data: { details: 'More than 24 hours have passed' }
};

beforeEach(() => {
  fakes.saveOutgoingMessage.mockReset().mockResolvedValue({});
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendRecordingRejection', () => {
  it('Meta acepta → SENT con el id de Meta; no guarda nada aquí', async () => {
    expect(await sendRecordingRejection({ send: () => Promise.resolve('wamid.OK'), record: RECORD })).toStrictEqual({ kind: 'SENT', messageId: 'wamid.OK' });
    expect(fakes.saveOutgoingMessage).not.toHaveBeenCalled();
  });

  it('Meta rechaza con body de Graph → guarda el "failed" con su error y devuelve REJECTED', async () => {
    const outcome = await sendRecordingRejection({ send: () => Promise.reject(metaRejectionWithBody({ data: { error: GRAPH_ERROR } })), record: RECORD });
    const deliveryError = { code: 131047, title: 'Mensaje de reactivación', details: 'More than 24 hours have passed' };
    expect(outcome).toMatchObject({ kind: 'REJECTED', rejection: { deliveryError } });
    expect(fakes.saveOutgoingMessage.mock.calls).toStrictEqual([[{ ...RECORD, deliveryError }]]);
  });

  it.each([
    { label: 'sin respuesta (timeout)', error: metaTimeout() },
    { label: 'body que no es de Graph', error: metaRejectionWithBody({ data: { foo: 1 } }) },
    { label: 'body de Graph sin code', error: metaRejectionWithBody({ data: { error: { message: 'algo' } } }) },
    { label: 'un error que no es de axios', error: new Error('red') }
  ])('$label → UNANSWERED con el mismo error, sin guardar', async ({ error }) => {
    const outcome = await sendRecordingRejection({ send: () => Promise.reject(error), record: RECORD });
    expect(outcome).toStrictEqual({ kind: 'UNANSWERED', error });
    expect(fakes.saveOutgoingMessage).not.toHaveBeenCalled();
  });

  it('falla guardar el "failed" (BD) → ese error sube', async () => {
    const dbError = new Error('Mongo caído');
    fakes.saveOutgoingMessage.mockRejectedValue(dbError);
    const attempt = sendRecordingRejection({ send: () => Promise.reject(metaRejectionWithBody({ data: { error: GRAPH_ERROR } })), record: RECORD });
    await expect(attempt).rejects.toBe(dbError);
  });
});
