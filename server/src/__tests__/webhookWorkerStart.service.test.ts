// Línea base de spec-25 (quitar los logs que filtran datos) en el worker de la cola: el arranque, el barrido, el
// chequeo de la cola y el error del drenado. Frontera falsa: setup/webhookWorker.setup.ts (WebhookEvent, node-cron y
// processIncomingMessage). spec-25 "Reglas": el diff solo borra logs; no cambia respuestas, reintentos ni lo que se
// guarda. Fijado como está hoy (comentarios del propio worker): al arrancar regresa a pending los "processing"; cada 5 s
// agenda los teléfonos con pendientes; cada minuto cuenta la cola; una falla del barrido, del chequeo o del drenado no
// lanza y el teléfono queda libre para el siguiente intento.
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { scheduleProcessing, startWebhookWorker } from '../services/webhookWorker.service.js';
import { workerBoundary as boundary } from './helpers/webhookWorkerMocks.js';
import { loggedInfoLines } from './helpers/loggedLines.js';
import type { ScheduledTaskInput } from './helpers/webhookWorkerTest.types.js';

/**
 * spec-25: console.log y los demás métodos ya no se llaman en las fallas. spec-51 (cambio declarado): los 2 conteos que
 * se quedan salen por el logger (JSON en stdout, módulo "webhook-worker"), no por console.log.
 */
let logSpy: MockInstance;
let failureSpies: MockInstance[] = [];

beforeEach(() => {
  for (const fake of Object.values(boundary)) fake.mockReset();
  boundary.updateMany.mockResolvedValue({ modifiedCount: 0 });
  boundary.distinct.mockResolvedValue([]);
  boundary.countDocuments.mockResolvedValue(0);
  boundary.claimNext.mockResolvedValue(null);
  boundary.schedule.mockReturnValue({});
  logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  failureSpies = (['info', 'warn', 'error'] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** La tarea que el arranque programó con esa expresión de cron. */
function scheduledTask(input: ScheduledTaskInput): () => Promise<void> {
  const call = boundary.schedule.mock.calls.find(([expression]) => expression === input.expression);
  if (!call) throw new Error(`no se programó ${input.expression}`);
  return call[1];
}

describe('startWebhookWorker · arranque, barrido y chequeo', () => {
  it('al arrancar regresa a pending los que quedaron en processing y programa el barrido (5 s) y el chequeo (1 min)', async () => {
    await startWebhookWorker();
    expect(boundary.updateMany).toHaveBeenCalledWith({ status: 'processing' }, { $set: { status: 'pending' } });
    expect(boundary.schedule.mock.calls.map(([expression]) => expression)).toStrictEqual(['*/5 * * * * *', '* * * * *']);
  });

  it('el barrido agenda cada teléfono con pendientes', async () => {
    await startWebhookWorker();
    boundary.distinct.mockResolvedValue(['525511111111']);
    await scheduledTask({ expression: '*/5 * * * * *' })();
    expect(boundary.distinct).toHaveBeenCalledWith('waId', { status: 'pending' });
    await vi.waitFor(() => expect(boundary.claimNext).toHaveBeenCalled());
  });

  it.each([
    ['el barrido', '*/5 * * * * *', () => boundary.distinct.mockRejectedValue(new Error('Mongo caído'))],
    ['el chequeo de la cola', '* * * * *', () => boundary.countDocuments.mockRejectedValue(new Error('Mongo caído'))]
  ])('si falla %s → no lanza (se reintenta en la siguiente vuelta)', async (_label, expression, fail) => {
    await startWebhookWorker();
    fail();
    await expect(scheduledTask({ expression })()).resolves.toBeUndefined();
    // spec-25 punto 1 (:122 y :140): la falla ya no imprime nada.
    for (const spy of [logSpy, ...failureSpies]) expect(spy).not.toHaveBeenCalled();
  });

  it('el chequeo cuenta pending, processing y failed', async () => {
    await startWebhookWorker();
    await scheduledTask({ expression: '* * * * *' })();
    expect(boundary.countDocuments.mock.calls).toStrictEqual([[{ status: 'pending' }], [{ status: 'processing' }], [{ status: 'failed' }]]);
    // spec-25 "Se quedan": el conteo de la cola (:138) sigue imprimiéndose, sin datos personales.
    expect(loggedInfoLines()).toEqual(expect.arrayContaining([
      expect.objectContaining({ level: 'info', module: 'webhook-worker', message: '[webhookWorker] estado de la cola', pending: 0, processing: 0, failed: 0 })
    ]));
  });

  it('spec-25 "Se quedan": los huérfanos regresados a pending se siguen contando (:104), sin datos personales', async () => {
    boundary.updateMany.mockResolvedValue({ modifiedCount: 2 });
    await startWebhookWorker();
    expect(loggedInfoLines()).toEqual(expect.arrayContaining([
      expect.objectContaining({ level: 'info', module: 'webhook-worker', message: "[webhookWorker] 2 evento(s) huérfano(s) regresados a 'pending'" })
    ]));
  });
});

describe('scheduleProcessing · el drenado que falla', () => {
  it('falla Mongo al reclamar → no lanza y el teléfono queda libre (el siguiente agendado vuelve a drenar)', async () => {
    boundary.claimNext.mockRejectedValueOnce(new Error('Mongo caído'));
    scheduleProcessing('525522222222');
    await vi.waitFor(() => expect(boundary.claimNext).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setImmediate(resolve));
    scheduleProcessing('525522222222');
    await vi.waitFor(() => expect(boundary.claimNext).toHaveBeenCalledTimes(2));
    // spec-25 punto 1 (:88): el .catch del drenado ya no imprime el waId ni el error.
    for (const spy of [logSpy, ...failureSpies]) expect(spy).not.toHaveBeenCalled();
  });
});
