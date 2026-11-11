// Tests de CORS sobre createApp() real (spec-00 F2) por HTTP en puerto efímero. El esperado sale de la tabla
// de "Comportamiento" del spec. Cada caso fija su NODE_ENV / CORS_ORIGINS / CORS_ORIGIN con vi.stubEnv y crea su
// propia app (createApp lee el env al llamarse); vi.unstubAllEnvs restaura process.env después de cada caso.
import http from 'http';
import type { Server } from 'http';
import { afterEach, describe, expect, it, vi } from 'vitest';

// config/env.ts y auth.service exigen estas variables al importarse. Valores de prueba ANTES de cualquier
// import y dotenv neutralizado para que el test jamás cargue el .env real (CLAUDE.md §14).
vi.hoisted(() => {
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/app-cors-test';
  process.env.JWT_SECRET = 'test-jwt-secret-app-cors';
  process.env.AUTH_USERNAME = 'cors-tester';
  process.env.AUTH_PASSWORD_HASH = `$2b$10$${'a'.repeat(53)}`;
});

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

import { createApp } from '../app.js';

const PANEL = 'https://panel.example';
const LEGACY_PANEL = 'https://panel-legado.example';
const EVIL = 'https://evil.example';

/** Config de CORS del caso; `undefined` = variable ausente. */
type CorsEnv = { nodeEnv: string; corsOrigins?: string; corsOrigin?: string };

type CorsProbe = { status: number; allowOrigin: string | undefined };

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Fija el env del caso, levanta un createApp() nuevo y devuelve su puerto + cómo cerrarlo. */
async function startApp(env: CorsEnv): Promise<{ port: number; close: () => Promise<void> }> {
  vi.stubEnv('NODE_ENV', env.nodeEnv);
  vi.stubEnv('CORS_ORIGINS', env.corsOrigins);
  vi.stubEnv('CORS_ORIGIN', env.corsOrigin);
  const app = createApp();
  const server: Server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
  return { port: address.port, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

/** Petición con `Origin` (http.request: el header Origin se manda tal cual). `preflight` = OPTIONS de CORS. */
function probe(port: number, origin: string, preflight = false): Promise<CorsProbe> {
  const headers: Record<string, string> = { Origin: origin };
  if (preflight) headers['Access-Control-Request-Method'] = 'POST';
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: '127.0.0.1', port, path: '/health', method: preflight ? 'OPTIONS' : 'GET', headers },
      (res) => {
        res.resume();
        const header = res.headers['access-control-allow-origin'];
        res.on('end', () => resolve({ status: res.statusCode ?? 0, allowOrigin: Array.isArray(header) ? header.join(',') : header }));
      }
    );
    request.on('error', reject);
    request.end();
  });
}

/** Levanta la app con `env`, sondea `origin` y la cierra. */
async function probeWith(env: CorsEnv, origin: string, preflight = false): Promise<CorsProbe> {
  const { port, close } = await startApp(env);
  try {
    return await probe(port, origin, preflight);
  } finally {
    await close();
  }
}

describe('createApp · CORS en production', () => {
  it('sin CORS_ORIGINS ni CORS_ORIGIN: un origen ajeno NO recibe Access-Control-Allow-Origin', async () => {
    const result = await probeWith({ nodeEnv: 'production' }, EVIL);
    expect(result.allowOrigin).toBeUndefined();
  });

  it('sin variable: el preflight (OPTIONS) de un origen ajeno tampoco recibe Access-Control-Allow-Origin', async () => {
    const result = await probeWith({ nodeEnv: 'production' }, EVIL, true);
    expect(result.allowOrigin).toBeUndefined();
  });

  it('CORS_ORIGINS vacía o solo espacios/comas: un origen ajeno NO lo recibe', async () => {
    for (const corsOrigins of ['', '   ', ' , ']) {
      const result = await probeWith({ nodeEnv: 'production', corsOrigins }, EVIL);
      expect(result.allowOrigin).toBeUndefined();
    }
  });

  it('con allowlist: el origen permitido SÍ recibe Access-Control-Allow-Origin con su valor', async () => {
    const result = await probeWith({ nodeEnv: 'production', corsOrigins: `${PANEL}, ${LEGACY_PANEL}` }, PANEL);
    expect(result.allowOrigin).toBe(PANEL);
  });

  it('con allowlist: un origen ajeno NO lo recibe', async () => {
    const result = await probeWith({ nodeEnv: 'production', corsOrigins: PANEL }, EVIL);
    expect(result.allowOrigin).toBeUndefined();
  });

  it('legado: solo CORS_ORIGIN definida → su origen lo recibe y uno ajeno no', async () => {
    expect((await probeWith({ nodeEnv: 'production', corsOrigin: LEGACY_PANEL }, LEGACY_PANEL)).allowOrigin).toBe(LEGACY_PANEL);
    expect((await probeWith({ nodeEnv: 'production', corsOrigin: LEGACY_PANEL }, EVIL)).allowOrigin).toBeUndefined();
  });

  it('CORS_ORIGINS tiene prioridad sobre el legado CORS_ORIGIN', async () => {
    const env: CorsEnv = { nodeEnv: 'production', corsOrigins: PANEL, corsOrigin: LEGACY_PANEL };
    expect((await probeWith(env, PANEL)).allowOrigin).toBe(PANEL);
    expect((await probeWith(env, LEGACY_PANEL)).allowOrigin).toBeUndefined();
  });

  it('la falta de CORS no tumba la app: /health sigue respondiendo 200 (fallar cerrado ≠ no arrancar)', async () => {
    const result = await probeWith({ nodeEnv: 'production' }, EVIL);
    expect(result.status).toBe(200);
  });
});

describe('createApp · CORS fuera de production', () => {
  it('development sin variable: cualquier origen recibe Access-Control-Allow-Origin (origin true)', async () => {
    const result = await probeWith({ nodeEnv: 'development' }, EVIL);
    expect(result.allowOrigin).toBeDefined();
  });

  it('development con allowlist: el permitido lo recibe y uno ajeno no', async () => {
    expect((await probeWith({ nodeEnv: 'development', corsOrigins: PANEL }, PANEL)).allowOrigin).toBe(PANEL);
    expect((await probeWith({ nodeEnv: 'development', corsOrigins: PANEL }, EVIL)).allowOrigin).toBeUndefined();
  });
});
