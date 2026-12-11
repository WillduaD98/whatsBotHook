// Por qué las escrituras de la cola de atención llevan `{ timestamps: false }` completo (spec-14 A5a punto 1, "liberar
// no mueve el orden de la lista"). Historia: con mongoose 8 (8.24.8) un update de pipeline ignoraba
// `{ timestamps: { updatedAt: false } }` y agregaba `updatedAt` igual; desde mongoose 9 (spec-39) ya lo respeta, pero
// se mantiene `timestamps: false` completo (decisión del Arquitecto, spec-39 punto 9), así que ese caso se quitó.
// Modelo Conversation real, sin BD: Mongoose corre sus hooks (ahí agrega `updatedAt`) antes de intentar conectarse,
// y con `bufferCommands` apagado la escritura falla sin esperar. Cada escritura lleva `updatePipeline: true`, como en
// el service (mongoose 9 lo exige). Que asesorQueue.service pase las opciones en las 3 escrituras lo fijan
// asesorSweep.service.test.ts, funnel.routes.test.ts y pipelineWrites.realModel.test.ts.
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Conversation } from '../models/Conversation.js';
import { buildAsesorReleaseUpdate, buildAttendedUpdate } from '../services/asesorQueuePipeline.js';
import type { QueueWriteCase } from './helpers/funnelTest.types.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const CONVERSATION_ID = '64b7f0c2a1b2c3d4e5f66001';
const BUFFER_COMMANDS_BEFORE = mongoose.get('bufferCommands');

/** Las 3 escrituras de la cola, con la forma con que las manda asesorQueue.service (pipeline de update). */
const QUEUE_WRITES: QueueWriteCase[] = [
  {
    write: 'updateOne (releaseExpiredAttention)',
    update: buildAsesorReleaseUpdate({ now: NOW }),
    send: ({ options }) => Conversation.updateOne({ waId: '525512345678' }, buildAsesorReleaseUpdate({ now: NOW }), { ...options, updatePipeline: true })
  },
  {
    write: 'updateMany (releaseExpiredQueue)',
    update: buildAsesorReleaseUpdate({ now: NOW }),
    send: ({ options }) => Conversation.updateMany({ stage: 'ASESOR' }, buildAsesorReleaseUpdate({ now: NOW }), { ...options, updatePipeline: true })
  },
  {
    write: 'findOneAndUpdate (markAttended)',
    update: buildAttendedUpdate(),
    send: ({ options }) => Conversation.findOneAndUpdate({ _id: CONVERSATION_ID }, buildAttendedUpdate(), { ...options, updatePipeline: true, returnDocument: 'after' })
  }
];

beforeAll(() => {
  mongoose.set('bufferCommands', false);
});

afterAll(() => {
  mongoose.set('bufferCommands', BUFFER_COMMANDS_BEFORE);
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each(QUEUE_WRITES.map((queueWrite) => [queueWrite.write, queueWrite] as const))('%s · updatedAt con un update de pipeline', (_write, { update, send }) => {
  it('sin opciones → Mongoose le agrega updatedAt: ahora (por eso liberar movía el orden)', async () => {
    const query = send({ options: {} });
    await expect(query.exec()).rejects.toThrow('before initial connection');
    expect(query.getUpdate()).toStrictEqual([...update, { $set: { updatedAt: NOW } }]);
  });

  it('{ timestamps: false } → el update queda tal cual, sin updatedAt', async () => {
    const query = send({ options: { timestamps: false } });
    await expect(query.exec()).rejects.toThrow('before initial connection');
    expect(query.getUpdate()).toStrictEqual(update);
  });
});
