// El router de IA antes del "no te entendí" (services/aiRouter.service.ts, spec-23). Frontera falsa: la config, el
// adaptador de Anthropic (nunca la API real) y el modelo Conversation; el service, el mapper del texto y el pipeline del
// tope corren reales. Esperados desde spec-23:
// - "Aprobado por WD para construir": sin ANTHROPIC_API_KEY la IA queda apagada (NO_SE sin consultar) y el arranque lo
//   dice una vez, sin la llave; logs con el destino y los ms, sin el texto ni el waId; texto recortado a 300.
// - "Precisiones" (b) e "Inventario: correcciones": tope de 10 por número en una ventana fija de 1 h, contado en
//   Conversation con una escritura atómica; cada llamada cuenta; en el tope → NO_SE sin llamar a la IA.
// - "Inventario: decisiones" (4): se tapan los dígitos (4 o más) y luego se recorta; (6): un FAILED → NO_SE.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiRouterEnvFixture } from './helpers/aiRouterTest.types.js';

const fakes = vi.hoisted(() => {
  const env: AiRouterEnvFixture = { aiRouter: { apiKey: 'TEST-KEY-NO-REAL' } };
  const lean = vi.fn();
  return {
    env,
    lean,
    classify: vi.fn(),
    createClassifier: vi.fn(),
    findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean }))
  };
});
vi.mock('../config/env.js', () => ({ env: fakes.env }));
vi.mock('../services/anthropicIntentClassifier.js', () => ({ createAnthropicIntentClassifier: fakes.createClassifier }));
vi.mock('../models/Conversation.js', () => ({ Conversation: { findOneAndUpdate: fakes.findOneAndUpdate } }));

import { buildAiRouterCallUpdate } from '../services/aiRouterLimitPipeline.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const WAID = '5215512345678';

/** El service recién cargado con la config del caso (el clasificador se crea al cargar el módulo). */
async function loadService() {
  vi.resetModules();
  return import('../services/aiRouter.service.js');
}

/** Las líneas `info` que dejó el logger en stdout. */
function infoLines(): object[] {
  return vi.mocked(process.stdout.write).mock.calls.map(([chunk]) => JSON.parse(String(chunk)));
}

beforeEach(() => {
  fakes.env.aiRouter = { apiKey: 'TEST-KEY-NO-REAL' };
  for (const fake of [fakes.classify, fakes.createClassifier, fakes.findOneAndUpdate, fakes.lean]) fake.mockClear();
  fakes.createClassifier.mockImplementation(() => ({ classify: fakes.classify }));
  fakes.classify.mockResolvedValue({ kind: 'ROUTED', route: 'DATOS_PAGO' });
  fakes.lean.mockResolvedValue({ _id: new Types.ObjectId(), aiRouterCalls: 1 });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('logAiRouterStatus · al arrancar, una vez y sin la llave', () => {
  it.each([
    // spec-23, decisiones a pregunta de Tests (1, línea 271): queda el texto más claro del código.
    ['con llave', { apiKey: 'TEST-KEY-NO-REAL' }, 'IA para entender mensajes activada'],
    ['sin llave', null, 'IA para entender mensajes desactivada']
  ])('%s → %j', async (_label, aiRouter, message) => {
    fakes.env.aiRouter = aiRouter;
    const { logAiRouterStatus } = await loadService();
    logAiRouterStatus();
    const lines = infoLines();
    expect(lines).toMatchObject([{ level: 'info', module: 'ai-router', message }]);
    expect(JSON.stringify(lines)).not.toContain('TEST-KEY-NO-REAL');
  });
});

describe('routeUnknownText', () => {
  it('sin llave → NO_SE sin crear el clasificador ni tocar la BD', async () => {
    fakes.env.aiRouter = null;
    const { routeUnknownText } = await loadService();
    expect(await routeUnknownText({ waId: WAID, text: 'hola' })).toBe('NO_SE');
    expect([fakes.createClassifier.mock.calls.length, fakes.findOneAndUpdate.mock.calls.length, fakes.classify.mock.calls.length]).toStrictEqual([0, 0, 0]);
  });

  it('con llave: toma un lugar del tope (waId normalizado, escritura atómica de 1 h / 10) y devuelve el destino', async () => {
    const { routeUnknownText } = await loadService();
    expect(await routeUnknownText({ waId: WAID, text: 'a q cuenta deposito' })).toBe('DATOS_PAGO');
    expect(fakes.createClassifier).toHaveBeenCalledWith({ apiKey: 'TEST-KEY-NO-REAL' });
    expect(fakes.findOneAndUpdate.mock.calls).toStrictEqual([[
      { waId: '525512345678' },
      buildAiRouterCallUpdate({ now: NOW, windowMs: 3_600_000, maxCalls: 10 }),
      // Arquitecto (spec-23): el tope no mueve Conversation.updatedAt.
      // spec-39 (cambio declarado): mongoose 9 exige `updatePipeline: true` en cada escritura con pipeline.
      { returnDocument: 'after', projection: { aiRouterCalls: 1 }, timestamps: false, updatePipeline: true }
    ]]);
    expect(fakes.classify).toHaveBeenCalledWith({ text: 'a q cuenta deposito' });
  });

  it.each([[10, 'DATOS_PAGO', 1], [11, 'NO_SE', 0]])('tras sumar van %j en la ventana → %j (llamadas a la IA: %j)', async (calls, route, classified) => {
    fakes.lean.mockResolvedValue({ _id: new Types.ObjectId(), aiRouterCalls: calls });
    const { routeUnknownText } = await loadService();
    expect(await routeUnknownText({ waId: WAID, text: 'hola' })).toBe(route);
    expect(fakes.classify).toHaveBeenCalledTimes(classified);
  });

  it('sin conversación (la escritura no encuentra el documento) → NO_SE sin llamar a la IA', async () => {
    fakes.lean.mockResolvedValue(null);
    const { routeUnknownText } = await loadService();
    expect(await routeUnknownText({ waId: WAID, text: 'hola' })).toBe('NO_SE');
    expect(fakes.classify).not.toHaveBeenCalled();
  });

  it('la IA falla (FAILED) → NO_SE; log {reason, ms} sin el texto ni el waId', async () => {
    fakes.classify.mockResolvedValue({ kind: 'FAILED', reason: 'TIMEOUT' });
    const { routeUnknownText } = await loadService();
    expect(await routeUnknownText({ waId: WAID, text: 'mi número es 5512345678' })).toBe('NO_SE');
    const lines = infoLines();
    expect(lines).toMatchObject([{ module: 'ai-router', reason: 'TIMEOUT', ms: 0 }]);
    for (const secret of ['5512345678', WAID, 'mi número']) expect(JSON.stringify(lines)).not.toContain(secret);
  });

  it('un destino → log {route, ms} sin el texto ni el waId', async () => {
    const { routeUnknownText } = await loadService();
    await routeUnknownText({ waId: WAID, text: 'pasame la clabe' });
    const lines = infoLines();
    expect(lines).toMatchObject([{ module: 'ai-router', route: 'DATOS_PAGO', ms: 0 }]);
    for (const secret of ['pasame', WAID, '5512345678']) expect(JSON.stringify(lines)).not.toContain(secret);
  });

  it('el texto que va a la IA: primero se tapan los dígitos (4 o más) y luego se recorta a 300 + "…"', async () => {
    const { routeUnknownText } = await loadService();
    await routeUnknownText({ waId: WAID, text: `mi tel 5512345678 ${'a'.repeat(300)}` });
    const [[{ text }]] = fakes.classify.mock.calls;
    expect(text).toBe(`mi tel ########## ${'a'.repeat(282)}…`);
  });
});
