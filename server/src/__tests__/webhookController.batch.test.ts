// Envíos de Meta con varios mensajes (spec-07, aprobado por WD 2026-12-03) sobre handleWebhookPost, por HTTP. Reglas:
// se encolan TODOS (todas las entradas, cambios y messages[]) uno por uno, ordenados por la hora de Meta, cada uno con
// el phone_number_id de su cambio; el worker se agenda UNA vez por teléfono con algo nuevo, después de encolar. Un
// duplicado (11000) se salta y se sigue; otra falla detiene el envío (decisión WD 4): no se intentan los siguientes, se
// agenda lo ya encolado y se responde 500 para que Meta reintente. "Bordes del mensaje" (WD): id vacío u hora ilegible
// → ese mensaje se ignora. Frontera falsa en setup/webhookIntake.setup.ts; servidor en helpers/webhookControllerHarness.ts.
import { describe, expect, it } from 'vitest';
import { postWebhook } from './helpers/webhookControllerHarness.js';
import { METADATA, OTHER_FROM_META, OTHER_WAID, PHONE_NUMBER_ID, TEXT_MSG, WAID } from './helpers/webhookFixtures.js';
import { webhookBoundary as boundary } from './helpers/webhookIntakeMocks.js';

describe('envío con varios mensajes (spec-07)', () => {
  it('3 mensajes del mismo teléfono → 3 eventos en orden y se agenda al worker una sola vez', async () => {
    const second = { ...TEXT_MSG, id: 'wamid.IN-2', text: { body: 'quiero un crédito' } };
    const third = { ...TEXT_MSG, id: 'wamid.IN-3', type: 'image', image: { id: 'media-1', mime_type: 'image/jpeg' } };
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG, second, third] } }] }] } });
    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent.mock.calls).toEqual([
      [{ waId: WAID, messageId: 'wamid.IN-1', payload: { msg: TEXT_MSG, phoneNumberId: PHONE_NUMBER_ID } }],
      [{ waId: WAID, messageId: 'wamid.IN-2', payload: { msg: second, phoneNumberId: PHONE_NUMBER_ID } }],
      [{ waId: WAID, messageId: 'wamid.IN-3', payload: { msg: third, phoneNumberId: PHONE_NUMBER_ID } }]
    ]);
    expect(boundary.scheduleProcessing.mock.calls).toEqual([[WAID]]);
  });

  it('mensajes de 2 teléfonos → cada teléfono se agenda una vez, después de encolar todo el envío', async () => {
    const other = { ...TEXT_MSG, from: OTHER_FROM_META, id: 'wamid.OTRO-1' };
    const second = { ...TEXT_MSG, id: 'wamid.IN-2' };
    await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG, other, second] } }] }] } });
    expect(boundary.createEvent).toHaveBeenCalledTimes(3);
    expect(boundary.scheduleProcessing).toHaveBeenCalledTimes(2);
    expect(boundary.scheduleProcessing).toHaveBeenCalledWith(WAID);
    expect(boundary.scheduleProcessing).toHaveBeenCalledWith(OTHER_WAID);
    const lastEnqueue = Math.max(...boundary.createEvent.mock.invocationCallOrder);
    expect(Math.min(...boundary.scheduleProcessing.mock.invocationCallOrder)).toBeGreaterThan(lastEnqueue);
  });

  it('varias entradas y cambios → se encolan todos, cada uno con el phone_number_id de su cambio', async () => {
    const second = { ...TEXT_MSG, id: 'wamid.IN-2' };
    const third = { ...TEXT_MSG, id: 'wamid.IN-3' };
    const body = {
      entry: [
        { changes: [{ value: { metadata: { phone_number_id: 'numero-A' }, messages: [TEXT_MSG] } }, { value: { metadata: { phone_number_id: 'numero-B' }, messages: [second] } }] },
        { changes: [{ value: { metadata: { phone_number_id: 'numero-C' }, messages: [third] } }] }
      ]
    };
    await postWebhook({ body });
    expect(boundary.createEvent.mock.calls).toEqual([
      [{ waId: WAID, messageId: 'wamid.IN-1', payload: { msg: TEXT_MSG, phoneNumberId: 'numero-A' } }],
      [{ waId: WAID, messageId: 'wamid.IN-2', payload: { msg: second, phoneNumberId: 'numero-B' } }],
      [{ waId: WAID, messageId: 'wamid.IN-3', payload: { msg: third, phoneNumberId: 'numero-C' } }]
    ]);
    expect(boundary.scheduleProcessing.mock.calls).toEqual([[WAID]]);
  });

  it('se encolan en el orden de la hora de Meta, no en el del envío', async () => {
    const late = { ...TEXT_MSG, id: 'wamid.TARDE', timestamp: '1764700030' };
    const early = { ...TEXT_MSG, id: 'wamid.TEMPRANO', timestamp: '1764700010' };
    await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [late, early] } }] }] } });
    expect(boundary.createEvent.mock.calls.map(([event]) => event.messageId)).toEqual(['wamid.TEMPRANO', 'wamid.TARDE']);
  });

  it('id vacío ("") o hora ilegible → esos no se encolan y el resto sí (Bordes del mensaje 2 y 3, WD spec-07)', async () => {
    const emptyId = { ...TEXT_MSG, id: '' };
    const noTime = { ...TEXT_MSG, id: 'wamid.SIN-HORA', timestamp: 'abc' };
    const valid = { ...TEXT_MSG, id: 'wamid.IN-2' };
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [emptyId, noTime, valid] } }] }] } });
    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent.mock.calls).toEqual([[{ waId: WAID, messageId: 'wamid.IN-2', payload: { msg: valid, phoneNumberId: PHONE_NUMBER_ID } }]]);
    expect(boundary.scheduleProcessing.mock.calls).toEqual([[WAID]]);
  });

  it('un duplicado entre 3 (11000) → se salta y entran los otros 2; 200 y se agenda una vez', async () => {
    boundary.createEvent
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }))
      .mockResolvedValueOnce({});
    const second = { ...TEXT_MSG, id: 'wamid.IN-2' };
    const third = { ...TEXT_MSG, id: 'wamid.IN-3' };
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG, second, third] } }] }] } });
    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent.mock.calls.map(([event]) => event.messageId)).toEqual(['wamid.IN-1', 'wamid.IN-2', 'wamid.IN-3']);
    expect(boundary.scheduleProcessing.mock.calls).toEqual([[WAID]]);
  });

  it('un teléfono que solo trae duplicados no se agenda; el otro sí', async () => {
    boundary.createEvent
      .mockRejectedValueOnce(Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }))
      .mockResolvedValueOnce({});
    const other = { ...TEXT_MSG, from: OTHER_FROM_META, id: 'wamid.OTRO-1' };
    await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG, other] } }] }] } });
    expect(boundary.scheduleProcessing.mock.calls).toEqual([[OTHER_WAID]]);
  });

  it('falla a la mitad → se detiene (no intenta el 3º), agenda lo ya encolado y 500; el reintento de Meta mete solo lo que faltaba', async () => {
    const other = { ...TEXT_MSG, from: OTHER_FROM_META, id: 'wamid.OTRO-1' };
    const third = { ...TEXT_MSG, id: 'wamid.IN-3' };
    const body = { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG, other, third] } }] }] };
    boundary.createEvent.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('connection refused'));

    expect(await postWebhook({ body })).toEqual({ status: 500, text: 'Internal Server Error' });
    expect(boundary.createEvent.mock.calls.map(([event]) => event.messageId)).toEqual(['wamid.IN-1', 'wamid.OTRO-1']);
    expect(boundary.scheduleProcessing.mock.calls).toEqual([[WAID]]);

    boundary.createEvent.mockReset();
    boundary.scheduleProcessing.mockReset();
    boundary.createEvent
      .mockRejectedValueOnce(Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }))
      .mockResolvedValue({});

    expect(await postWebhook({ body })).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent.mock.calls.map(([event]) => event.messageId)).toEqual(['wamid.IN-1', 'wamid.OTRO-1', 'wamid.IN-3']);
    expect(boundary.scheduleProcessing).toHaveBeenCalledTimes(2);
    expect(boundary.scheduleProcessing).toHaveBeenCalledWith(OTHER_WAID);
    expect(boundary.scheduleProcessing).toHaveBeenCalledWith(WAID);
  });
});
