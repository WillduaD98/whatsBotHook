// El limitador de intentos (spec-48, utils/rateLimiter.ts), puro: cada regla con su ventana, su máximo y su propio
// tope de llaves. Cada caso importa el módulo de nuevo (contadores vacíos). Esperados literales desde el spec y las
// decisiones del Arquitecto:
// - spec-49: el bot atiende 20 mensajes por minuto por número (el 52 y el 521 cuentan juntos);
// - login 20 por minuto por IP y 5 por usuario; panel 30 WhatsApps, 60 clics y 15 mensajes a mano por minuto por
//   usuario; doble clic 1 cada 10 s; 3 plantillas por cliente por hora; la carga del CSV 5 por minuto;
// - pasado el máximo → no pasa, con los segundos que faltan (hacia arriba, al menos 1); al vencer, vuelve a contar;
// - las reglas no comparten contador (antes el chat y el CSV compartían la llave por IP);
// - el contador no crece sin fin: con la regla llena, solo una llave NUEVA de esa regla no pasa (una ventana de espera);
// - la llave de plantillas es el WhatsApp normalizado: el 52 y el 521 cuentan juntos;
// - spec-49 (cambio declarado): el rechazo dice si es el PRIMERO de la ventana (`firstDenied`, para que el aviso del bot
//   salga una sola vez); los siguientes de la misma ventana y el rechazo por regla llena no lo son.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as RateLimiterModule from '../utils/rateLimiter.js';

const T0 = Date.parse('2026-12-10T18:00:00.000Z');
const ALLOWED = { allowed: true };
let limiter: typeof RateLimiterModule;

beforeEach(async () => {
  vi.resetModules();
  limiter = await import('../utils/rateLimiter.js');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('cada regla: el máximo en su ventana y el siguiente no pasa', () => {
  it.each([
    ['LOGIN_IP', 20, 60],
    ['LOGIN_USER', 5, 60],
    ['PANEL_WHATSAPP', 30, 60],
    ['PANEL_CLICKS', 60, 60],
    ['PANEL_CHAT_TEXT', 15, 60],
    ['DOUBLE_CLICK', 1, 10],
    ['CLIENT_TEMPLATES', 3, 3600],
    ['CREDITS_UPLOAD', 5, 60],
    ['BOT_INBOUND', 20, 60]
  ] as const)('%s: %i pasan; el siguiente, en el mismo instante → no pasa y espera %i s', (rule, max, windowSeconds) => {
    const outcomes = Array.from({ length: max + 1 }, () => limiter.consumeRateLimit({ rule, key: 'usuario-a', now: T0 }));
    expect(outcomes.slice(0, max)).toStrictEqual(Array.from({ length: max }, () => ALLOWED));
    expect(outcomes[max]).toStrictEqual({ allowed: false, retryAfterSeconds: windowSeconds, firstDenied: true });
  });
});

describe('el primer rechazo de la ventana (spec-49)', () => {
  it('el 21º, 22º y 23º del mismo instante → solo el 21º es el primero', () => {
    const outcomes = Array.from({ length: 23 }, () => limiter.consumeRateLimit({ rule: 'LOGIN_IP', key: 'ip', now: T0 }));
    expect(outcomes.slice(20)).toStrictEqual([
      { allowed: false, retryAfterSeconds: 60, firstDenied: true },
      { allowed: false, retryAfterSeconds: 60, firstDenied: false },
      { allowed: false, retryAfterSeconds: 60, firstDenied: false }
    ]);
  });

  it('en la ventana siguiente, pasado otra vez el máximo → vuelve a ser el primero', () => {
    for (let attempt = 0; attempt < 7; attempt += 1) limiter.consumeRateLimit({ rule: 'LOGIN_USER', key: 'admin', now: T0 });
    const next = Array.from({ length: 6 }, () => limiter.consumeRateLimit({ rule: 'LOGIN_USER', key: 'admin', now: T0 + 60_000 }));
    expect(next[5]).toStrictEqual({ allowed: false, retryAfterSeconds: 60, firstDenied: true });
  });
});

describe('la espera y el fin de la ventana', () => {
  it('el 31º WhatsApp a los 15 s de abrir la ventana → espera 45 s', () => {
    for (let sent = 0; sent < 30; sent += 1) limiter.consumeRateLimit({ rule: 'PANEL_WHATSAPP', key: 'u', now: T0 });
    expect(limiter.consumeRateLimit({ rule: 'PANEL_WHATSAPP', key: 'u', now: T0 + 15_000 })).toStrictEqual({ allowed: false, retryAfterSeconds: 45, firstDenied: true });
  });

  it('doble clic a los 9.5 s → espera 1 s (hacia arriba, nunca 0)', () => {
    limiter.consumeRateLimit({ rule: 'DOUBLE_CLICK', key: 'u', now: T0 });
    expect(limiter.consumeRateLimit({ rule: 'DOUBLE_CLICK', key: 'u', now: T0 + 9_500 })).toStrictEqual({ allowed: false, retryAfterSeconds: 1, firstDenied: true });
  });

  it('doble clic a los 3 s → espera 7 s; a los 10 s exactos ya pasa', () => {
    limiter.consumeRateLimit({ rule: 'DOUBLE_CLICK', key: 'u', now: T0 });
    expect(limiter.consumeRateLimit({ rule: 'DOUBLE_CLICK', key: 'u', now: T0 + 3_000 })).toStrictEqual({ allowed: false, retryAfterSeconds: 7, firstDenied: true });
    expect(limiter.consumeRateLimit({ rule: 'DOUBLE_CLICK', key: 'u', now: T0 + 10_000 })).toStrictEqual({ allowed: true });
  });

  it('al vencer la ventana vuelve a contar desde 1: otros 5 logins del usuario pasan', () => {
    for (let attempt = 0; attempt < 6; attempt += 1) limiter.consumeRateLimit({ rule: 'LOGIN_USER', key: 'admin', now: T0 });
    const next = Array.from({ length: 6 }, () => limiter.consumeRateLimit({ rule: 'LOGIN_USER', key: 'admin', now: T0 + 60_000 }));
    expect(next.map((outcome) => outcome.allowed)).toStrictEqual([true, true, true, true, true, false]);
  });
});

describe('las reglas y las llaves no comparten contador', () => {
  it('la misma llave (IP) en el chat y en la carga del CSV cuenta aparte', () => {
    for (let upload = 0; upload < 5; upload += 1) limiter.consumeRateLimit({ rule: 'CREDITS_UPLOAD', key: '10.0.0.1', now: T0 });
    expect(limiter.consumeRateLimit({ rule: 'PANEL_CHAT_TEXT', key: '10.0.0.1', now: T0 })).toStrictEqual({ allowed: true });
  });

  it('otra llave de la misma regla cuenta aparte', () => {
    for (let attempt = 0; attempt < 6; attempt += 1) limiter.consumeRateLimit({ rule: 'LOGIN_USER', key: 'admin', now: T0 });
    expect(limiter.consumeRateLimit({ rule: 'LOGIN_USER', key: 'otro', now: T0 })).toStrictEqual({ allowed: true });
  });
});

describe('el contador no crece sin fin (tope de llaves por regla)', () => {
  it('con los 1000 usuarios de clics llenos: uno nuevo → no pasa (60 s); uno que ya estaba sigue; otra regla no se entera', () => {
    for (let user = 0; user < 1000; user += 1) limiter.consumeRateLimit({ rule: 'PANEL_CLICKS', key: `u${user}`, now: T0 });
    expect(limiter.consumeRateLimit({ rule: 'PANEL_CLICKS', key: 'nuevo', now: T0 })).toStrictEqual({ allowed: false, retryAfterSeconds: 60, firstDenied: false });
    expect(limiter.consumeRateLimit({ rule: 'PANEL_CLICKS', key: 'u0', now: T0 })).toStrictEqual({ allowed: true });
    expect(limiter.consumeRateLimit({ rule: 'PANEL_WHATSAPP', key: 'nuevo', now: T0 })).toStrictEqual({ allowed: true });
  });

  it('vencida la ventana, los viejos se limpian y el nuevo pasa', () => {
    for (let user = 0; user < 1000; user += 1) limiter.consumeRateLimit({ rule: 'PANEL_CLICKS', key: `u${user}`, now: T0 });
    expect(limiter.consumeRateLimit({ rule: 'PANEL_CLICKS', key: 'nuevo', now: T0 + 60_000 })).toStrictEqual({ allowed: true });
  });
});

describe('plantillas por cliente: el WhatsApp normalizado', () => {
  it('el 52 y el 521 son la misma llave', () => {
    expect(limiter.clientTemplateKey({ waId: '5215512345678' })).toBe(limiter.clientTemplateKey({ waId: '525512345678' }));
  });

  it('2 plantillas con el 521 y 1 con el 52 → la 4ª (con cualquiera) no pasa', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
    const outcomes = ['5215512345678', '5215512345678', '525512345678', '525512345678'].map((waId) => limiter.consumeClientTemplate({ waId }));
    expect(outcomes).toStrictEqual([{ allowed: true }, { allowed: true }, { allowed: true }, { allowed: false, retryAfterSeconds: 3600, firstDenied: true }]);
  });
});

describe('mensajes al bot por número (spec-49 M5): el WhatsApp normalizado', () => {
  it('10 con el 521 y 10 con el 52 pasan; el 21 (con cualquiera) es el primer rechazo; a los 60 s vuelve a pasar', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
    const waIds = [...Array<string>(10).fill('5215512345678'), ...Array<string>(10).fill('525512345678')];
    expect(waIds.map((waId) => limiter.consumeBotInbound({ waId }).allowed)).toStrictEqual(Array<boolean>(20).fill(true));
    expect(limiter.consumeBotInbound({ waId: '5215512345678' })).toStrictEqual({ allowed: false, retryAfterSeconds: 60, firstDenied: true });
    expect(limiter.consumeBotInbound({ waId: '525598765432' })).toStrictEqual({ allowed: true });
    vi.setSystemTime(T0 + 60_000);
    expect(limiter.consumeBotInbound({ waId: '525512345678' })).toStrictEqual({ allowed: true });
  });
});
