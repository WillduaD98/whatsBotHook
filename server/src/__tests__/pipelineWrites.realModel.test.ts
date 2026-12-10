// Las 7 escrituras con pipeline de update (`[...]`) llevan `updatePipeline: true` (spec-39, decisiones 1, 2 y 4). Con
// mongoose 9, sin esa opción la escritura falla en runtime y `tsc` no lo detecta; el resto de los tests mockea los
// modelos, así que solo estos lo ven. Patrón de queueWriteTimestamps.test.ts: modelos reales, sin BD y con
// `bufferCommands` apagado. Se llama a la función REAL de cada service (nunca a una consulta armada aquí): en las 7, la
// escritura con pipeline es lo primero que toca la BD. Mongoose arma la consulta y la valida antes de conectarse, así
// que el esperado es el error de conexión ("before initial connection"), nunca el de `updatePipeline`.
// Solo se aíslan la configuración y el clasificador de la IA (aiRouter solo escribe con la IA encendida; el
// clasificador nunca se llama porque la escritura falla antes).
import mongoose, { Types } from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiRouterEnvFixture } from './helpers/aiRouterTest.types.js';

const fakes = vi.hoisted(() => {
  const env: AiRouterEnvFixture = { aiRouter: { apiKey: 'TEST-KEY-NO-REAL' } };
  const classify = vi.fn();
  return { env, classify, createClassifier: vi.fn(() => ({ classify })) };
});
vi.mock('../config/env.js', () => ({ env: fakes.env }));
vi.mock('../services/anthropicIntentClassifier.js', () => ({ createAnthropicIntentClassifier: fakes.createClassifier }));

import { routeUnknownText } from '../services/aiRouter.service.js';
import { markAttended, releaseExpiredAttention, releaseExpiredQueue } from '../services/asesorQueue.service.js';
import { appendAttentionReason } from '../services/attention.service.js';
import { applyPendingStreakEffects } from '../services/creditStreak.service.js';
import { claimPhotosNotice } from '../services/prospect.service.js';
import { openOn } from './helpers/creditStreakFixtures.js';

const NOW = new Date('2026-12-10T18:00:00.000Z');
const WAID = '525512345678';
const BUFFER_COMMANDS_BEFORE = mongoose.get('bufferCommands');
/** Lo que responde Mongoose cuando la consulta ya pasó sus validaciones y solo falta conectarse. */
const REACHED_THE_CONNECTION = 'before initial connection';

/** Una cartera con un efecto en la racha pendiente de aplicar (como la deja la aplicación de un pago a tiempo). */
const PAYMENT_WITH_PENDING_EFFECT = {
  ...openOn({ dueDay: '2026-12-07' }),
  _id: new Types.ObjectId(),
  numeroCredito: '000123',
  revision: 1,
  updatedAt: NOW,
  streakEffects: [{ key: '2026-12-07:2026-12-07T17:00:00.000Z', change: 'INCREMENT' as const, appliedAt: null }]
};

beforeAll(() => {
  mongoose.set('bufferCommands', false);
});

afterAll(() => {
  mongoose.set('bufferCommands', BUFFER_COMMANDS_BEFORE);
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('cada escritura con pipeline llega a la conexión (lleva updatePipeline)', () => {
  it.each([
    { write: 'asesorQueue · releaseExpiredAttention (updateOne)', run: () => releaseExpiredAttention({ waId: WAID }) },
    { write: 'asesorQueue · releaseExpiredQueue (updateMany)', run: () => releaseExpiredQueue({ onlyRequests: true }) },
    { write: 'asesorQueue · markAttended (findOneAndUpdate)', run: () => markAttended({ conversationId: '64b7f0c2a1b2c3d4e5f66001' }) },
    { write: 'creditStreak · la racha del perfil (updateMany)', run: () => applyPendingStreakEffects({ payment: PAYMENT_WITH_PENDING_EFFECT }) },
    { write: 'prospect · claimPhotosNotice (findOneAndUpdate)', run: () => claimPhotosNotice({ prospectId: new Types.ObjectId(), cutoff: NOW }) },
    { write: 'attention · appendAttentionReason (updateOne)', run: () => appendAttentionReason({ waId: WAID, text: 'quiero pagar' }) },
    { write: 'aiRouter · el tope de consultas (findOneAndUpdate)', run: () => routeUnknownText({ waId: WAID, text: 'a q cuenta deposito' }) }
  ])('$write', async ({ run }) => {
    // Sin la opción, mongoose 9 rechaza antes con "Cannot pass an array to query updates unless the `updatePipeline`
    // option is set", que no es este mensaje.
    await expect(run()).rejects.toThrow(REACHED_THE_CONNECTION);
  });

  it('la IA nunca se consultó: la escritura del tope va primero', async () => {
    await routeUnknownText({ waId: WAID, text: 'a q cuenta deposito' }).catch(() => undefined);
    expect(fakes.classify).not.toHaveBeenCalled();
  });
});
