// Piezas puras de los eventos del Embudo a Meta (mappers/metaEvents.mapper.ts, spec-17 C1), sin BD ni red. Esperados
// desde spec-17:
// - "Tabla aprobada" y C1 punto 3: el evento sale al ENTRAR a SOLICITUD_COMPLETA. "Inventario C1" (2): la migración no
//   encola; (4): el bot colocando directo en SOLICITUD_COMPLETA sí cuenta como entrar.
// - "Precisiones": `event_id` = `dedupeKey` = `{leadId}:LeadSubmitted`.
// - "Lo que dice Meta" y "Inventario C1" (7): el cuerpo exacto, `event_time` en segundos Unix redondeado hacia abajo,
//   sin teléfono, nombre ni `custom_data`.
// - C1 punto 4: más de 7 días → no se manda (vence); 2xx → SENT; 4xx de datos → FAILED sin reintento; 5xx, 429 o red →
//   reintento con backoff hasta el máximo y luego FAILED; la respuesta se valida con Zod (§17); `lastErrorCode` es solo
//   el código de Meta.
// - "Inventario C1" (6): 5 intentos; esperas de 1, 2, 4 y 8 min, y luego FAILED. Límites literales (§4).
// - C1b punto 2: `fbtrace_id` se lee de la respuesta (éxito o error; en red no hay). Punto 3, tabla de explicaciones y
//   "C1b: precisiones" y "C1b: textos corregidos": `HTTP_5xx` / `HTTP_4xx` con su texto y un número desconocido, sin
//   número en la explicación (el renglón del panel pone "(código N)").
//   Punto 4 y "decisiones C1b" (1): la ficha lleva `{ eventName, status, at, attempts, maxAttempts, errorCode,
//   errorMeaning }`, `at` = `sentAt` si se mandó, si no `updatedAt`; sin ctwaClid ni fbtraceId.
// - spec-29 parte 2 (WD 2026-12-09: "si, apruebo las dos") y "Aclaraciones para Tests": se lee además `error_subcode`
//   (número) y el detalle de Meta = "<error_user_title>: <error_user_msg>"; con uno solo, ese; sin ninguno, el
//   `message`; sin nada, null. Se recorta con truncateText a 300 code points + "…". Un `error_subcode` que no es número
//   hace que el schema no pase: HTTP_<estado>, sin subcódigo ni detalle (§17, falla ruidosa). Esto cambia "nunca el
//   mensaje crudo" de spec-17 solo para la ficha. La ficha lleva `errorSubcode` y `errorDetail`.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  buildMetaEventBody,
  classifyMetaSend,
  isExpiredMetaEvent,
  isLeadSubmittedEntry,
  metaErrorMeaning,
  nextBackoffAt,
  readMetaError,
  retryOrFail,
  toDedupeKey,
  toMetaEventDto
} from '../mappers/metaEvents.mapper.js';
import { META_ERROR_DETAIL_MAX_LENGTH } from '../shared/limits.constants.js';

const LEAD_ID = '64b7f0c2a1b2c3d4e5f60101';
const NOW = new Date('2026-12-08T12:00:00.000Z');
const CHANGE = { leadId: new Types.ObjectId(LEAD_ID), waId: '525512345678', lostReason: undefined, at: NOW };
const MINUTE = 60_000;

describe('isLeadSubmittedEntry · qué cambio de etapa dispara LeadSubmitted', () => {
  it.each([
    ['el bot la mueve de CALIFICANDO', { from: 'CALIFICANDO' as const, actor: { kind: 'BOT' as const } }],
    ['el panel la mueve de NUEVO', { from: 'NUEVO' as const, actor: { kind: 'PANEL' as const, username: 'ana' } }],
    ['el bot la coloca directo (primera colocación, sin etapa anterior)', { from: undefined, actor: { kind: 'BOT' as const } }]
  ])('%s a SOLICITUD_COMPLETA → sí', (_label, change) => {
    expect(isLeadSubmittedEntry({ ...CHANGE, ...change, to: 'SOLICITUD_COMPLETA' })).toBe(true);
  });

  it.each([
    ['a otra etapa', { from: 'CALIFICANDO' as const, to: 'CITA_AGENDADA' as const, actor: { kind: 'BOT' as const } }],
    ['la migración la coloca en SOLICITUD_COMPLETA', { from: undefined, to: 'SOLICITUD_COMPLETA' as const, actor: { kind: 'MIGRACION' as const } }],
    ['ya estaba en SOLICITUD_COMPLETA (no es entrar)', { from: 'SOLICITUD_COMPLETA' as const, to: 'SOLICITUD_COMPLETA' as const, actor: { kind: 'BOT' as const } }]
  ])('%s → no', (_label, change) => {
    expect(isLeadSubmittedEntry({ ...CHANGE, ...change })).toBe(false);
  });
});

describe('toDedupeKey · una vez por persona y evento', () => {
  it('{leadId}:{eventName}', () => {
    expect(toDedupeKey({ leadId: new Types.ObjectId(LEAD_ID), eventName: 'LeadSubmitted' })).toBe(`${LEAD_ID}:LeadSubmitted`);
  });
});

describe('isExpiredMetaEvent · más de 7 días no se manda', () => {
  it.each([
    ['hace 8 días', new Date('2026-11-30T12:00:00.000Z'), true],
    ['hace 7 días y 1 ms', new Date('2026-12-01T11:59:59.999Z'), true],
    // spec-17 "Bordes fijados por Tests" (2): vencimiento estricto.
    ['hace exactamente 7 días', new Date('2026-12-01T12:00:00.000Z'), false],
    ['hace 6 días', new Date('2026-12-02T12:00:00.000Z'), false]
  ])('%s → %j', (_label, eventTime, expired) => {
    expect(isExpiredMetaEvent({ eventTime, now: NOW })).toBe(expired);
  });
});

describe('nextBackoffAt · esperas de 1, 2, 4 y 8 min', () => {
  it.each([[1, 1], [2, 2], [3, 4], [4, 8]])('tras el intento %j → %j min', (attempts, minutes) => {
    expect(nextBackoffAt({ attempts, now: NOW })).toStrictEqual(new Date(NOW.getTime() + minutes * MINUTE));
  });
});

describe('buildMetaEventBody · el cuerpo exacto', () => {
  it('un evento con event_time en segundos (hacia abajo), event_id = dedupeKey, el WABA y el ctwa_clid; nada más', () => {
    const event = {
      eventName: 'LeadSubmitted',
      eventTime: new Date('2026-12-08T11:59:59.999Z'),
      dedupeKey: `${LEAD_ID}:LeadSubmitted`,
      ctwaClid: 'ARAkLmN0'
    };
    expect(buildMetaEventBody({ event, wabaId: '456' })).toStrictEqual({
      data: [{
        event_name: 'LeadSubmitted',
        event_time: 1_796_731_199,
        event_id: `${LEAD_ID}:LeadSubmitted`,
        action_source: 'business_messaging',
        messaging_channel: 'whatsapp',
        user_data: { whatsapp_business_account_id: '456', ctwa_clid: 'ARAkLmN0' }
      }]
    });
  });
});

/** Lo que se lee de una respuesta sin error legible de Meta: el código HTTP, sin rastreo, subcódigo ni detalle. */
const HTTP_400_ONLY = { errorCode: 'HTTP_400', fbtraceId: null, errorSubcode: null, errorDetail: null };

describe('readMetaError · código, rastreo, subcódigo y detalle de Meta (spec-29)', () => {
  it.each([
    // spec-29 (cambio declarado): el `message` ya sale como detalle cuando no vienen los textos para el usuario.
    [{ error: { code: 100, message: 'Invalid parameter', fbtrace_id: 'TRACE1', error_data: { details: 'event_time' } } },
      { errorCode: '100', fbtraceId: 'TRACE1', errorSubcode: null, errorDetail: 'Invalid parameter' }],
    [{ error: { code: 190 } }, { errorCode: '190', fbtraceId: null, errorSubcode: null, errorDetail: null }],
    [{ error: { message: 'sin código' } }, { errorCode: 'HTTP_400', fbtraceId: null, errorSubcode: null, errorDetail: 'sin código' }],
    [{ error: { code: 'texto' } }, HTTP_400_ONLY],
    ['<html>', HTTP_400_ONLY],
    [null, HTTP_400_ONLY]
  ])('body %j → %j', (body, read) => {
    expect(readMetaError({ status: 400, body })).toStrictEqual(read);
  });

  it.each([
    ['título y mensaje para el usuario → "<título>: <mensaje>"', { error_user_title: 'Parámetro inválido', error_user_msg: 'El dataset no es de esta cuenta.' },
      'Parámetro inválido: El dataset no es de esta cuenta.'],
    ['solo el título → el título', { error_user_title: 'Parámetro inválido' }, 'Parámetro inválido'],
    ['solo el mensaje para el usuario → ese mensaje', { error_user_msg: 'El dataset no es de esta cuenta.' }, 'El dataset no es de esta cuenta.']
  ])('%s (los textos para el usuario ganan al `message`)', (_label, userTexts, errorDetail) => {
    const body = { error: { code: 100, error_subcode: 2804003, message: 'Invalid parameter', ...userTexts } };
    expect(readMetaError({ status: 400, body })).toStrictEqual({ errorCode: '100', fbtraceId: null, errorSubcode: 2804003, errorDetail });
  });

  // spec-29 aclaración (d): vacío o en blanco cuenta como que no vino; se usa recortado.
  it.each([
    { label: 'título en blanco + mensaje → solo el mensaje', texts: { error_user_title: '  ', error_user_msg: 'X' }, errorDetail: 'X' },
    { label: 'textos con espacios a las orillas → recortados', texts: { error_user_title: ' Título ', error_user_msg: ' Mensaje ' }, errorDetail: 'Título: Mensaje' },
    { label: 'textos para el usuario vacíos → el message recortado', texts: { error_user_title: '', error_user_msg: ' ', message: ' Invalid ' }, errorDetail: 'Invalid' },
    { label: 'todo en blanco → null', texts: { error_user_title: ' ', error_user_msg: '', message: '   ' }, errorDetail: null }
  ])('$label', ({ texts, errorDetail }) => {
    expect(readMetaError({ status: 400, body: { error: { code: 100, ...texts } } }).errorDetail).toBe(errorDetail);
  });

  it('error_subcode como texto → el schema no pasa: HTTP_400, sin subcódigo ni detalle', () => {
    const body = { error: { code: 100, error_subcode: '2804003', error_user_msg: 'algo' } };
    expect(readMetaError({ status: 400, body })).toStrictEqual(HTTP_400_ONLY);
  });

  it.each([
    ['300 caracteres → igual', 'a'.repeat(META_ERROR_DETAIL_MAX_LENGTH), 'a'.repeat(300)],
    ['301 caracteres → los primeros 300 + "…"', 'a'.repeat(META_ERROR_DETAIL_MAX_LENGTH + 1), `${'a'.repeat(300)}…`],
    ['301 emojis → 300 emojis completos + "…" (cuenta por code points)', '📍'.repeat(META_ERROR_DETAIL_MAX_LENGTH + 1), `${'📍'.repeat(300)}…`]
  ])('detalle de %s', (_label, message, errorDetail) => {
    expect(readMetaError({ status: 400, body: { error: { code: 100, message } } }).errorDetail).toBe(errorDetail);
  });
});

describe('metaErrorMeaning · la explicación en español (tabla de C1b)', () => {
  it.each([
    ['190', 'El token no es válido o expiró'],
    ['100', 'Meta rechazó un dato del evento (parámetro inválido)'],
    ['10', 'Al token le falta un permiso'],
    ['200', 'Al token le falta un permiso'],
    ['250', 'Al token le falta un permiso'],
    ['299', 'Al token le falta un permiso'],
    ['4', 'Demasiadas peticiones a Meta; se reintenta solo'],
    ['17', 'Demasiadas peticiones a Meta; se reintenta solo'],
    ['32', 'Demasiadas peticiones a Meta; se reintenta solo'],
    ['613', 'Demasiadas peticiones a Meta; se reintenta solo'],
    ['NETWORK', 'Meta no respondió (red o tiempo de espera)'],
    ['INVALID_RESPONSE', 'Meta respondió algo inesperado o no recibió el evento'],
    ['HTTP_503', 'Meta tuvo una falla de su lado; se reintenta solo'],
    ['HTTP_500', 'Meta tuvo una falla de su lado; se reintenta solo'],
    ['HTTP_400', 'Meta rechazó la petición'],
    ['HTTP_429', 'Meta rechazó la petición'],
    ['199', 'Error de Meta sin explicación conocida'],
    ['300', 'Error de Meta sin explicación conocida'],
    ['9', 'Error de Meta sin explicación conocida']
  ])('%j → %j', (errorCode, meaning) => {
    expect(metaErrorMeaning({ errorCode })).toBe(meaning);
  });
});

describe('toMetaEventDto · el renglón de la ficha', () => {
  const UPDATED = new Date('2026-12-08T10:00:00.000Z');
  const SENT_AT = new Date('2026-12-08T10:42:00.000Z');

  it('enviado → at = sentAt; sin error (C1b punto 5: el error de un intento anterior ya se limpió)', () => {
    const event = {
      eventName: 'LeadSubmitted', status: 'SENT' as const, attempts: 2, lastErrorCode: null, lastErrorSubcode: null, lastErrorDetail: null, sentAt: SENT_AT, updatedAt: UPDATED
    };
    expect(toMetaEventDto({ event })).toStrictEqual({
      eventName: 'LeadSubmitted', status: 'SENT', at: '2026-12-08T10:42:00.000Z', attempts: 2, maxAttempts: 5, errorCode: null, errorMeaning: null,
      errorSubcode: null, errorDetail: null
    });
  });

  it.each([
    ['FAILED', '190', 5, 'El token no es válido o expiró'],
    ['PENDING', 'HTTP_503', 2, 'Meta tuvo una falla de su lado; se reintenta solo']
  ] as const)('%s con código %j → at = updatedAt; el código tal cual y su explicación', (status, errorCode, attempts, errorMeaning) => {
    const event = { eventName: 'LeadSubmitted', status, attempts, lastErrorCode: errorCode, lastErrorSubcode: null, lastErrorDetail: null, updatedAt: UPDATED };
    expect(toMetaEventDto({ event })).toStrictEqual({
      eventName: 'LeadSubmitted', status, at: '2026-12-08T10:00:00.000Z', attempts, maxAttempts: 5, errorCode, errorMeaning, errorSubcode: null, errorDetail: null
    });
  });

  it('rechazado con subcódigo y detalle de Meta (spec-29) → los dos tal cual en la ficha', () => {
    const event = {
      eventName: 'LeadSubmitted', status: 'FAILED' as const, attempts: 1, lastErrorCode: '100', lastErrorSubcode: 2804003,
      lastErrorDetail: 'Parámetro inválido: El dataset no es de esta cuenta.', updatedAt: UPDATED
    };
    expect(toMetaEventDto({ event })).toStrictEqual({
      eventName: 'LeadSubmitted', status: 'FAILED', at: '2026-12-08T10:00:00.000Z', attempts: 1, maxAttempts: 5, errorCode: '100',
      errorMeaning: 'Meta rechazó un dato del evento (parámetro inválido)', errorSubcode: 2804003, errorDetail: 'Parámetro inválido: El dataset no es de esta cuenta.'
    });
  });


  it.each(['PENDING', 'EXPIRED'] as const)('%s sin código → errorCode y errorMeaning null', (status) => {
    const event = { eventName: 'LeadSubmitted', status, attempts: 0, lastErrorCode: null, lastErrorSubcode: null, lastErrorDetail: null, updatedAt: UPDATED };
    expect(toMetaEventDto({ event })).toMatchObject({ status, attempts: 0, errorCode: null, errorMeaning: null, errorSubcode: null, errorDetail: null });
  });
});

describe('retryOrFail · reintento con backoff o FAILED', () => {
  it.each([[1, 1], [4, 8]])('intento %j de 5 → PENDING, siguiente en %j min', (attempts, minutes) => {
    expect(retryOrFail({ errorCode: 'HTTP_503', fbtraceId: null, errorSubcode: null, errorDetail: null, attempts, now: NOW })).toStrictEqual({
      status: 'PENDING', errorCode: 'HTTP_503', fbtraceId: null, errorSubcode: null, errorDetail: null, nextAttemptAt: new Date(NOW.getTime() + minutes * MINUTE)
    });
  });

  it('intento 5 de 5 → FAILED con su código, subcódigo y detalle (spec-29)', () => {
    expect(retryOrFail({ errorCode: '2', fbtraceId: 'T', errorSubcode: 99, errorDetail: 'Servicio no disponible', attempts: 5, now: NOW })).toStrictEqual({
      status: 'FAILED', errorCode: '2', fbtraceId: 'T', errorSubcode: 99, errorDetail: 'Servicio no disponible'
    });
  });
});

describe('classifyMetaSend · qué hacer con la respuesta', () => {
  it.each([200, 201])('%j con events_received ≥ 1 → SENT con su fbtrace_id', (status) => {
    expect(classifyMetaSend({ result: { kind: 'http', status, body: { events_received: 1, fbtrace_id: 'x' } }, attempts: 1, now: NOW })).toStrictEqual({ status: 'SENT', fbtraceId: 'x' });
  });

  it('2xx sin fbtrace_id → SENT con fbtraceId null', () => {
    expect(classifyMetaSend({ result: { kind: 'http', status: 200, body: { events_received: 1 } }, attempts: 1, now: NOW })).toStrictEqual({ status: 'SENT', fbtraceId: null });
  });

  it.each([
    {
      status: 400, body: { error: { code: 100, fbtrace_id: 'T4', error_subcode: 2804003, error_user_msg: 'Dataset de otra cuenta' } },
      read: { errorCode: '100', fbtraceId: 'T4', errorSubcode: 2804003, errorDetail: 'Dataset de otra cuenta' }
    },
    { status: 403, body: {}, read: { errorCode: 'HTTP_403', fbtraceId: null, errorSubcode: null, errorDetail: null } },
    { status: 404, body: null, read: { errorCode: 'HTTP_404', fbtraceId: null, errorSubcode: null, errorDetail: null } }
  ])('$status (datos que Meta no acepta) → FAILED sin reintento, aunque queden intentos', ({ status, body, read }) => {
    expect(classifyMetaSend({ result: { kind: 'http', status, body }, attempts: 1, now: NOW })).toStrictEqual({ status: 'FAILED', ...read });
  });

  it.each([
    [429, { error: { code: 4 } }, '4'],
    [500, null, 'HTTP_500'],
    [503, {}, 'HTTP_503']
  ])('%j → PENDING con backoff (intento 2 → 2 min)', (status, body, errorCode) => {
    expect(classifyMetaSend({ result: { kind: 'http', status, body }, attempts: 2, now: NOW })).toStrictEqual({
      status: 'PENDING', errorCode, fbtraceId: null, errorSubcode: null, errorDetail: null, nextAttemptAt: new Date(NOW.getTime() + 2 * MINUTE)
    });
  });

  it('5xx en el último intento → FAILED', () => {
    expect(classifyMetaSend({ result: { kind: 'http', status: 502, body: null }, attempts: 5, now: NOW })).toStrictEqual({
      status: 'FAILED', errorCode: 'HTTP_502', fbtraceId: null, errorSubcode: null, errorDetail: null
    });
  });

  // spec-17 "Bordes fijados por Tests" (1): el código de red es "NETWORK"; un 2xx que no tiene la forma de Meta o que
  // no recibió el evento (`events_received: 0`) es FAILED con "INVALID_RESPONSE".
  it('red caída o timeout → PENDING con código NETWORK y sin rastreo (no hubo respuesta)', () => {
    expect(classifyMetaSend({ result: { kind: 'network' }, attempts: 1, now: NOW })).toStrictEqual({
      status: 'PENDING', errorCode: 'NETWORK', fbtraceId: null, errorSubcode: null, errorDetail: null, nextAttemptAt: new Date(NOW.getTime() + MINUTE)
    });
  });

  it.each([
    [{ events_received: 0, fbtrace_id: 'T0' }, 'T0'],
    [{ ok: true }, null],
    ['texto', null],
    [null, null]
  ])('2xx con body %j → FAILED INVALID_RESPONSE (con el fbtrace_id si vino)', (body, fbtraceId) => {
    expect(classifyMetaSend({ result: { kind: 'http', status: 200, body }, attempts: 1, now: NOW })).toStrictEqual({
      status: 'FAILED', errorCode: 'INVALID_RESPONSE', fbtraceId, errorSubcode: null, errorDetail: null
    });
  });
});
