// Salidas de la cola de atención y su barrido periódico (services/asesorQueue.service.ts y asesorSweep.service.ts,
// spec-14 A4a ronda 3). Frontera falsa: setup/asesorSweep.setup.ts (Conversation y node-cron). Esperados desde spec-14
// "A4: alcance final aprobado" punto 4 (WD 2026-12-07): liberación al llegar el siguiente mensaje (atómica) + barrido
// con node-cron; un solo constructor del filtro de vencido; sin mensaje. Corrección P2(i): al llegar un mensaje y en el
// barrido solo salen las solicitudes nuevas; la cola vieja (sin solicitud) la limpia migrate:asesor con el OK de WD.
// "Ronda 3, arranque": la primera pasada va al arrancar; si falla, el server no arranca; el barrido es idempotente.
// Cada 10 minutos: spec-14 "Barrido cada 10 min (decisión del Arquitecto)", dentro del rango 5–15 del especialista.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countExpiredQueue, releaseExpiredAttention, releaseExpiredQueue } from '../services/asesorQueue.service.js';
import { startAsesorSweep } from '../services/asesorSweep.service.js';
import { buildAsesorExpiredFilter, buildAsesorReleaseUpdate } from '../services/asesorQueuePipeline.js';
import { resetSweepBoundary, sweepBoundary as db } from './helpers/asesorSweepMocks.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');

beforeEach(() => {
  resetSweepBoundary();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('releaseExpiredAttention · al llegar el mensaje de esa persona', () => {
  it('una sola escritura: su waId normalizado + el filtro de vencida (solo solicitudes) y la liberación', async () => {
    db.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
    expect(await releaseExpiredAttention({ waId: '5215512345678' })).toBe(true);
    expect(db.updateOne.mock.calls).toStrictEqual([[
      { waId: '525512345678', ...buildAsesorExpiredFilter({ now: NOW, onlyRequests: true }) },
      buildAsesorReleaseUpdate({ now: NOW })
    ]]);
  });

  it('no había vencido (no cambió nada) → false', async () => {
    expect(await releaseExpiredAttention({ waId: '525512345678' })).toBe(false);
  });
});

describe('releaseExpiredQueue / countExpiredQueue · todas las vencidas', () => {
  it.each([true, false])('onlyRequests %j → updateMany con ese filtro; devuelve cuántas salieron', async (onlyRequests) => {
    db.updateMany.mockResolvedValue({ acknowledged: true, matchedCount: 3, modifiedCount: 3 });
    expect(await releaseExpiredQueue({ onlyRequests })).toBe(3);
    expect(db.updateMany.mock.calls).toStrictEqual([[buildAsesorExpiredFilter({ now: NOW, onlyRequests }), buildAsesorReleaseUpdate({ now: NOW })]]);
  });

  it('countExpiredQueue (migrate:asesor en seco) → cuenta con el mismo filtro, sin escribir', async () => {
    db.countDocuments.mockResolvedValue(333);
    expect(await countExpiredQueue({ onlyRequests: false })).toBe(333);
    expect(db.countDocuments).toHaveBeenCalledWith(buildAsesorExpiredFilter({ now: NOW, onlyRequests: false }));
    expect(db.updateMany).not.toHaveBeenCalled();
  });
});

describe('startAsesorSweep · barrido', () => {
  it('primera pasada al arrancar (solo solicitudes) y luego se programa cada 10 minutos', async () => {
    await startAsesorSweep();
    expect(db.updateMany).toHaveBeenCalledWith(buildAsesorExpiredFilter({ now: NOW, onlyRequests: true }), expect.anything());
    expect(db.schedule).toHaveBeenCalledWith('*/10 * * * *', expect.any(Function));
    const [firstPass = Number.POSITIVE_INFINITY] = db.updateMany.mock.invocationCallOrder;
    const [scheduled = Number.NEGATIVE_INFINITY] = db.schedule.mock.invocationCallOrder;
    expect(scheduled).toBeGreaterThan(firstPass);
  });

  it('falla la primera pasada → el error sube (el server no arranca) y no se programa', async () => {
    db.updateMany.mockRejectedValue(new Error('Mongo caído'));
    await expect(startAsesorSweep()).rejects.toThrow('Mongo caído');
    expect(db.schedule).not.toHaveBeenCalled();
  });

  it('un tick que falla → se loguea sin lanzar; el siguiente vuelve a intentar', async () => {
    await startAsesorSweep();
    const [[, tick]] = db.schedule.mock.calls;
    db.updateMany.mockRejectedValueOnce(new Error('Mongo caído'));
    await expect(tick()).resolves.toBeUndefined();
    expect(loggedLinesAt({ level: 'error' }).map((line) => line.module)).toStrictEqual(['asesor-sweep']);
    db.updateMany.mockResolvedValue({ acknowledged: true, matchedCount: 2, modifiedCount: 2 });
    await tick();
    expect(db.updateMany).toHaveBeenCalledTimes(3);
  });

  it('un tick que libera → log info solo con el número (sin teléfonos)', async () => {
    await startAsesorSweep();
    const [[, tick]] = db.schedule.mock.calls;
    db.updateMany.mockResolvedValue({ acknowledged: true, matchedCount: 2, modifiedCount: 2 });
    await tick();
    const infos = vi.mocked(process.stdout.write).mock.calls.map(([chunk]) => JSON.parse(String(chunk)));
    expect(infos).toStrictEqual([expect.objectContaining({ module: 'asesor-sweep', released: 2 })]);
  });
});
