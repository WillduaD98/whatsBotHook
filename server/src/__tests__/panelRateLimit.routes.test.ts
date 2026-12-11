// Los topes de los botones del panel (spec-48 M4, la corrección de WD "el tope es de PLANTILLAS" y los bordes del
// Arquitecto), por HTTP con el router REAL de `/api` (setup/funnel.setup.ts y setup/funnelRoutes.setup.ts; la app y el
// limitador se cargan de nuevo en cada caso, helpers/freshAppServer.ts). El reloj lo lleva cada caso. Esperados
// literales:
// - 30 WhatsApps y 60 clics por minuto por usuario del panel (sumando todos los clientes); otro usuario cuenta aparte;
// - doble clic: el mismo botón para el mismo cliente, una vez cada 10 s, por usuario; en "Mover a…" la llave lleva
//   `to` (corregir de A a B sí pasa);
// - orden general → doble clic → plantillas; cada regla cuenta al pasar por ella; la espera es la de la que rechazó;
// - 3 plantillas por cliente por hora entre usuarios distintos (52/521 juntos); los avisos de texto (mover tarjeta) no
//   cuentan y siguen saliendo;
// - 429 `DEMASIADOS_INTENTOS` con `retryAfterSeconds` y el texto "Vas muy rápido. Espera {n} segundos y vuelve a
//   intentar." (las plantillas: "Ya se le mandaron 3 plantillas a este cliente en la última hora. Podrás mandar otra en
//   {n} minutos.", pendiente de WD); sin sesión no se cuenta (el tope va después de requireAuth).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { bearerFor, funnelRequest } from './helpers/funnelRoutesHarness.js';
import type { LeadIndexInput, PanelCallsInput, ReminderCallInput, WaitSecondsInput } from './helpers/funnelTest.types.js';
import { parseJson } from './helpers/json.js';

const T0 = new Date('2026-12-10T18:00:00.000Z');
const OTHER_USER = 'otro-usuario';
const NOT_ELIGIBLE_MOVE = { from: 'SOLICITUD_COMPLETA', to: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', notify: true };

/** Un id de tarjeta distinto por número (24 hex), para no chocar con el doble clic. */
function leadIdOf(input: LeadIndexInput): string {
  return `64b7f0c2a1b2c3d4e5f6${String(input.index).padStart(4, '0')}`;
}

/** El 429 de los topes por usuario y del doble clic, con esos segundos. */
function tooFast(input: WaitSecondsInput) {
  return { message: `Vas muy rápido. Espera ${input.seconds} segundos y vuelve a intentar.`, code: 'DEMASIADOS_INTENTOS', retryAfterSeconds: input.seconds };
}

/** El 429 de las 3 plantillas por cliente, con los segundos (el texto en minutos, hacia arriba). */
function tooManyTemplates(input: WaitSecondsInput) {
  const { seconds } = input;
  const minutes = Math.ceil(seconds / 60);
  return { message: `Ya se le mandaron 3 plantillas a este cliente en la última hora. Podrás mandar otra en ${minutes} minutos.`, code: 'DEMASIADOS_INTENTOS', retryAfterSeconds: seconds };
}

/** Manda las peticiones en orden; para cada una, si salió 429. */
async function rejectedFlags(input: PanelCallsInput): Promise<boolean[]> {
  const flags: boolean[] = [];
  for (const call of input.calls) flags.push((await funnelRequest(call)).status === 429);
  return flags;
}

/** "Mover a…" Aprobado de esa tarjeta (manda WhatsApp si toca: cuenta en los 30 por minuto). */
function moveCall(input: LeadIndexInput) {
  return { method: 'POST' as const, path: `/funnel/${leadIdOf(input)}/move`, json: { from: 'EN_ANALISIS', to: 'APROBADO' } };
}

/** "Desbloquear" esa tarjeta (no manda WhatsApp: cuenta en los 60 clics por minuto). */
function unblockCall(input: LeadIndexInput) {
  return { method: 'POST' as const, path: `/funnel/${leadIdOf(input)}/unblock` };
}

/** Recordatorio de pago a ese WhatsApp, por ese usuario del panel (plantilla). */
function reminderCall(input: ReminderCallInput) {
  return { method: 'POST' as const, path: `/chats/${input.waId}/payment-reminder`, json: {}, authorization: bearerFor({ username: input.username }) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  funnelBoardDb.sendText.mockResolvedValue('wamid.AVISO');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('30 WhatsApps por minuto por usuario', () => {
  it('30 pasan (cada uno a otra tarjeta); el 31º → 429 con 60 s', async () => {
    expect(await rejectedFlags({ calls: Array.from({ length: 30 }, (_unused, index) => moveCall({ index })) })).toStrictEqual(Array<boolean>(30).fill(false));
    const blocked = await funnelRequest(moveCall({ index: 30 }));
    expect([blocked.status, parseJson(blocked.text)]).toStrictEqual([429, tooFast({ seconds: 60 })]);
  });

  it('el 31º a los 15 s → espera 45 s; al minuto vuelve a pasar', async () => {
    await rejectedFlags({ calls: Array.from({ length: 30 }, (_unused, index) => moveCall({ index })) });
    vi.setSystemTime(new Date(T0.getTime() + 15_000));
    expect(parseJson((await funnelRequest(moveCall({ index: 30 }))).text)).toStrictEqual(tooFast({ seconds: 45 }));
    vi.setSystemTime(new Date(T0.getTime() + 60_000));
    expect((await funnelRequest(moveCall({ index: 31 }))).status).not.toBe(429);
  });

  it('otro usuario no comparte el tope', async () => {
    await rejectedFlags({ calls: Array.from({ length: 31 }, (_unused, index) => moveCall({ index })) });
    expect((await funnelRequest({ ...moveCall({ index: 40 }), authorization: bearerFor({ username: OTHER_USER }) })).status).not.toBe(429);
  });

  it('sin sesión → 401 y no cuenta: después, los 30 del usuario pasan', async () => {
    const anonymous = Array.from({ length: 31 }, (_unused, index) => ({ ...moveCall({ index }), authorization: null }));
    for (const call of anonymous) expect((await funnelRequest(call)).status).toBe(401);
    expect(await rejectedFlags({ calls: Array.from({ length: 30 }, (_unused, index) => moveCall({ index })) })).toStrictEqual(Array<boolean>(30).fill(false));
  });
});

describe('60 clics por minuto por usuario (botones que no mandan WhatsApp)', () => {
  it('60 pasan; el 61º → 429 con 60 s; no gastan los 30 WhatsApps', async () => {
    expect(await rejectedFlags({ calls: Array.from({ length: 60 }, (_unused, index) => unblockCall({ index })) })).toStrictEqual(Array<boolean>(60).fill(false));
    const blocked = await funnelRequest(unblockCall({ index: 60 }));
    expect([blocked.status, parseJson(blocked.text)]).toStrictEqual([429, tooFast({ seconds: 60 })]);
    expect((await funnelRequest(moveCall({ index: 0 }))).status).not.toBe(429);
  });
});

describe('doble clic: el mismo botón para el mismo cliente, una vez cada 10 s', () => {
  it('el segundo al instante → 429 con 10 s; a los 3 s → 7 s; a los 10 s ya pasa', async () => {
    expect((await funnelRequest(moveCall({ index: 0 }))).status).not.toBe(429);
    expect(parseJson((await funnelRequest(moveCall({ index: 0 }))).text)).toStrictEqual(tooFast({ seconds: 10 }));
    vi.setSystemTime(new Date(T0.getTime() + 3_000));
    expect(parseJson((await funnelRequest(moveCall({ index: 0 }))).text)).toStrictEqual(tooFast({ seconds: 7 }));
    vi.setSystemTime(new Date(T0.getTime() + 10_000));
    expect((await funnelRequest(moveCall({ index: 0 }))).status).not.toBe(429);
  });

  it('"Mover a…" lleva `to` en la llave: corregir de Aprobado a En análisis sí pasa; repetir Aprobado no', async () => {
    const toApproved = moveCall({ index: 0 });
    const toAnalysis = { ...toApproved, json: { from: 'EN_ANALISIS', to: 'CITA_AGENDADA' } };
    expect(await rejectedFlags({ calls: [toApproved, toAnalysis, toApproved] })).toStrictEqual([false, false, true]);
  });

  it('otro usuario sobre la misma tarjeta no choca con el doble clic', async () => {
    await funnelRequest(moveCall({ index: 0 }));
    expect((await funnelRequest({ ...moveCall({ index: 0 }), authorization: bearerFor({ username: OTHER_USER }) })).status).not.toBe(429);
  });

  it('orden general → doble clic: el clic rechazado por doble clic sí gastó el general (29 más y el siguiente → 429 de 60 s)', async () => {
    await funnelRequest(moveCall({ index: 0 }));
    expect(parseJson((await funnelRequest(moveCall({ index: 0 }))).text)).toStrictEqual(tooFast({ seconds: 10 }));
    expect(await rejectedFlags({ calls: Array.from({ length: 28 }, (_unused, index) => moveCall({ index: index + 1 })) })).toStrictEqual(Array<boolean>(28).fill(false));
    expect(parseJson((await funnelRequest(moveCall({ index: 29 }))).text)).toStrictEqual(tooFast({ seconds: 60 }));
  });
});

describe('3 plantillas por cliente por hora (corrección de WD: solo plantillas)', () => {
  it('3 usuarios distintos mandan una cada uno; la 4ª (otro usuario) → 429 con su texto y 3600 s', async () => {
    const calls = ['u1', 'u2', 'u3'].map((username) => reminderCall({ waId: LEAD_WAID, username }));
    expect(await rejectedFlags({ calls })).toStrictEqual([false, false, false]);
    const blocked = await funnelRequest(reminderCall({ waId: LEAD_WAID, username: 'u4' }));
    expect([blocked.status, parseJson(blocked.text)]).toStrictEqual([429, tooManyTemplates({ seconds: 3600 })]);
  });

  it('el 52 y el 521 son el mismo cliente; a los 30 min y 1 s la espera es de 1799 s (30 minutos hacia arriba)', async () => {
    await rejectedFlags({ calls: [reminderCall({ waId: '5215512345678', username: 'u1' }), reminderCall({ waId: LEAD_WAID, username: 'u2' }), reminderCall({ waId: '5215512345678', username: 'u3' })] });
    vi.setSystemTime(new Date(T0.getTime() + 30 * 60_000 + 1000));
    expect(parseJson((await funnelRequest(reminderCall({ waId: LEAD_WAID, username: 'u4' }))).text)).toStrictEqual(tooManyTemplates({ seconds: 1799 }));
  });

  it('otro cliente no comparte el tope', async () => {
    await rejectedFlags({ calls: ['u1', 'u2', 'u3', 'u4'].map((username) => reminderCall({ waId: LEAD_WAID, username })) });
    expect((await funnelRequest(reminderCall({ waId: '525598765432', username: 'u5' }))).status).not.toBe(429);
  });

  it('con 3 plantillas en la hora, el aviso de texto al mover la tarjeta sí sale (no cuenta ni se frena)', async () => {
    await rejectedFlags({ calls: ['u1', 'u2', 'u3'].map((username) => reminderCall({ waId: LEAD_WAID, username })) });
    funnelDb.leadByIdLean.mockResolvedValueOnce(leadAt({ stage: 'SOLICITUD_COMPLETA' }))
      .mockResolvedValueOnce(leadAt({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA' }));
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });
    const move = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: NOT_ELIGIBLE_MOVE, authorization: bearerFor({ username: 'u5' }) });
    expect(move.status).toBe(200);
    expect(parseJson(move.text)).toMatchObject({ notice: { status: 'SENT' } });
    expect(funnelBoardDb.sendText).toHaveBeenCalledTimes(1);
  });
});
