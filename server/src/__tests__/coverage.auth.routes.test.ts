// /api/coverage/* es privada (spec-10, CLAUDE.md §23): las 8 rutas exigen sesión del panel. requireAuth real, router
// real de /api y BD falsa (proyecto vitest "cobertura"). Además (WD, spec-10 "Decisiones de WD sobre la cascada" 2):
// requireAuth lee el `sub` del token verificado con Zod y lo deja como usuario de la petición; un token válido cuyo
// `sub` no es texto → 401. Sin sesión no se toca la BD. EN ROJO hasta que existan las rutas (hoy responden 404).
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { env } from '../config/env.js';
import { GTO_ID, LEON_ID, CENTRO_ID } from './helpers/coverageFixtures.js';
import { coverageRequest, expectNoDbCall } from './helpers/coverageRoutesHarness.js';

const ROUTES = [
  { method: 'GET', path: '/coverage' },
  { method: 'GET', path: '/coverage/changes' },
  { method: 'POST', path: '/coverage/states' },
  { method: 'PATCH', path: `/coverage/states/${GTO_ID}` },
  { method: 'POST', path: `/coverage/states/${GTO_ID}/cities` },
  { method: 'PATCH', path: `/coverage/cities/${LEON_ID}` },
  { method: 'POST', path: `/coverage/cities/${LEON_ID}/circles` },
  { method: 'PATCH', path: `/coverage/circles/${CENTRO_ID}` }
] as const;

describe('las 8 rutas de cobertura son privadas', () => {
  it.each(ROUTES)('$method $path sin token → 401 y no toca la BD', async ({ method, path }) => {
    const json = method === 'GET' ? undefined : { name: 'Guanajuato' };
    const result = await coverageRequest({ method, path, json, authorization: null });
    expect(result.status).toBe(401);
    expectNoDbCall();
  });

  it.each(ROUTES)('$method $path con token válido → la ruta existe (no 401 ni 404)', async ({ method, path }) => {
    // Body con forma inválida: la escritura responde 400 antes de tocar la BD, nunca 404 por un id inexistente.
    const json = method === 'GET' ? undefined : { name: 123 };
    const result = await coverageRequest({ method, path, json });
    expect([401, 404]).not.toContain(result.status);
  });
});

describe('token que no sirve → 401', () => {
  it.each([
    { label: 'firmado con otro secreto', token: jwt.sign({ sub: 'intruso' }, 'otro-secreto') },
    { label: 'vencido', token: jwt.sign({ sub: 'panel-tester', exp: Math.floor(Date.now() / 1000) - 60 }, env.JWT_SECRET) },
    { label: 'válido pero sin sub', token: jwt.sign({ role: 'admin' }, env.JWT_SECRET) },
    { label: 'válido con sub numérico', token: jwt.sign({ sub: 123 }, env.JWT_SECRET) }
  ])('POST /coverage/states con token $label → 401 y no toca la BD', async ({ token }) => {
    const result = await coverageRequest({
      method: 'POST',
      path: '/coverage/states',
      json: { name: 'Guanajuato' },
      authorization: `Bearer ${token}`
    });
    expect(result.status).toBe(401);
    expectNoDbCall();
  });
});
