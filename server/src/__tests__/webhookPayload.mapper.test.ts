// Tests puros de mappers/webhookPayload.mapper.ts (spec-06 E1b): lectura del body del webhook de Meta, sin mocks.
// El recorrido HTTP completo ya está fijado en webhookController.test.ts y app.webhook.test.ts; aquí cada regla se
// prueba sobre la función pura (§13). Reglas (caracterización E1b, rarezas aprobadas por WD que se conservan):
// - GET: válido solo con hub.mode exactamente "subscribe" y hub.verify_token no vacío e igual al configurado; un
//   parámetro repetido llega como lista y nunca coincide.
// - Estatus: de TODAS las entradas y cambios, en orden; id y status como texto ("" si faltan); statuses como texto
//   se recorre letra por letra (rareza).
// - Mensajes (spec-07, cambio aprobado por WD 2026-12-03): TODOS los de todas las entradas, cambios y messages[], como
//   lista (vacía si no hay); cada uno con el phone_number_id de SU cambio; ordenados por la hora de Meta (timestamp) y,
//   a igual hora, por su posición en el envío. Sin remitente (from) se descarta (rareza 2, WD spec-06); sin id se
//   descarta (decisión WD spec-07). "Bordes del mensaje" (WD spec-07): hora como número entero → se acepta; hora
//   ausente o ilegible → se ignora; id vacío → se ignora. waId normalizado (521 + 10 dígitos → 52 + 10).
// - Bordes del payload (WD, spec-06 "apruebo, háganlo" + "Precisiones"): (a) statuses que no es lista ni texto (p. ej.
//   { length: 1 }) → se ignoran; (b) from, id y phone_number_id numéricos → se convierten a texto (el mensaje se encola
//   y el id sigue siendo la llave contra duplicados); (c) entry/changes/messages como objeto con clave "0" → se ignoran.
// - Token del GET: texto no vacío comparado en tiempo constante (utils/secretCompare): otro largo o un número → no.
import { describe, expect, it } from 'vitest';
import { isSubscriptionRequestValid, readInboundEnvelopes, readStatusUpdates } from '../mappers/webhookPayload.mapper.js';
import { FROM_META, METADATA, OTHER_FROM_META, OTHER_WAID, PHONE_NUMBER_ID, REFERRAL_TEXT_MSG, TEXT_MSG, WAID } from './helpers/webhookFixtures.js';

/** Token configurado en VERIFY_TOKEN (ficticio). */
const VERIFY_TOKEN = 'token-de-prueba';

describe('isSubscriptionRequestValid', () => {
  it('modo "subscribe" y el token configurado → válido', () => {
    expect(isSubscriptionRequestValid({ mode: 'subscribe', token: VERIFY_TOKEN, verifyToken: VERIFY_TOKEN })).toBe(true);
  });

  it.each<[string, unknown, unknown]>([
    ['sin modo', undefined, VERIFY_TOKEN],
    ['modo en mayúsculas', 'SUBSCRIBE', VERIFY_TOKEN],
    ['sin token', 'subscribe', undefined],
    ['token vacío', 'subscribe', ''],
    ['token en otro caso', 'subscribe', VERIFY_TOKEN.toUpperCase()],
    ['token repetido (lista)', 'subscribe', [VERIFY_TOKEN, VERIFY_TOKEN]],
    ['modo repetido (lista)', ['subscribe', 'subscribe'], VERIFY_TOKEN],
    ['token de otro largo (prefijo del correcto)', 'subscribe', 'token'],
    ['token correcto con un carácter extra', 'subscribe', `${VERIFY_TOKEN}x`],
    ['token que no es texto (número)', 'subscribe', 123]
  ])('%s → no válido', (_label, mode, token) => {
    expect(isSubscriptionRequestValid({ mode, token, verifyToken: VERIFY_TOKEN })).toBe(false);
  });

  it('token configurado vacío: ni el token vacío entra', () => {
    expect(isSubscriptionRequestValid({ mode: 'subscribe', token: '', verifyToken: '' })).toBe(false);
  });
});

describe('readStatusUpdates', () => {
  // spec-40 (cambio declarado): cada estatus lleva su error de Meta (`null` si no trae).
  it('estatus de todas las entradas y cambios, en orden, como { wamid, status, error }', () => {
    const body = {
      entry: [
        { changes: [{ value: { statuses: [{ id: 'wamid.OUT-1', status: 'sent' }] } }, { value: { statuses: [{ id: 'wamid.OUT-2', status: 'delivered' }] } }] },
        { changes: [{ value: { statuses: [{ id: 'wamid.OUT-3', status: 'read' }] } }] }
      ]
    };
    expect(readStatusUpdates({ body })).toStrictEqual([
      { wamid: 'wamid.OUT-1', status: 'sent', error: null },
      { wamid: 'wamid.OUT-2', status: 'delivered', error: null },
      { wamid: 'wamid.OUT-3', status: 'read', error: null }
    ]);
  });

  // spec-40 (Parte B 1 (b)): un "failed" trae `errors[]`; se guarda el primero (code, title y error_data.details),
  // validado con Zod (§17). Con otra forma no se lee a medias: error null.
  it('failed con errors → el primero: code, título y detalle', () => {
    const errors = [
      { code: 131026, title: 'Message undeliverable', message: 'Message undeliverable', error_data: { details: 'Receiver is incapable of receiving this message' } },
      { code: 131000, title: 'Something went wrong' }
    ];
    const body = { entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.OUT-1', status: 'failed', errors }] } }] }] };
    expect(readStatusUpdates({ body })).toStrictEqual([{
      wamid: 'wamid.OUT-1', status: 'failed', error: { code: 131026, title: 'Message undeliverable', details: 'Receiver is incapable of receiving this message' }
    }]);
  });

  it.each([
    { label: 'sin error_data', errors: [{ code: 131049, title: 'Ecosystem engagement' }], expected: { code: 131049, title: 'Ecosystem engagement', details: null } },
    { label: 'code como texto', errors: [{ code: '131026', title: 'x' }], expected: null },
    { label: 'sin title', errors: [{ code: 131026 }], expected: null },
    { label: 'errors vacío', errors: [], expected: null },
    { label: 'errors que no es lista', errors: { code: 131026, title: 'x' }, expected: null }
  ])('failed con errors $label → error $expected', ({ errors, expected }) => {
    const body = { entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.OUT-1', status: 'failed', errors }] } }] }] };
    expect(readStatusUpdates({ body })).toStrictEqual([{ wamid: 'wamid.OUT-1', status: 'failed', error: expected }]);
  });

  it('estatus sin id ni status → textos vacíos', () => {
    expect(readStatusUpdates({ body: { entry: [{ changes: [{ value: { statuses: [{}] } }] }] } })).toStrictEqual([{ wamid: '', status: '', error: null }]);
  });

  it('statuses como texto "ab" → un estatus vacío por letra (rareza)', () => {
    expect(readStatusUpdates({ body: { entry: [{ changes: [{ value: { statuses: 'ab' } }] }] } })).toStrictEqual([
      { wamid: '', status: '', error: null },
      { wamid: '', status: '', error: null }
    ]);
  });

  it('statuses que no es lista ni texto ({ length: 1 }) → se ignora (borde (a), WD)', () => {
    expect(readStatusUpdates({ body: { entry: [{ changes: [{ value: { statuses: { length: 1 } } }] }] } })).toStrictEqual([]);
  });

  it('entry o changes como objeto con clave "0" → sus estatus se ignoran (borde (c), WD)', () => {
    const statuses = [{ id: 'wamid.OUT-1', status: 'read' }];
    expect(readStatusUpdates({ body: { entry: { 0: { changes: [{ value: { statuses } }] } } } })).toStrictEqual([]);
    expect(readStatusUpdates({ body: { entry: [{ changes: { 0: { value: { statuses } } } }] } })).toStrictEqual([]);
  });

  it.each([null, undefined, 'texto', {}, { entry: [] }, { entry: [{}] }, { entry: [{ changes: [{ value: { statuses: [] } }] }] }])(
    'body %j sin estatus → ninguno, sin lanzar',
    (body) => {
      expect(readStatusUpdates({ body })).toStrictEqual([]);
    }
  );
});

// spec-07: la salida pasó de un sobre (o null) a una lista (vacía si no hay mensajes). Precisión (a) del Arquitecto: la
// forma cambia en todos los casos; los valores de cada caso no cambian.
describe('readInboundEnvelopes', () => {
  it('mensaje con metadata → waId normalizado, messageId, el mensaje completo y phone_number_id', () => {
    const body = { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG] } }] }] };
    expect(readInboundEnvelopes({ body })).toStrictEqual([{ waId: WAID, messageId: 'wamid.IN-1', msg: TEXT_MSG, phoneNumberId: PHONE_NUMBER_ID }]);
  });

  // spec-14 (línea base): un mensaje que viene de un anuncio trae `referral`; hoy nadie lo lee y viaja completo en `msg`.
  it('mensaje con referral (anuncio) → el mismo sobre, con el mensaje completo y su referral', () => {
    const body = { entry: [{ changes: [{ value: { metadata: METADATA, messages: [REFERRAL_TEXT_MSG] } }] }] };
    expect(readInboundEnvelopes({ body })).toStrictEqual([
      { waId: WAID, messageId: 'wamid.IN-1', msg: REFERRAL_TEXT_MSG, phoneNumberId: PHONE_NUMBER_ID }
    ]);
  });

  // Precisión (b) del Arquitecto: el antiguo caso "sin id ni metadata" se separa; lo de metadata no cambia.
  it('sin metadata → phoneNumberId undefined', () => {
    expect(readInboundEnvelopes({ body: { entry: [{ changes: [{ value: { messages: [TEXT_MSG] } }] }] } }))
      .toStrictEqual([{ waId: WAID, messageId: 'wamid.IN-1', msg: TEXT_MSG, phoneNumberId: undefined }]);
  });

  it('from, id y phone_number_id numéricos → se convierten a texto (borde (b) y precisión de from, WD)', () => {
    const msg = { ...TEXT_MSG, from: 5215512345678, id: 123 };
    const body = { entry: [{ changes: [{ value: { metadata: { phone_number_id: 100200300400500 }, messages: [msg] } }] }] };
    expect(readInboundEnvelopes({ body })).toStrictEqual([{ waId: WAID, messageId: '123', msg, phoneNumberId: PHONE_NUMBER_ID }]);
  });

  it('dos mensajes en el mismo cambio → los dos, en orden (spec-07: antes solo el primero, rareza corregida)', () => {
    const second = { ...TEXT_MSG, id: 'wamid.IN-2' };
    const envelopes = readInboundEnvelopes({ body: { entry: [{ changes: [{ value: { metadata: METADATA, messages: [TEXT_MSG, second] } }] }] } });
    expect(envelopes).toStrictEqual([
      { waId: WAID, messageId: 'wamid.IN-1', msg: TEXT_MSG, phoneNumberId: PHONE_NUMBER_ID },
      { waId: WAID, messageId: 'wamid.IN-2', msg: second, phoneNumberId: PHONE_NUMBER_ID }
    ]);
  });

  it.each([
    ['mensaje en el 2º cambio', { entry: [{ changes: [{ value: { statuses: [] } }, { value: { messages: [TEXT_MSG] } }] }] }],
    ['mensaje en la 2ª entrada', { entry: [{ changes: [{ value: {} }] }, { changes: [{ value: { messages: [TEXT_MSG] } }] }] }]
  ])('%s → sí se lee (spec-07: antes null, rareza corregida)', (_label, body) => {
    expect(readInboundEnvelopes({ body })).toStrictEqual([{ waId: WAID, messageId: 'wamid.IN-1', msg: TEXT_MSG, phoneNumberId: undefined }]);
  });

  it('varias entradas y cambios → todos, cada uno con el phone_number_id de SU cambio', () => {
    const second = { ...TEXT_MSG, id: 'wamid.IN-2' };
    const third = { ...TEXT_MSG, from: OTHER_FROM_META, id: 'wamid.IN-3' };
    const body = {
      entry: [
        { changes: [{ value: { metadata: { phone_number_id: 'numero-A' }, messages: [TEXT_MSG] } }, { value: { metadata: { phone_number_id: 'numero-B' }, messages: [second] } }] },
        { changes: [{ value: { metadata: { phone_number_id: 'numero-C' }, messages: [third] } }] }
      ]
    };
    expect(readInboundEnvelopes({ body })).toStrictEqual([
      { waId: WAID, messageId: 'wamid.IN-1', msg: TEXT_MSG, phoneNumberId: 'numero-A' },
      { waId: WAID, messageId: 'wamid.IN-2', msg: second, phoneNumberId: 'numero-B' },
      { waId: OTHER_WAID, messageId: 'wamid.IN-3', msg: third, phoneNumberId: 'numero-C' }
    ]);
  });

  it('se ordenan por la hora de Meta (timestamp), aunque lleguen en otro orden en el envío', () => {
    const late = { ...TEXT_MSG, id: 'wamid.TARDE', timestamp: '1764700030' };
    const early = { ...TEXT_MSG, id: 'wamid.TEMPRANO', timestamp: '1764700010' };
    const middle = { ...TEXT_MSG, from: OTHER_FROM_META, id: 'wamid.MEDIO', timestamp: '1764700020' };
    const body = {
      entry: [
        { changes: [{ value: { messages: [late] } }] },
        { changes: [{ value: { messages: [middle, early] } }] }
      ]
    };
    expect(readInboundEnvelopes({ body }).map((envelope) => envelope.messageId)).toStrictEqual(['wamid.TEMPRANO', 'wamid.MEDIO', 'wamid.TARDE']);
  });

  it('a igual hora → conservan su posición en el envío', () => {
    const first = { ...TEXT_MSG, id: 'wamid.Z', timestamp: '1764700010' };
    const second = { ...TEXT_MSG, from: OTHER_FROM_META, id: 'wamid.A', timestamp: '1764700010' };
    const third = { ...TEXT_MSG, id: 'wamid.M', timestamp: '1764700010' };
    const body = { entry: [{ changes: [{ value: { messages: [first, second] } }, { value: { messages: [third] } }] }] };
    expect(readInboundEnvelopes({ body }).map((envelope) => envelope.messageId)).toStrictEqual(['wamid.Z', 'wamid.A', 'wamid.M']);
  });

  it('sin id → se descarta y los demás del envío sí entran (decisión WD spec-07: antes se leía con messageId undefined)', () => {
    const { id: omittedId, ...withoutId } = TEXT_MSG;
    expect(omittedId).toBe('wamid.IN-1');
    const second = { ...TEXT_MSG, id: 'wamid.IN-2' };
    expect(readInboundEnvelopes({ body: { entry: [{ changes: [{ value: { messages: [withoutId] } }] }] } })).toStrictEqual([]);
    expect(readInboundEnvelopes({ body: { entry: [{ changes: [{ value: { messages: [withoutId, second] } }] }] } }))
      .toStrictEqual([{ waId: WAID, messageId: 'wamid.IN-2', msg: second, phoneNumberId: undefined }]);
  });

  // "Bordes del mensaje" (WD spec-07): lo que Meta siempre manda y falta → se ignora; número en vez de texto → se convierte.
  it('hora como número entero → se acepta y ordena junto con las de texto (borde 1)', () => {
    const numeric = { ...TEXT_MSG, id: 'wamid.NUMERO', timestamp: 1764700030 };
    const text = { ...TEXT_MSG, id: 'wamid.TEXTO', timestamp: '1764700010' };
    expect(readInboundEnvelopes({ body: { entry: [{ changes: [{ value: { messages: [numeric, text] } }] }] } }).map((envelope) => envelope.messageId))
      .toStrictEqual(['wamid.TEXTO', 'wamid.NUMERO']);
  });

  it.each<[string, unknown]>([
    ['ausente', undefined],
    ['texto que no es número ("abc")', 'abc'],
    ['número negativo (-5)', -5],
    ['texto negativo ("-5")', '-5'],
    ['número con decimales (1764700010.5)', 1764700010.5],
    ['texto vacío', '']
  ])('hora %s → el mensaje se ignora y los demás del envío sí entran (borde 2)', (_label, timestamp) => {
    const unreadable = { ...TEXT_MSG, id: 'wamid.SIN-HORA', timestamp };
    const second = { ...TEXT_MSG, id: 'wamid.IN-2' };
    expect(readInboundEnvelopes({ body: { entry: [{ changes: [{ value: { messages: [unreadable, second] } }] }] } }))
      .toStrictEqual([{ waId: WAID, messageId: 'wamid.IN-2', msg: second, phoneNumberId: undefined }]);
  });

  it('id vacío ("") → se ignora como sin id (borde 3; antes se leía con messageId "")', () => {
    const second = { ...TEXT_MSG, id: 'wamid.IN-2' };
    expect(readInboundEnvelopes({ body: { entry: [{ changes: [{ value: { messages: [{ ...TEXT_MSG, id: '' }, second] } }] }] } }))
      .toStrictEqual([{ waId: WAID, messageId: 'wamid.IN-2', msg: second, phoneNumberId: undefined }]);
  });

  it('sin remitente → se descarta y los demás del envío sí entran (rareza 2, WD)', () => {
    const { from: omittedFrom, ...withoutFrom } = TEXT_MSG;
    expect(omittedFrom).toBe(FROM_META);
    const second = { ...TEXT_MSG, id: 'wamid.IN-2' };
    expect(readInboundEnvelopes({ body: { entry: [{ changes: [{ value: { messages: [withoutFrom, second] } }] }] } }))
      .toStrictEqual([{ waId: WAID, messageId: 'wamid.IN-2', msg: second, phoneNumberId: undefined }]);
  });

  it.each([
    ['mensaje sin remitente (rareza)', { entry: [{ changes: [{ value: { messages: [{ id: 'wamid.IN-1', type: 'text' }] } }] }] }],
    ['messages vacío', { entry: [{ changes: [{ value: { messages: [] } }] }] }],
    ['solo estatus', { entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.OUT-1', status: 'read' }] } }] }] }],
    ['body vacío', {}],
    ['body null', null],
    ['entry como objeto con clave "0" (borde (c))', { entry: { 0: { changes: [{ value: { messages: [TEXT_MSG] } }] } } }],
    ['changes como objeto con clave "0" (borde (c))', { entry: [{ changes: { 0: { value: { messages: [TEXT_MSG] } } } }] }],
    ['messages como objeto con clave "0" (borde (c))', { entry: [{ changes: [{ value: { messages: { 0: TEXT_MSG } } }] }] }],
    ['from que no es texto ni número (objeto)', { entry: [{ changes: [{ value: { messages: [{ ...TEXT_MSG, from: {} }] } }] }] }]
  ])('%s → lista vacía', (_label, body) => {
    expect(readInboundEnvelopes({ body })).toStrictEqual([]);
  });
});
