// Caracterización de los límites de la app real ANTES de moverlos a shared/limits.constants.ts (spec-09): cada esperado
// es el valor LITERAL de hoy (CLAUDE.md §4: el archivo de límites solo arma la entrada de los bordes). Sobre createApp()
// por HTTP en puerto efímero; el reloj (Date.now) se controla para que cada caso empiece con la ventana de rate-limit
// limpia (los contadores viven en memoria y se comparten en todo el archivo). Reglas fijadas:
// - Login: token de 1 h (spec-49; antes 12 h); contraseña de hasta 256 caracteres y usuario de hasta 64 (más largo →
//   400 "invalid credentials"); 5 intentos por minuto por IP + usuario (el 6º → 429), otro usuario no se bloquea, y tras 60 s se
//   puede de nuevo. Además (WD, opción c: el login pasa a Zod) sus respuestas de hoy con código y texto literales.
// - Enviar mensaje del panel: 15 por minuto (el 16º → 429). Subir CSV de créditos: 5 por minuto por IP.
// - spec-48 (cambios declarados): el 429 lleva `{ message, code: DEMASIADOS_INTENTOS, retryAfterSeconds }` (se fija en
//   loginRateLimit.app.test.ts y panelRateLimit.routes.test.ts); el chat cuenta por usuario del panel y ya no comparte
//   contador con el CSV (antes RAREZA: los dos por IP); el token se firma con el usuario ya recortado (A3).
// - Body JSON de hasta 1 MB. RAREZA (se fija tal cual, se reporta): uno más grande responde 500 genérico, no 413,
//   porque el errorHandler no reconoce el error del lector de JSON.
import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Entorno: setup/app.setup.ts (proyecto "app"). Se sobreescribe la contraseña del usuario del panel para poder hacer un
// login exitoso: con AUTH_PASSWORD_PLAIN la app la hashea al arrancar (env real que soporta auth.service).
const PANEL_PASSWORD = vi.hoisted(() => {
  const password = 'clave-de-prueba-limites';
  delete process.env.AUTH_PASSWORD_HASH;
  process.env.AUTH_PASSWORD_PLAIN = password;
  return password;
});

import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { apiRequest } from './helpers/apiRequest.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import { parseJson } from './helpers/json.js';
import type { LoginAttemptInput, RepeatedRequestInput } from './helpers/appTest.types.js';

const PANEL_USER = 'app-tester';
const MINUTE_MS = 60_000;

let testServer: HttpTestServer;
/** Reloj de prueba: cada caso arranca 10 minutos después del anterior (ventanas de rate-limit nuevas). */
let clock = Date.UTC(2026, 11, 3, 12, 0, 0);

/** Token válido del panel firmado con la hora actual del reloj de prueba. */
function panelAuthorization(): string {
  return `Bearer ${jwt.sign({ sub: 'panel-tester' }, env.JWT_SECRET, { expiresIn: '5m' })}`;
}

/** POST /api/auth/login con ese usuario y contraseña. */
function login(input: LoginAttemptInput): Promise<HttpText> {
  return apiRequest({ baseUrl: testServer.baseUrl, method: 'POST', path: '/auth/login', json: { ...input }, authorization: null });
}

/** La misma petición `times` veces seguidas; devuelve el status de cada una. */
async function repeatStatuses(input: RepeatedRequestInput): Promise<number[]> {
  const statuses: number[] = [];
  for (let attempt = 0; attempt < input.times; attempt += 1) {
    statuses.push((await apiRequest({ baseUrl: testServer.baseUrl, ...input.request })).status);
  }
  return statuses;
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

// vitest 4 (spec-39): sin restaurar, cada `vi.spyOn` del caso siguiente reusa el mismo espía y sus llamadas se
// acumulan (los logs de un caso aparecían en otro). Solo se restauran los espías; los `vi.fn` se reinician arriba.
afterEach(() => {
  vi.restoreAllMocks();
});

describe('login', () => {
  // spec-49 M2 (WD): la sesión dura 1 h desde que entra (antes 12 h).
  it('credenciales correctas → token que vence a la hora', async () => {
    const result = await login({ username: PANEL_USER, password: PANEL_PASSWORD });
    expect(result.status).toBe(200);
    const decoded = jwt.decode(String(parseJson(result.text).token), { json: true });
    expect(Number(decoded?.exp) - Number(decoded?.iat)).toBe(3600);
  });

  it('contraseña de 256 caracteres se revisa (401); de 257 → 400 "invalid credentials"', async () => {
    expect((await login({ username: 'usuario-256', password: 'a'.repeat(256) })).status).toBe(401);
    expect(await login({ username: 'usuario-257', password: 'a'.repeat(257) })).toStrictEqual({
      status: 400,
      text: JSON.stringify({ message: 'invalid credentials' })
    });
  });

  it('usuario de 64 caracteres se revisa (401); de 65 → 400 "invalid credentials"', async () => {
    expect((await login({ username: 'u'.repeat(64), password: 'x' })).status).toBe(401);
    expect(await login({ username: 'u'.repeat(65), password: 'x' })).toStrictEqual({
      status: 400,
      text: JSON.stringify({ message: 'invalid credentials' })
    });
  });

  it('5 intentos por minuto por usuario: el 6º → 429; otro usuario sigue; tras 60 s se puede de nuevo', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) statuses.push((await login({ username: PANEL_USER, password: 'equivocada' })).status);
    expect(statuses).toStrictEqual([401, 401, 401, 401, 401, 429]);
    expect((await login({ username: 'otro-usuario', password: 'equivocada' })).status).toBe(401);
    clock += MINUTE_MS + 1;
    expect((await login({ username: PANEL_USER, password: 'equivocada' })).status).toBe(401);
  });
});

// spec-09 (WD, opción c): el login pasa a Zod. Respuestas de HOY, con código y texto literales, para que el cambio no
// las mueva. Cada caso usa usuarios distintos (el rate-limit cuenta por IP + usuario).
describe('login · respuestas de hoy (antes de pasar a Zod)', () => {
  const REQUIRED = { status: 400, text: JSON.stringify({ message: 'username and password are required' }) };
  const INVALID = { status: 400, text: JSON.stringify({ message: 'invalid credentials' }) };
  const WRONG = { status: 401, text: JSON.stringify({ message: 'invalid credentials' }) };

  it.each([
    ['body vacío', {}],
    ['body lista', ['app-tester', 'x']],
    ['sin username', { password: 'x' }],
    ['sin password', { username: 'usuario-sin-password' }],
    ['username numérico', { username: 12345, password: 'x' }],
    ['password numérico', { username: 'usuario-password-numero', password: 12345 }],
    ['username objeto', { username: { valor: 'app-tester' }, password: 'x' }]
  ])('%s → 400 "username and password are required"', async (_label, json) => {
    expect(await apiRequest({ baseUrl: testServer.baseUrl, method: 'POST', path: '/auth/login', json, authorization: null })).toStrictEqual(REQUIRED);
  });

  it('body JSON que es un texto suelto → lo rechaza el lector de JSON: 500 genérico', async () => {
    expect(await apiRequest({ baseUrl: testServer.baseUrl, method: 'POST', path: '/auth/login', json: 'app-tester', authorization: null })).toStrictEqual({
      status: 500,
      text: JSON.stringify({ message: 'Error interno del servidor' })
    });
  });

  it.each([
    ['username vacío', { username: '', password: 'x' }],
    ['username de puros espacios', { username: '   ', password: 'x' }],
    ['username con un espacio en medio', { username: 'app tester', password: 'x' }],
    ['password vacío', { username: 'usuario-password-vacio', password: '' }]
  ])('%s → 400 "invalid credentials"', async (_label, input) => {
    expect(await login(input)).toStrictEqual(INVALID);
  });

  it('usuario que no existe o contraseña equivocada → 401 "invalid credentials" (el mismo texto)', async () => {
    expect(await login({ username: 'no-existe', password: PANEL_PASSWORD })).toStrictEqual(WRONG);
    expect(await login({ username: PANEL_USER, password: 'equivocada' })).toStrictEqual(WRONG);
  });

  it('credenciales buenas → 200 con solo { token }, firmado para el usuario', async () => {
    const result = await login({ username: PANEL_USER, password: PANEL_PASSWORD });
    expect(result.status).toBe(200);
    const body = parseJson(result.text);
    expect(Object.keys(body)).toStrictEqual(['token']);
    expect(jwt.verify(String(body.token), env.JWT_SECRET, { complete: false })).toMatchObject({ sub: PANEL_USER });
  });

  it('spec-48 A3 (cambio declarado): usuario con espacios a los lados y contraseña buena → entra y el token lleva el usuario YA recortado', async () => {
    const result = await login({ username: `  ${PANEL_USER} `, password: PANEL_PASSWORD });
    expect(result.status).toBe(200);
    expect(jwt.decode(String(parseJson(result.text).token), { json: true })?.sub).toBe(PANEL_USER);
  });
});

describe('rate-limit de las rutas del panel', () => {
  it('enviar mensaje: 15 por minuto (spec-48: por usuario del panel); el 16º → 429', async () => {
    const statuses = await repeatStatuses({
      times: 16,
      request: { method: 'POST', path: '/messages/send', json: {}, authorization: panelAuthorization() }
    });
    expect(statuses).toStrictEqual([...Array<number>(15).fill(400), 429]);
  });

  it('subir CSV de créditos: 5 por minuto por IP; el 6º → 429', async () => {
    const statuses = await repeatStatuses({
      times: 6,
      request: { method: 'POST', path: '/credits/upload', authorization: panelAuthorization() }
    });
    expect(statuses).toStrictEqual([400, 400, 400, 400, 400, 429]);
  });

  // spec-56 E1a: la vista previa del CSV nuevo es privada (sin token → 401) y lleva el mismo tope que la carga.
  it('vista previa del CSV: sin token → 401; con token, 5 por minuto por IP y el 6º → 429', async () => {
    const noToken = await apiRequest({ baseUrl: testServer.baseUrl, method: 'POST', path: '/credits/upload/preview', authorization: null });
    expect(noToken.status).toBe(401);
    const statuses = await repeatStatuses({
      times: 6,
      request: { method: 'POST', path: '/credits/upload/preview', authorization: panelAuthorization() }
    });
    expect(statuses).toStrictEqual([400, 400, 400, 400, 400, 429]);
  });

  it('spec-48 (antes RAREZA, arreglada): enviar mensajes y subir créditos ya no comparten contador: tras 15 envíos, subir créditos → 400 (llega a la ruta)', async () => {
    const authorization = panelAuthorization();
    await repeatStatuses({ times: 15, request: { method: 'POST', path: '/messages/send', json: {}, authorization } });
    const upload = await apiRequest({ baseUrl: testServer.baseUrl, method: 'POST', path: '/credits/upload', authorization });
    expect(upload.status).toBe(400);
  });
});

describe('tamaño del body JSON (1 MB)', () => {
  it('justo debajo de 1 MB → llega a la ruta (login responde 401)', async () => {
    const padding = 'a'.repeat(1024 * 1024 - 100);
    const result = await apiRequest({
      baseUrl: testServer.baseUrl, method: 'POST', path: '/auth/login', json: { username: 'usuario-body', password: 'x', padding }, authorization: null
    });
    expect(result.status).toBe(401);
  });

  it('RAREZA: más de 1 MB → 500 genérico (no 413) y no llega a la ruta', async () => {
    const padding = 'a'.repeat(1024 * 1024 + 1);
    const result = await apiRequest({
      baseUrl: testServer.baseUrl, method: 'POST', path: '/auth/login', json: { username: 'usuario-body', password: 'x', padding }, authorization: null
    });
    expect(result).toStrictEqual({ status: 500, text: JSON.stringify({ message: 'Error interno del servidor' }) });
  });
});
