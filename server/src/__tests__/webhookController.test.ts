// Caracterización de handleWebhookPost (controllers/webhookController.ts) ANTES de reescribirlo (spec-06 E1b): fija el
// comportamiento ACTUAL del POST /webhook, por HTTP sobre express() en puerto efímero. La firma de Meta y el GET están
// en app.webhook.test.ts; aquí el handler se monta directo, sin verifyMetaSignature (no es la pieza bajo prueba).
// Se aísla solo la frontera: la cola en BD (WebhookEvent.create), el worker (scheduleProcessing) y la actualización
// de estatus en BD (updateMessageStatusByWamid). normalizeTo es real. Proyecto vitest "webhook": frontera falsa en
// setup/webhookIntake.setup.ts, servidor en helpers/webhookControllerHarness.ts. Los envíos con varios mensajes
// (spec-07) están en webhookController.batch.test.ts.
// Comportamiento actual que se fija (ningún esperado sale de correr el código: cada uno es una regla o una rareza):
// - Estatus de entrega (`statuses`): de TODAS las entradas y cambios, uno por uno, con id y status como texto (spec-40: y su error de Meta, o null)
//   ("" si faltan). Si uno falla, se sigue con los demás y la respuesta no cambia.
// - Mensajes (spec-07, cambio aprobado por WD 2026-12-03): TODOS los de todas las entradas, cambios y messages[] se
//   encolan uno por uno, ordenados por la hora de Meta. waId normalizado (521 + 10 dígitos → 52 + 10), messageId y el
//   phone_number_id de su cambio van a la cola; se agenda al worker UNA vez por teléfono con algo nuevo y se responde
//   200 sin esperar el procesamiento. Sin id → no se encola (decisión WD spec-07).
// - Llave duplicada (11000, mismo messageId ya encolado = reintento de Meta) → se salta ese y se sigue. Otra falla al
//   encolar → se detiene, se agenda lo ya encolado y 500 (Meta reintenta; lo ya encolado choca con la llave). Sin
//   mensaje → 200. Los errores (estatus o encolado) van al log sin teléfono (§18, §22).
// - Tras la reescritura (spec-06 E1b) el handler ya no tiene el try/catch general que tragaba cualquier excepción con
//   200: un error inesperado lo atrapa el envoltorio asyncHandler de la ruta y responde 500 (su test va con él).
// - Bordes del payload aprobados por WD (spec-06 "Bordes del payload" + "Precisiones"): (a) statuses que no es lista
//   ni texto → se ignora y el mensaje SÍ se encola; (b) from, id y phone_number_id numéricos → texto, y un reintento
//   con el mismo id numérico choca con la llave (duplicado); (c) entry/changes/messages como objeto {"0": …} → se
//   ignoran (200 sin encolar).
import { describe, expect, it } from 'vitest';
import { loggedErrors } from './helpers/loggedLines.js';
import { postWebhook } from './helpers/webhookControllerHarness.js';
import { FROM_META, METADATA, PHONE_NUMBER_ID, REFERRAL_TEXT_MSG, TEXT_MSG, WAID } from './helpers/webhookFixtures.js';
import { webhookBoundary as boundary } from './helpers/webhookIntakeMocks.js';

describe('mensaje entrante → se encola y se responde 200', () => {
  it('encola waId normalizado, messageId y phone_number_id; agenda al worker con el waId', async () => {
    const result = await postWebhook({ body: { object: 'whatsapp_business_account', entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG] } }] }] } });

    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent).toHaveBeenCalledTimes(1);
    expect(boundary.createEvent).toHaveBeenCalledWith({ waId: WAID, messageId: 'wamid.IN-1', payload: { msg: TEXT_MSG, phoneNumberId: PHONE_NUMBER_ID } });
    expect(boundary.scheduleProcessing).toHaveBeenCalledTimes(1);
    expect(boundary.scheduleProcessing).toHaveBeenCalledWith(WAID);
    expect(boundary.updateMessageStatusByWamid).not.toHaveBeenCalled();
  });

  it.each([
    ['52 + 10 dígitos (ya normalizado)', '525512345678', '525512345678'],
    ['otro país', '14155550123', '14155550123'],
    ['521 pero no de 13 dígitos', '52155123456789', '52155123456789']
  ])('remitente %s → waId %j', async (_label, from, waId) => {
    await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [{ ...TEXT_MSG, from }] } }] }] } });
    expect(boundary.createEvent).toHaveBeenCalledWith(expect.objectContaining({ waId }));
    expect(boundary.scheduleProcessing).toHaveBeenCalledWith(waId);
  });

  // spec-14 (línea base): el referral de un anuncio no cambia nada; se encola dentro del mensaje, tal como llegó.
  it('mensaje con referral (anuncio) → se encola igual, con el mensaje completo y su referral', async () => {
    const result = await postWebhook({ body: { object: 'whatsapp_business_account', entry: [{ changes: [{ value: { metadata: METADATA, messages: [REFERRAL_TEXT_MSG] } }] }] } });

    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent.mock.calls).toStrictEqual([
      [{ waId: WAID, messageId: 'wamid.IN-1', payload: { msg: REFERRAL_TEXT_MSG, phoneNumberId: PHONE_NUMBER_ID } }]
    ]);
    expect(boundary.scheduleProcessing.mock.calls).toStrictEqual([[WAID]]);
  });

  it('responde sin esperar el procesamiento del worker', async () => {
    boundary.scheduleProcessing.mockImplementation(() => new Promise(() => undefined));
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG] } }] }] } });
    expect(result.status).toBe(200);
  });

  // Esperado cambiado (decisión WD spec-07): antes se encolaba con messageId undefined, sin llave de idempotencia.
  it('mensaje sin id → 200 sin encolar ni agendar (Meta siempre manda id; uno sin id puede ser un ataque)', async () => {
    const { id: omittedId, ...withoutId } = TEXT_MSG;
    expect(omittedId).toBe("wamid.IN-1");
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [withoutId] } }] }] } });
    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent).not.toHaveBeenCalled();
    expect(boundary.scheduleProcessing).not.toHaveBeenCalled();
  });

  it('sin metadata → se encola con phoneNumberId undefined', async () => {
    await postWebhook({ body: { entry: [{ changes: [{ value: { messages: [TEXT_MSG] } }] }] } });
    expect(boundary.createEvent).toHaveBeenCalledWith({ waId: WAID, messageId: 'wamid.IN-1', payload: { msg: TEXT_MSG, phoneNumberId: undefined } });
  });

  it('el mensaje se guarda completo, tal como llegó (botón, imagen…)', async () => {
    // Con hora, como lo manda Meta: desde spec-07 un mensaje sin hora se ignora ("Bordes del mensaje", borde 2).
    const imageMsg = { from: FROM_META, id: 'wamid.IN-IMG', timestamp: '1764700000', type: 'image', image: { id: 'media-1', mime_type: 'image/jpeg', caption: 'mi pago' } };
    await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [imageMsg] } }] }] } });
    expect(boundary.createEvent).toHaveBeenCalledWith({ waId: WAID, messageId: 'wamid.IN-IMG', payload: { msg: imageMsg, phoneNumberId: PHONE_NUMBER_ID } });
  });
});

describe('idempotencia: el mismo messageId ya encolado', () => {
  it('llave duplicada (11000, reintento de Meta) → 200 sin agendar al worker', async () => {
    boundary.createEvent.mockRejectedValue(Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }));
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG] } }] }] } });
    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.scheduleProcessing).not.toHaveBeenCalled();
  });

  it('el mismo payload dos veces: la 2ª choca con la llave → ambas 200, una sola vez al worker', async () => {
    boundary.createEvent.mockResolvedValueOnce({}).mockRejectedValueOnce(Object.assign(new Error('E11000'), { code: 11000 }));
    const body = { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG] } }] }] };
    expect((await postWebhook({ body })).status).toBe(200);
    expect((await postWebhook({ body })).status).toBe(200);
    expect(boundary.createEvent).toHaveBeenCalledTimes(2);
    expect(boundary.scheduleProcessing).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Mongo caído', new Error('connection refused')],
    ['código de otra falla de Mongo', Object.assign(new Error('write conflict'), { code: 112 })],
    ['code 11000 como texto (no es el número)', Object.assign(new Error('raro'), { code: '11000' })]
  ])('otra falla al encolar (%s) → 500 para que Meta reintente; sin agendar', async (_label, failure) => {
    boundary.createEvent.mockRejectedValue(failure);
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG] } }] }] } });
    expect(result).toEqual({ status: 500, text: 'Internal Server Error' });
    expect(boundary.scheduleProcessing).not.toHaveBeenCalled();
  });

  it('la falla al encolar queda en el log de errores, sin el teléfono del cliente (§18, §22)', async () => {
    boundary.createEvent.mockRejectedValue(new Error('connection refused'));
    await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG] } }] }] } });
    const logged = loggedErrors();
    expect(logged.map((line) => line.message)).toEqual(['No se pudo encolar el mensaje entrante; Meta reintentará']);
    expect(JSON.stringify(logged)).not.toContain('5512345678');
  });
});

describe('estatus de entrega (statuses)', () => {
  it('cada estatus actualiza su mensaje saliente (id, status); sin mensaje → 200 sin encolar', async () => {
    const statuses = [
      { id: 'wamid.OUT-1', status: 'delivered', recipient_id: FROM_META },
      { id: 'wamid.OUT-2', status: 'read', recipient_id: FROM_META }
    ];
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, statuses } }] }] } });

    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.updateMessageStatusByWamid.mock.calls).toEqual([
      [{ wamid: 'wamid.OUT-1', status: 'delivered', error: null }],
      [{ wamid: 'wamid.OUT-2', status: 'read', error: null }]
    ]);
    expect(boundary.createEvent).not.toHaveBeenCalled();
  });

  it('si falla la actualización de uno, se sigue con los demás y responde 200', async () => {
    boundary.updateMessageStatusByWamid.mockRejectedValueOnce(new Error('Mongo caído')).mockResolvedValueOnce(undefined);
    const statuses = [{ id: 'wamid.OUT-1', status: 'sent' }, { id: 'wamid.OUT-2', status: 'failed' }];
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { statuses } }] }] } });
    expect(result.status).toBe(200);
    expect(boundary.updateMessageStatusByWamid).toHaveBeenCalledTimes(2);
    expect(boundary.updateMessageStatusByWamid).toHaveBeenLastCalledWith({ wamid: 'wamid.OUT-2', status: 'failed', error: null });
  });

  it('el estatus que falla queda en el log de errores con su estatus, sin wamid ni teléfono (§18, §22)', async () => {
    boundary.updateMessageStatusByWamid.mockRejectedValueOnce(new Error('Mongo caído'));
    const statuses = [{ id: 'wamid.OUT-1', status: 'sent', recipient_id: FROM_META }];
    await postWebhook({ body: { entry: [{ changes: [{ value: { statuses } }] }] } });
    const logged = loggedErrors();
    expect(logged.map((line) => [line.message, line.status])).toEqual([['No se pudo actualizar el estatus de un mensaje saliente', 'sent']]);
    expect(JSON.stringify(logged)).not.toContain('wamid.OUT-1');
    expect(JSON.stringify(logged)).not.toContain('5512345678');
  });

  it('estatus sin id ni status → se actualiza con textos vacíos ("", "")', async () => {
    await postWebhook({ body: { entry: [{ changes: [{ value: { statuses: [{}] } }] }] } });
    expect(boundary.updateMessageStatusByWamid).toHaveBeenCalledWith({ wamid: '', status: '', error: null });
  });

  it('estatus de TODAS las entradas y cambios, en orden', async () => {
    const body = {
      entry: [
        { changes: [{ value: { statuses: [{ id: 'wamid.A', status: 'sent' }] } }, { value: { statuses: [{ id: 'wamid.B', status: 'delivered' }] } }] },
        { changes: [{ value: { statuses: [{ id: 'wamid.C', status: 'read' }] } }] }
      ]
    };
    await postWebhook({ body });
    expect(boundary.updateMessageStatusByWamid.mock.calls).toEqual([
      [{ wamid: 'wamid.A', status: 'sent', error: null }],
      [{ wamid: 'wamid.B', status: 'delivered', error: null }],
      [{ wamid: 'wamid.C', status: 'read', error: null }]
    ]);
  });

  it('estatus y mensaje en el mismo cambio → primero los estatus, luego se encola el mensaje', async () => {
    const body = { entry: [{ changes: [{ value: { metadata: METADATA, statuses: [{ id: 'wamid.OUT-1', status: 'read' }], messages: [TEXT_MSG] } }] }] };
    const result = await postWebhook({ body });
    expect(result.status).toBe(200);
    expect(boundary.updateMessageStatusByWamid).toHaveBeenCalledWith({ wamid: 'wamid.OUT-1', status: 'read', error: null });
    expect(boundary.createEvent).toHaveBeenCalledTimes(1);
    expect(boundary.updateMessageStatusByWamid.mock.invocationCallOrder[0]).toBeLessThan(boundary.createEvent.mock.invocationCallOrder[0]);
  });

  it('statuses vacío → no actualiza nada', async () => {
    await postWebhook({ body: { entry: [{ changes: [{ value: { statuses: [] } }] }] } });
    expect(boundary.updateMessageStatusByWamid).not.toHaveBeenCalled();
  });

  it('statuses como texto "ab" → recorre cada letra como un estatus vacío ("", "") (rareza: no se valida que sea lista)', async () => {
    await postWebhook({ body: { entry: [{ changes: [{ value: { statuses: 'ab' } }] }] } });
    expect(boundary.updateMessageStatusByWamid.mock.calls).toEqual([
      [{ wamid: '', status: '', error: null }],
      [{ wamid: '', status: '', error: null }]
    ]);
  });
});

describe('bordes del payload aprobados por WD (spec-06)', () => {
  it('statuses { length: 1 } (ni lista ni texto) → se ignora y el mensaje del mismo cambio SÍ se encola (borde (a))', async () => {
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, statuses: { length: 1 }, messages: [TEXT_MSG] } }] }] } });
    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.updateMessageStatusByWamid).not.toHaveBeenCalled();
    expect(boundary.createEvent).toHaveBeenCalledTimes(1);
    expect(boundary.scheduleProcessing).toHaveBeenCalledWith(WAID);
  });

  it('from, id y phone_number_id numéricos → se encolan como texto (borde (b) y precisión de from)', async () => {
    const msg = { ...TEXT_MSG, from: 5215512345678, id: 123 };
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: { phone_number_id: 100200300400500 }, messages: [msg] } }] }] } });
    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent).toHaveBeenCalledWith({ waId: WAID, messageId: '123', payload: { msg, phoneNumberId: PHONE_NUMBER_ID } });
    expect(boundary.scheduleProcessing).toHaveBeenCalledWith(WAID);
  });

  it('reintento de Meta con el mismo id numérico → la 2ª choca con la llave (11000): ambas 200, una sola vez al worker', async () => {
    boundary.createEvent.mockResolvedValueOnce({}).mockRejectedValueOnce(Object.assign(new Error('E11000'), { code: 11000 }));
    const body = { entry: [{ changes: [{ value: { metadata: METADATA, messages: [{ ...TEXT_MSG, id: 123 }] } }] }] };
    expect((await postWebhook({ body })).status).toBe(200);
    expect((await postWebhook({ body })).status).toBe(200);
    expect(boundary.createEvent.mock.calls.map(([event]) => event.messageId)).toEqual(['123', '123']);
    expect(boundary.scheduleProcessing).toHaveBeenCalledTimes(1);
  });
});

describe('payloads raros o incompletos', () => {
  it.each([
    ['body vacío', {}],
    ['entry no es lista', { entry: 'x' }],
    ['entry vacío', { entry: [] }],
    ['changes no es lista', { entry: [{ changes: {} }] }],
    ['value ausente', { entry: [{ changes: [{}] }] }],
    ['messages vacío', { entry: [{ changes: [{ value: { metadata: METADATA, messages: [] } }] }] }],
    ['messages no es lista', { entry: [{ changes: [{ value: { metadata: METADATA, messages: {} } }] }] }]
  ])('%s → 200 sin encolar ni actualizar', async (_label, body) => {
    const result = await postWebhook({ body });
    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent).not.toHaveBeenCalled();
    expect(boundary.scheduleProcessing).not.toHaveBeenCalled();
    expect(boundary.updateMessageStatusByWamid).not.toHaveBeenCalled();
  });

  it('mensaje sin remitente (from) → 200 sin encolar (rareza 2: se queda así por decisión de WD)', async () => {
    const { from: omittedFrom, ...withoutFrom } = TEXT_MSG;
    expect(omittedFrom).toBe(FROM_META);
    const result = await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [withoutFrom] } }] }] } });
    expect(result).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent).not.toHaveBeenCalled();
  });

  it.each([
    ['entry', { entry: { 0: { changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG] } }] } } }],
    ['changes', { entry: [{ changes: { 0: { value: { metadata: METADATA, messages: [TEXT_MSG] } } } }] }],
    ['messages', { entry: [{ changes: [{ value: { metadata: METADATA, messages: { 0: TEXT_MSG } } }] }] }]
  ])('%s como objeto con clave "0" en vez de lista → 200 sin encolar (borde (c), WD)', async (_label, body) => {
    expect(await postWebhook({ body })).toEqual({ status: 200, text: 'OK' });
    expect(boundary.createEvent).not.toHaveBeenCalled();
  });

  // Esperado cambiado (spec-07, rareza "solo se encola el primero" corregida): antes solo entraba wamid.IN-1.
  it('dos mensajes en el mismo cambio → se encolan los dos, en orden', async () => {
    const second = { ...TEXT_MSG, id: 'wamid.IN-2', text: { body: 'segundo' } };
    await postWebhook({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG, second] } }] }] } });
    expect(boundary.createEvent.mock.calls).toEqual([
      [{ waId: WAID, messageId: 'wamid.IN-1', payload: { msg: TEXT_MSG, phoneNumberId: PHONE_NUMBER_ID } }],
      [{ waId: WAID, messageId: 'wamid.IN-2', payload: { msg: second, phoneNumberId: PHONE_NUMBER_ID } }]
    ]);
  });

  // Esperado cambiado (spec-07, misma rareza): antes ninguno se encolaba porque no estaban en entry[0].changes[0].
  it('mensajes en un cambio o entrada que no es el primero → se encolan, y los estatus se siguen aplicando', async () => {
    const body = {
      entry: [
        { changes: [{ value: { statuses: [{ id: 'wamid.OUT-1', status: 'sent' }] } }, { value: { metadata: METADATA, messages: [TEXT_MSG] } }] },
        { changes: [{ value: { metadata: METADATA, messages: [{ ...TEXT_MSG, id: 'wamid.IN-2' }] } }] }
      ]
    };
    const result = await postWebhook({ body });
    expect(result.status).toBe(200);
    expect(boundary.createEvent.mock.calls.map(([event]) => event.messageId)).toEqual(['wamid.IN-1', 'wamid.IN-2']);
    expect(boundary.updateMessageStatusByWamid).toHaveBeenCalledWith({ wamid: 'wamid.OUT-1', status: 'sent', error: null });
  });
});

