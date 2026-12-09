// El arranque con las variables de entorno (schemas/env.schema.ts y config/env.ts). Fijado (spec-12, §14, §17): las
// obligatorias no pueden faltar ni venir vacías y el error nombra solo la variable; las opcionales pueden faltar; una
// variable que el schema no conoce se ignora. spec-17 C1 punto 1: META_CAPI_TOKEN, META_DATASET_ID y META_WABA_ID son
// opcionales; con las 3 (no vacías) los eventos a Meta se encienden (`env.metaEvents`); si falta alguna, `null` y el
// arranque no falla. spec-23: ANTHROPIC_API_KEY opcional (`env.aiRouter`, `null` sin ella). spec-34 (WD "se sube apagado"):
// PROSPECT_PURGE_ENABLED opcional; sin ella la limpieza de prospectos queda apagada (`env.prospectPurgeEnabled` false). Llaves de prueba, nunca las reales. Valores de prueba, nunca los del `.env` real: dotenv se
// neutraliza y cada caso fija su entorno con vi.stubEnv.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { envSchema } from '../schemas/env.schema.js';
import type { EnvStubInput } from './helpers/appTest.types.js';

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

const REQUIRED = {
  VERIFY_TOKEN: 'test-verify',
  WHATSAPP_TOKEN: 'test-whatsapp',
  PHONE_NUMBER_ID: 'test-phone-id',
  GRAPH_VERSION: 'v0.0',
  META_APP_SECRET: 'test-app-secret',
  MONGODB_URI: 'mongodb://127.0.0.1:1/env-test',
  JWT_SECRET: 'test-jwt'
};
/** Las 3 variables de los eventos a Meta (spec-17), con valores de prueba. */
const META = { META_CAPI_TOKEN: 'test-capi', META_DATASET_ID: '123', META_WABA_ID: '456' };
/** Una variable que el schema no conoce. */
const UNKNOWN = { OTRA_VARIABLE: 'x' };
/** Las opcionales de hoy, vacías (así ninguna variable de la máquina entra al caso). */
const OPTIONAL_EMPTY = [
  'PORT', 'CONTACTO_TEL', 'AUTH_USERNAME', 'AUTH_USERS', 'AUTH_PASSWORD_HASH', 'AUTH_PASSWORD_PLAIN', 'AUTH_PASSWORD_PEPPER', 'ANTHROPIC_API_KEY',
  'PROSPECT_PURGE_ENABLED'
];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('envSchema · las variables de hoy', () => {
  it('con las obligatorias → pasa, solo con ellas', () => {
    expect(envSchema.safeParse(REQUIRED)).toStrictEqual({ success: true, data: REQUIRED });
  });

  it('una variable que no conoce → se ignora: pasa y no sale en los datos; las 3 de Meta sí se leen', () => {
    expect(envSchema.safeParse({ ...REQUIRED, ...META, ...UNKNOWN })).toStrictEqual({ success: true, data: { ...REQUIRED, ...META } });
  });

  it.each(Object.keys(REQUIRED))('falta %s → no pasa y el error nombra esa variable', (name) => {
    const parsed = envSchema.safeParse({ ...REQUIRED, [name]: undefined });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((issue) => issue.path.join('.'))).toStrictEqual([name]);
  });

  it('una obligatoria vacía → no pasa', () => {
    expect(envSchema.safeParse({ ...REQUIRED, JWT_SECRET: '' }).success).toBe(false);
  });

  it('opcionales vacías → pasa', () => {
    expect(envSchema.safeParse({ ...REQUIRED, PORT: '', CONTACTO_TEL: '', AUTH_USERS: '' }).success).toBe(true);
  });
});

describe('config/env · el objeto env al arrancar', () => {
  /** Fija el entorno del caso: las obligatorias, las opcionales vacías y lo que se pase. */
  function stubEnv(input: EnvStubInput): void {
    for (const name of OPTIONAL_EMPTY) vi.stubEnv(name, '');
    for (const [name, value] of Object.entries({ ...REQUIRED, ...input.vars })) vi.stubEnv(name, value);
  }

  it('con las 3 de Meta y una desconocida → arranca; eventos a Meta encendidos; la desconocida no entra', async () => {
    stubEnv({ vars: { ...META, ...UNKNOWN } });
    const { env } = await import('../config/env.js');
    expect(env).toStrictEqual({
      ...REQUIRED, PORT: 3000, CONTACTO_TEL: '', metaEvents: { token: 'test-capi', datasetId: '123', wabaId: '456' }, aiRouter: null,
      prospectPurgeEnabled: false
    });
  });

  it.each(Object.keys(META))('falta %s (vacía) → arranca con los eventos a Meta apagados (null)', async (name) => {
    stubEnv({ vars: { ...META, [name]: '' } });
    const { env } = await import('../config/env.js');
    expect(env.metaEvents).toBeNull();
  });

  it('sin ninguna de Meta → arranca igual; env.metaEvents null', async () => {
    for (const name of Object.keys(META)) vi.stubEnv(name, '');
    stubEnv({ vars: {} });
    const { env } = await import('../config/env.js');
    expect(env).toStrictEqual({ ...REQUIRED, PORT: 3000, CONTACTO_TEL: '', metaEvents: null, aiRouter: null, prospectPurgeEnabled: false });
  });

  // spec-23 "Aprobado por WD para construir": ANTHROPIC_API_KEY es opcional; sin ella (o vacía) la IA queda apagada.
  it.each([
    ['con la llave', 'test-anthropic-key', { apiKey: 'test-anthropic-key' }],
    ['vacía', '', null]
  ])('ANTHROPIC_API_KEY %s → env.aiRouter %j; arranca igual', async (_label, key, aiRouter) => {
    stubEnv({ vars: { ANTHROPIC_API_KEY: key } });
    const { env } = await import('../config/env.js');
    expect(env.aiRouter).toStrictEqual(aiRouter);
  });

  // spec-34 (WD "se sube apagado"; Arquitecto: solo "true" exacto la enciende, cualquier otro valor la deja apagada).
  it.each([
    ['"true"', 'true', true],
    ['"TRUE"', 'TRUE', false],
    ['"1"', '1', false],
    ['vacía', '', false]
  ])('PROSPECT_PURGE_ENABLED %s → env.prospectPurgeEnabled %s; arranca igual', async (_label, flag, enabled) => {
    stubEnv({ vars: { PROSPECT_PURGE_ENABLED: flag } });
    const { env } = await import('../config/env.js');
    expect(env.prospectPurgeEnabled).toBe(enabled);
  });

  it('falta una obligatoria → el arranque falla nombrando solo la variable, sin valores', async () => {
    stubEnv({ vars: { JWT_SECRET: '' } });
    await expect(import('../config/env.js')).rejects.toThrow('Missing env var: JWT_SECRET');
  });
});
