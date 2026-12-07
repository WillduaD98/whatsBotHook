// Tests de CORS sobre createApp() real (spec-00 F2) por HTTP en puerto efímero. El esperado sale de la tabla
// de "Comportamiento" del spec. Cada caso fija su NODE_ENV / CORS_ORIGINS / CORS_ORIGIN con vi.stubEnv y crea su
// propia app (createApp lee el env al llamarse); vi.unstubAllEnvs restaura process.env después de cada caso.
import http from 'http';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Entorno de prueba y dotenv neutralizado: setup/app.setup.ts (proyecto vitest "app", spec-03c).
import { createApp } from '../app.js';
import type { CorsEnvInput, CorsProbeInput, CorsProbeResult, CorsProbeWithInput } from './helpers/appTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';

const PANEL = 'https://panel.example';
const LEGACY_PANEL = 'https://panel-legado.example';
const EVIL = 'https://evil.example';

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Fija el env del caso y levanta un createApp() nuevo (createApp lee el env al llamarse). */
async function startApp(input: CorsEnvInput): Promise<HttpTestServer> {
  vi.stubEnv('NODE_ENV', input.nodeEnv);
  vi.stubEnv('CORS_ORIGINS', input.corsOrigins);
  vi.stubEnv('CORS_ORIGIN', input.corsOrigin);
  return startHttpTestServer({ handler: createApp() });
}

/** Petición con `Origin` (http.request: el header Origin se manda tal cual). `preflight` = OPTIONS de CORS. */
function probe(input: CorsProbeInput): Promise<CorsProbeResult> {
  const { port, origin, preflight } = input;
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
async function probeWith(input: CorsProbeWithInput): Promise<CorsProbeResult> {
  const testServer = await startApp(input.env);
  try {
    return await probe({ port: testServer.port, origin: input.origin, preflight: input.preflight ?? false });
  } finally {
    await stopHttpTestServer(testServer);
  }
}

describe('createApp · CORS en production', () => {
  it('sin CORS_ORIGINS ni CORS_ORIGIN: un origen ajeno NO recibe Access-Control-Allow-Origin', async () => {
    const result = await probeWith({ env: { nodeEnv: 'production' }, origin: EVIL });
    expect(result.allowOrigin).toBeUndefined();
  });

  it('sin variable: el preflight (OPTIONS) de un origen ajeno tampoco recibe Access-Control-Allow-Origin', async () => {
    const result = await probeWith({ env: { nodeEnv: 'production' }, origin: EVIL, preflight: true });
    expect(result.allowOrigin).toBeUndefined();
  });

  it('CORS_ORIGINS vacía o solo espacios/comas: un origen ajeno NO lo recibe', async () => {
    for (const corsOrigins of ['', '   ', ' , ']) {
      const result = await probeWith({ env: { nodeEnv: 'production', corsOrigins }, origin: EVIL });
      expect(result.allowOrigin).toBeUndefined();
    }
  });

  it('con allowlist: el origen permitido SÍ recibe Access-Control-Allow-Origin con su valor', async () => {
    const result = await probeWith({ env: { nodeEnv: 'production', corsOrigins: `${PANEL}, ${LEGACY_PANEL}` }, origin: PANEL });
    expect(result.allowOrigin).toBe(PANEL);
  });

  it('con allowlist: un origen ajeno NO lo recibe', async () => {
    const result = await probeWith({ env: { nodeEnv: 'production', corsOrigins: PANEL }, origin: EVIL });
    expect(result.allowOrigin).toBeUndefined();
  });

  it('legado: solo CORS_ORIGIN definida → su origen lo recibe y uno ajeno no', async () => {
    const env: CorsEnvInput = { nodeEnv: 'production', corsOrigin: LEGACY_PANEL };
    expect((await probeWith({ env, origin: LEGACY_PANEL })).allowOrigin).toBe(LEGACY_PANEL);
    expect((await probeWith({ env, origin: EVIL })).allowOrigin).toBeUndefined();
  });

  it('CORS_ORIGINS tiene prioridad sobre el legado CORS_ORIGIN', async () => {
    const env: CorsEnvInput = { nodeEnv: 'production', corsOrigins: PANEL, corsOrigin: LEGACY_PANEL };
    expect((await probeWith({ env, origin: PANEL })).allowOrigin).toBe(PANEL);
    expect((await probeWith({ env, origin: LEGACY_PANEL })).allowOrigin).toBeUndefined();
  });

  it('la falta de CORS no tumba la app: /health sigue respondiendo 200 (fallar cerrado ≠ no arrancar)', async () => {
    const result = await probeWith({ env: { nodeEnv: 'production' }, origin: EVIL });
    expect(result.status).toBe(200);
  });
});

describe('createApp · CORS fuera de production', () => {
  it('development sin variable: cualquier origen recibe Access-Control-Allow-Origin (origin true)', async () => {
    const result = await probeWith({ env: { nodeEnv: 'development' }, origin: EVIL });
    expect(result.allowOrigin).toBeDefined();
  });

  it('development con allowlist: el permitido lo recibe y uno ajeno no', async () => {
    const env: CorsEnvInput = { nodeEnv: 'development', corsOrigins: PANEL };
    expect((await probeWith({ env, origin: PANEL })).allowOrigin).toBe(PANEL);
    expect((await probeWith({ env, origin: EVIL })).allowOrigin).toBeUndefined();
  });
});
