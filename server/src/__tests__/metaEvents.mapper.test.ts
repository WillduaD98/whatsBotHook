// Piezas puras de los eventos del Embudo a Meta (mappers/metaEvents.mapper.ts, spec-17 C1), sin BD ni red. Esperados
// desde spec-17:
// - "Tabla aprobada" y C1 punto 3: el evento sale al ENTRAR a SOLICITUD_COMPLETA. "Inventario C1" (2): la migración no
//   encola; (4): el bot colocando directo en SOLICITUD_COMPLETA sí cuenta como entrar.
// - "Precisiones": `event_id` = `dedupeKey` = `{leadId}:LeadSubmitted`.
// - "Lo que dice Meta" y "Inventario C1" (7): el cuerpo exacto, `event_time` en segundos Unix redondeado hacia abajo,
//   sin teléfono, nombre ni `custom_data`.
// - C1 punto 4: más de 7 días → no se manda (vence); 2xx → SENT; 4xx de datos → FAILED sin reintento; 5xx, 429 o red →
//   reintento con backoff hasta el máximo y luego FAILED; la respuesta se valida con Zod (§17); `lastErrorCode` es solo
//   el código de Meta, nunca el mensaje crudo.
// - "Inventario C1" (6): 5 intentos; esperas de 1, 2, 4 y 8 min, y luego FAILED. Límites literales (§4).
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  buildMetaEventBody,
  classifyMetaSend,
  isExpiredMetaEvent,
  isLeadSubmittedEntry,
  metaErrorCodeOf,
  nextBackoffAt,
  retryOrFail,
  toDedupeKey
} from '../mappers/metaEvents.mapper.js';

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

describe('metaErrorCodeOf · solo el código, nunca el mensaje', () => {
  it.each([
    [{ error: { code: 100, message: 'Invalid parameter', error_data: { details: 'event_time' } } }, '100'],
    [{ error: { message: 'sin código' } }, 'HTTP_400'],
    [{ error: { code: 'texto' } }, 'HTTP_400'],
    ['<html>', 'HTTP_400'],
    [null, 'HTTP_400']
  ])('body %j → %j', (body, code) => {
    expect(metaErrorCodeOf({ status: 400, body })).toBe(code);
  });
});

describe('retryOrFail · reintento con backoff o FAILED', () => {
  it.each([[1, 1], [4, 8]])('intento %j de 5 → PENDING, siguiente en %j min', (attempts, minutes) => {
    expect(retryOrFail({ errorCode: 'HTTP_503', attempts, now: NOW })).toStrictEqual({
      status: 'PENDING', errorCode: 'HTTP_503', nextAttemptAt: new Date(NOW.getTime() + minutes * MINUTE)
    });
  });

  it('intento 5 de 5 → FAILED con su código', () => {
    expect(retryOrFail({ errorCode: 'HTTP_503', attempts: 5, now: NOW })).toStrictEqual({ status: 'FAILED', errorCode: 'HTTP_503' });
  });
});

describe('classifyMetaSend · qué hacer con la respuesta', () => {
  it.each([200, 201])('%j con events_received ≥ 1 → SENT', (status) => {
    expect(classifyMetaSend({ result: { kind: 'http', status, body: { events_received: 1, fbtrace_id: 'x' } }, attempts: 1, now: NOW })).toStrictEqual({ status: 'SENT' });
  });

  it.each([
    [400, { error: { code: 100 } }, '100'],
    [403, {}, 'HTTP_403'],
    [404, null, 'HTTP_404']
  ])('%j (datos que Meta no acepta) → FAILED sin reintento, aunque queden intentos', (status, body, errorCode) => {
    expect(classifyMetaSend({ result: { kind: 'http', status, body }, attempts: 1, now: NOW })).toStrictEqual({ status: 'FAILED', errorCode });
  });

  it.each([
    [429, { error: { code: 4 } }, '4'],
    [500, null, 'HTTP_500'],
    [503, {}, 'HTTP_503']
  ])('%j → PENDING con backoff (intento 2 → 2 min)', (status, body, errorCode) => {
    expect(classifyMetaSend({ result: { kind: 'http', status, body }, attempts: 2, now: NOW })).toStrictEqual({
      status: 'PENDING', errorCode, nextAttemptAt: new Date(NOW.getTime() + 2 * MINUTE)
    });
  });

  it('5xx en el último intento → FAILED', () => {
    expect(classifyMetaSend({ result: { kind: 'http', status: 502, body: null }, attempts: 5, now: NOW })).toStrictEqual({ status: 'FAILED', errorCode: 'HTTP_502' });
  });

  // spec-17 "Bordes fijados por Tests" (1): el código de red es "NETWORK"; un 2xx que no tiene la forma de Meta o que
  // no recibió el evento (`events_received: 0`) es FAILED con "INVALID_RESPONSE".
  it('red caída o timeout → PENDING con código NETWORK', () => {
    expect(classifyMetaSend({ result: { kind: 'network' }, attempts: 1, now: NOW })).toStrictEqual({
      status: 'PENDING', errorCode: 'NETWORK', nextAttemptAt: new Date(NOW.getTime() + MINUTE)
    });
  });

  it.each([{ events_received: 0 }, { ok: true }, 'texto', null])('2xx con body %j → FAILED INVALID_RESPONSE', (body) => {
    expect(classifyMetaSend({ result: { kind: 'http', status: 200, body }, attempts: 1, now: NOW })).toStrictEqual({
      status: 'FAILED', errorCode: 'INVALID_RESPONSE'
    });
  });
});
