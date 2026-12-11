// Las sesiones del panel (spec-49 M2, aprobado por WD), sobre createApp() por HTTP con el login, `requireAuth` y
// panelSession.service reales; la fecha "sesiones válidas desde" vive en la BD falsa de
// helpers/panelSessionPolicyStore.ts (setup/panelSession.setup.ts). El reloj (Date falso) lo lleva cada caso: arranca 10
// minutos después del anterior (ventanas del limitador nuevas y la memoria de 5 s de la fecha ya vencida). Esperados
// literales:
// - el token dura 1 h desde que entra, lo use o no (WD, opción a): sin renovación;
// - "Cerrar todas las sesiones" (`POST /api/auth/logout-all`, privada) → 204 y cierra los tokens anteriores de TODOS
//   los usuarios, incluido el de quien lo aprieta (401); un login después sí funciona;
// - un token sin `iat` (fecha de emisión) no vale (401);
// - una lectura de la fecha que empezó antes del botón no deja pasar un token viejo (ni en esa petición ni después).
// Para ver si un token pasa `requireAuth` sin tocar la base se pide una página del chat con `limit=0`: pasa la sesión
// → 400 (la consulta se valida después de la sesión); no pasa → 401.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Entorno: setup/app.setup.ts (proyecto "app"). Contraseña del usuario del panel para poder entrar (la app la hashea al
// arrancar con AUTH_PASSWORD_PLAIN).
const PANEL_PASSWORD = vi.hoisted(() => {
  const password = 'clave-de-prueba-sesiones';
  delete process.env.AUTH_PASSWORD_HASH;
  process.env.AUTH_PASSWORD_PLAIN = password;
  return password;
});

import jwt from 'jsonwebtoken';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import type { ClockAdvanceInput, PanelTokenInput, SignedTokenInput } from './helpers/appTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import { fakePanelSessionPolicyModule, panelSessionPolicies } from './helpers/panelSessionPolicyStore.js';

const PANEL_USER = 'app-tester';
const MINUTE_MS = 60_000;
const PASSES = 400;
const policyModel = fakePanelSessionPolicyModule.PanelSessionPolicy;

let testServer: HttpTestServer;
let clock = Date.UTC(2026, 11, 11, 12, 0, 0);

/** Avanza el reloj falso (`Date.now` y `new Date()`). */
function advanceClock(input: ClockAdvanceInput): void {
  clock += input.ms;
  vi.setSystemTime(clock);
}

/** Entra al panel con el usuario de prueba; devuelve el token. */
async function loginToken(): Promise<string> {
  const res = await fetch(`${testServer.baseUrl}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: PANEL_USER, password: PANEL_PASSWORD })
  });
  expect(res.status).toBe(200);
  const body: unknown = await res.json();
  const token = typeof body === 'object' && body !== null && 'token' in body ? body.token : undefined;
  return String(token);
}

/** Un token como el del login (con `iat` de ahora), de otro usuario del panel. */
function signedToken(input: SignedTokenInput): string {
  return jwt.sign({ sub: input.username }, env.JWT_SECRET, { expiresIn: '1h' });
}

/** ¿El token pasa la sesión? 400 si pasa (consulta inválida, sin base), 401 si no. */
async function privateStatus(input: PanelTokenInput): Promise<number> {
  const res = await fetch(`${testServer.baseUrl}/api/messages/5215512345678?limit=0`, { headers: { Authorization: `Bearer ${input.token}` } });
  return res.status;
}

/** `POST /api/auth/logout-all` con ese token; el status. */
async function logoutAll(input: PanelTokenInput): Promise<number> {
  const res = await fetch(`${testServer.baseUrl}/api/auth/logout-all`, { method: 'POST', headers: { Authorization: `Bearer ${input.token}` } });
  return res.status;
}

beforeAll(async () => {
  testServer = await startHttpTestServer({ handler: createApp() });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  advanceClock({ ms: 10 * MINUTE_MS });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('el token del login dura 1 h fija', () => {
  it('a los 59 min 59 s pasa; a la hora y 1 s → 401', async () => {
    const token = await loginToken();
    advanceClock({ ms: 59 * MINUTE_MS + 59_000 });
    expect(await privateStatus({ token })).toBe(PASSES);
    advanceClock({ ms: 2_000 });
    expect(await privateStatus({ token })).toBe(401);
  });

  it('usarlo a los 30 min no lo renueva: a la hora y 1 s → 401', async () => {
    const token = await loginToken();
    advanceClock({ ms: 30 * MINUTE_MS });
    expect(await privateStatus({ token })).toBe(PASSES);
    advanceClock({ ms: 30 * MINUTE_MS + 1_000 });
    expect(await privateStatus({ token })).toBe(401);
  });

  it('un token sin fecha de emisión (iat) → 401', async () => {
    const token = jwt.sign({ sub: PANEL_USER }, env.JWT_SECRET, { expiresIn: '1h', noTimestamp: true });
    expect(await privateStatus({ token })).toBe(401);
  });
});

describe('Cerrar todas las sesiones (POST /api/auth/logout-all)', () => {
  it('sin token → 401 y no cierra nada', async () => {
    const res = await fetch(`${testServer.baseUrl}/api/auth/logout-all`, { method: 'POST' });
    expect(res.status).toBe(401);
    expect([panelSessionPolicies, policyModel.updateOne.mock.calls]).toStrictEqual([[], []]);
  });

  it('→ 204; el token propio y el de otro usuario, emitidos antes, → 401; guarda la fecha del botón', async () => {
    const own = await loginToken();
    const other = signedToken({ username: 'otra-asesora' });
    advanceClock({ ms: 10_000 });
    expect(await logoutAll({ token: own })).toBe(204);
    expect([await privateStatus({ token: own }), await privateStatus({ token: other }), await logoutAll({ token: own })]).toStrictEqual([401, 401, 401]);
    expect(panelSessionPolicies).toStrictEqual([{ key: 'panel', sessionsValidFrom: new Date(clock) }]);
  });

  it('un login después del botón sí funciona', async () => {
    const own = await loginToken();
    advanceClock({ ms: 10_000 });
    expect(await logoutAll({ token: own })).toBe(204);
    advanceClock({ ms: 10_000 });
    const fresh = await loginToken();
    expect(await privateStatus({ token: fresh })).toBe(PASSES);
  });

  it('pasada la memoria de 5 s, la fecha se lee de la base: el token viejo sigue en 401 y el nuevo pasa', async () => {
    const old = await loginToken();
    advanceClock({ ms: 10_000 });
    expect(await logoutAll({ token: old })).toBe(204);
    advanceClock({ ms: 10_000 });
    const fresh = await loginToken();
    advanceClock({ ms: 6_000 });
    expect([await privateStatus({ token: old }), await privateStatus({ token: fresh })]).toStrictEqual([401, PASSES]);
  });

  it('una lectura de la fecha que empezó ANTES del botón no deja pasar el token viejo: ni en esa petición ni en la siguiente', async () => {
    const old = signedToken({ username: PANEL_USER });
    let release: (value: null) => void = () => undefined;
    const held = new Promise<null>((resolve) => {
      release = resolve;
    });
    policyModel.findOne.mockImplementationOnce(() => ({ lean: () => held }));
    const slowRequest = privateStatus({ token: old });
    await vi.waitFor(() => expect(policyModel.findOne).toHaveBeenCalledTimes(1));
    advanceClock({ ms: 1_000 });
    expect(await logoutAll({ token: signedToken({ username: 'otra-asesora' }) })).toBe(204);
    release(null);
    expect([await slowRequest, await privateStatus({ token: old })]).toStrictEqual([401, 401]);
  });
});
