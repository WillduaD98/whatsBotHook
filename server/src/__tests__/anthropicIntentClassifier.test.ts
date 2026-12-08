// El adaptador de Anthropic del router de IA (services/anthropicIntentClassifier.ts, spec-23). Frontera falsa: el SDK
// `@anthropic-ai/sdk` (nunca se llama a la API real) y su helper de Zod; el adaptador corre real. Esperados desde
// spec-23 "Aprobado por WD para construir" e "Inventario de construcción: decisiones":
// - modelo `claude-haiku-5-5`, thinking `{ type: "disabled" }`, effort "low" (decisión 1), 256 tokens de salida
//   (decisión 1, literal), salida estructurada con el enum de 12 destinos validada con Zod (§17), sin temperature ni
//   top_p; cliente con timeout 5000 y maxRetries 0 (literales) y OpenTelemetry apagado.
// - Decisión 6: rechazo, `max_tokens`, `parsed_output` null o cualquier error del SDK → FAILED (el llamador contesta
//   "no te entendí"), con un log seguro (`toSafeErrorFields`) sin el texto. Nunca lanza.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => {
  const ctor = vi.fn((_options: object) => undefined);
  const parse = vi.fn();
  const format = vi.fn((_schema: object) => ({ type: 'json_schema', marker: 'zod-format' }));
  class TimeoutError extends Error {}
  class FakeAnthropic {
    static APIConnectionTimeoutError = TimeoutError;
    messages = { parse };
    constructor(options: object) {
      ctor(options);
    }
  }
  return { ctor, parse, format, FakeAnthropic, TimeoutError };
});
vi.mock('@anthropic-ai/sdk', () => ({ default: fakes.FakeAnthropic }));
vi.mock('@anthropic-ai/sdk/helpers/zod', () => ({ zodOutputFormat: fakes.format }));

import { buildAiRouterSystemPrompt } from '../mappers/aiRouterPrompt.mapper.js';
import { aiRouteSchema } from '../schemas/aiRoute.schema.js';
import { createAnthropicIntentClassifier } from '../services/anthropicIntentClassifier.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const API_KEY = 'TEST-KEY-NO-REAL';
const TEXT = 'a q cuenta deposito';

beforeEach(() => {
  fakes.ctor.mockClear();
  fakes.parse.mockReset();
  fakes.format.mockClear();
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createAnthropicIntentClassifier · el cliente y la llamada', () => {
  it('cliente: la llave, timeout 5000, sin reintentos y sin OpenTelemetry', () => {
    createAnthropicIntentClassifier({ apiKey: API_KEY });
    expect(fakes.ctor.mock.calls).toStrictEqual([[{ apiKey: API_KEY, timeout: 5000, maxRetries: 0, openTelemetry: false }]]);
  });

  it('llamada: haiku 5.5, 256 tokens, sin thinking, effort low, salida con el schema del enum, el prompt fijo y el texto; sin temperature ni top_p', async () => {
    fakes.parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: { route: 'DATOS_PAGO' } });
    await createAnthropicIntentClassifier({ apiKey: API_KEY }).classify({ text: TEXT });
    expect(fakes.format).toHaveBeenCalledWith(aiRouteSchema);
    expect(fakes.parse.mock.calls).toStrictEqual([[{
      model: 'claude-haiku-5-5',
      max_tokens: 256,
      thinking: { type: 'disabled' },
      output_config: { effort: 'low', format: { type: 'json_schema', marker: 'zod-format' } },
      system: buildAiRouterSystemPrompt(),
      messages: [{ role: 'user', content: TEXT }]
    }]]);
  });

  it('el schema de salida acepta solo los 12 destinos', () => {
    const routes = ['QUIERO_CREDITO', 'REQUISITOS', 'MONTOS_PLAZOS', 'COMO_FUNCIONA', 'CONFIANZA', 'HORARIOS', 'SUCURSAL', 'DATOS_PAGO', 'YA_PAGUE', 'ATENCION', 'SALUDO', 'NO_SE'];
    expect(routes.every((route) => aiRouteSchema.safeParse({ route }).success)).toBe(true);
    expect([aiRouteSchema.safeParse({ route: 'PAGOS' }).success, aiRouteSchema.safeParse({}).success]).toStrictEqual([false, false]);
  });
});

describe('createAnthropicIntentClassifier · desenlaces', () => {
  it.each([
    ['un destino', { stop_reason: 'end_turn', parsed_output: { route: 'ATENCION' } }, { kind: 'ROUTED', route: 'ATENCION' }],
    ['rechazo', { stop_reason: 'refusal', parsed_output: null }, { kind: 'FAILED', reason: 'REFUSAL' }],
    ['tope de tokens', { stop_reason: 'max_tokens', parsed_output: { route: 'SALUDO' } }, { kind: 'FAILED', reason: 'MAX_TOKENS' }],
    ['salida sin parsear', { stop_reason: 'end_turn', parsed_output: null }, { kind: 'FAILED', reason: 'INVALID_OUTPUT' }],
    // spec-23 decisión 3 (línea 273): el adaptador valida él mismo; un destino inventado → INVALID_OUTPUT (→ NO_SE).
    ['destino inventado', { stop_reason: 'end_turn', parsed_output: { route: 'PEDIR_PIZZA' } }, { kind: 'FAILED', reason: 'INVALID_OUTPUT' }],
    ['salida sin route', { stop_reason: 'end_turn', parsed_output: { destino: 'ATENCION' } }, { kind: 'FAILED', reason: 'INVALID_OUTPUT' }]
  ])('%s → %j', async (_label, message, outcome) => {
    fakes.parse.mockResolvedValue(message);
    expect(await createAnthropicIntentClassifier({ apiKey: API_KEY }).classify({ text: TEXT })).toStrictEqual(outcome);
  });

  it.each([
    ['timeout del SDK', new fakes.TimeoutError('Request timed out.'), 'TIMEOUT'],
    ['otro error (red, 4xx/5xx o salida que el SDK no valida)', new Error('400 invalid'), 'API_ERROR']
  ])('%s → FAILED %j, nunca lanza; warn sin el texto ni la llave', async (_label, error, reason) => {
    fakes.parse.mockRejectedValue(error);
    const outcome = await createAnthropicIntentClassifier({ apiKey: API_KEY }).classify({ text: TEXT });
    expect(outcome).toStrictEqual({ kind: 'FAILED', reason });
    const warns = loggedLinesAt({ level: 'warn' });
    expect(warns).toMatchObject([{ module: 'ai-router', reason }]);
    for (const secret of [TEXT, API_KEY]) expect(JSON.stringify(warns)).not.toContain(secret);
  });
});
