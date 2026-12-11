// El tope de intentos del login (spec-48 A3 y "Bordes decididos por el Arquitecto"), sobre createApp() por HTTP. El
// reloj (Date.now) lo lleva cada caso: arranca 10 minutos después del anterior (ventanas nuevas; los contadores viven
// en memoria y se comparten en el archivo). Esperados literales:
// - 5 por minuto por usuario y 20 por minuto por IP (todos los usuarios juntos); todo intento cuenta, también el bueno;
// - el usuario cuenta recortado y en minúsculas: "app-tester", " app-tester" y "APP-TESTER" son el mismo;
// - el body se valida antes de contar: un body inválido (o un usuario enorme) no gasta intento;
// - el 429: `{ message: "Vas muy rápido. Espera {n} segundos y vuelve a intentar.", code: DEMASIADOS_INTENTOS,
//   retryAfterSeconds }` y el header Retry-After con los mismos segundos.
// El mapa lleno (tope de llaves por regla) se cuida en rateLimiter.test.ts: por HTTP desde una IP lo frena antes el tope
// por IP.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Entorno: setup/app.setup.ts (proyecto "app"). Contraseña del usuario del panel para poder entrar (la app la hashea al
// arrancar con AUTH_PASSWORD_PLAIN).
const PANEL_PASSWORD = vi.hoisted(() => {
  const password = 'clave-de-prueba-tope-login';
  delete process.env.AUTH_PASSWORD_HASH;
  process.env.AUTH_PASSWORD_PLAIN = password;
  return password;
});

import { createApp } from '../app.js';
import type { LoginAttemptInput, LoginStatusesInput } from './helpers/appTest.types.js';
import type { WaitSecondsInput } from './helpers/funnelTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';

const PANEL_USER = 'app-tester';
const MINUTE_MS = 60_000;

let testServer: HttpTestServer;
let clock = Date.UTC(2026, 11, 10, 12, 0, 0);

/** POST /api/auth/login con ese body; la respuesta completa (para leer el header Retry-After). */
function login(input: LoginAttemptInput): Promise<Response> {
  return fetch(`${testServer.baseUrl}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input)
  });
}

/** Cada intento, en orden; devuelve sus status. */
async function loginStatuses(input: LoginStatusesInput): Promise<number[]> {
  const statuses: number[] = [];
  for (const attempt of input.attempts) statuses.push((await login(attempt)).status);
  return statuses;
}

/** El 429 del tope con esos segundos de espera (texto aprobado por WD). */
function tooFast(input: WaitSecondsInput) {
  return { message: `Vas muy rápido. Espera ${input.seconds} segundos y vuelve a intentar.`, code: 'DEMASIADOS_INTENTOS', retryAfterSeconds: input.seconds };
}

beforeAll(async () => {
  testServer = await startHttpTestServer({ handler: createApp() });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
});

beforeEach(() => {
  clock += 10 * MINUTE_MS;
  vi.spyOn(Date, 'now').mockImplementation(() => clock);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('por usuario: 5 por minuto', () => {
  it('"app-tester", " app-tester", "APP-TESTER"… cuentan juntos: el 6º → 429 con el texto, el código, los segundos y Retry-After', async () => {
    const variants = [PANEL_USER, ` ${PANEL_USER}`, 'APP-TESTER', `${PANEL_USER} `, 'App-Tester'];
    expect(await loginStatuses({ attempts: variants.map((username) => ({ username, password: 'equivocada' })) })).toStrictEqual([401, 401, 401, 401, 401]);
    const blocked = await login({ username: ` ${PANEL_USER.toUpperCase()} `, password: 'equivocada' });
    expect([blocked.status, blocked.headers.get('retry-after'), await blocked.json()]).toStrictEqual([429, '60', tooFast({ seconds: 60 })]);
  });

  it('a los 20 s de abrir la ventana → espera 40 s', async () => {
    await loginStatuses({ attempts: Array.from({ length: 5 }, () => ({ username: 'usuario-espera', password: 'x' })) });
    clock += 20_000;
    const blocked = await login({ username: 'usuario-espera', password: 'x' });
    expect([blocked.status, await blocked.json()]).toStrictEqual([429, tooFast({ seconds: 40 })]);
  });

  it('todo intento cuenta, también el bueno: 5 logins correctos y el 6º (correcto) → 429', async () => {
    const good = Array.from({ length: 6 }, () => ({ username: PANEL_USER, password: PANEL_PASSWORD }));
    expect(await loginStatuses({ attempts: good })).toStrictEqual([200, 200, 200, 200, 200, 429]);
  });
});

describe('por IP: 20 por minuto, todos los usuarios juntos', () => {
  it('20 usuarios distintos pasan; el 21º (otro usuario nuevo) → 429', async () => {
    const attempts = Array.from({ length: 21 }, (_unused, index) => ({ username: `usuario-ip-${index}`, password: 'x' }));
    expect(await loginStatuses({ attempts })).toStrictEqual([...Array<number>(20).fill(401), 429]);
    // Tiempo propio: 20 logins que llegan a verifyCredentials, cada uno con bcrypt de costo 12 (también el usuario que
    // no existe compara contra un hash falso, para no delatar quién existe): con la suite en paralelo pasan de 5 s.
  }, 30_000);
});

describe('el body se valida antes de contar', () => {
  it('10 bodies inválidos (usuario de 65, de puros espacios, sin password) no gastan intentos del usuario: luego 5 pasan y el 6º → 429', async () => {
    const invalid = [
      ...Array.from({ length: 4 }, () => ({ username: 'u'.repeat(65), password: 'x' })),
      ...Array.from({ length: 3 }, () => ({ username: '   ', password: 'x' })),
      ...Array.from({ length: 3 }, () => ({ username: 'usuario-body', password: '' }))
    ];
    expect(await loginStatuses({ attempts: invalid })).toStrictEqual(Array<number>(10).fill(400));
    const valid = Array.from({ length: 6 }, () => ({ username: 'usuario-body', password: 'x' }));
    expect(await loginStatuses({ attempts: valid })).toStrictEqual([401, 401, 401, 401, 401, 429]);
  });

  it('25 bodies inválidos no gastan el tope por IP: el siguiente válido → 401 (no 429)', async () => {
    const invalid = Array.from({ length: 25 }, () => ({ username: 'u'.repeat(65), password: 'x' }));
    expect(await loginStatuses({ attempts: invalid })).toStrictEqual(Array<number>(25).fill(400));
    expect((await login({ username: 'usuario-despues', password: 'x' })).status).toBe(401);
  });
});
