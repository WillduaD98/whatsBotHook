// Barrido diario de la limpieza de prospectos inactivos (services/prospectPurgeSweep.service.ts, spec-34), sobre la
// frontera falsa de setup/prospectPurge.setup.ts (node-cron: el tic se corre a mano). Esperados desde el spec y WD:
// - "se sube apagado": sin PROSPECT_PURGE_ENABLED no se programa ni se borra nada, y lo dice una vez en el log;
// - encendido: todos los días a las 03:00 en hora de México; cada tic borra a quien lleva 30 días sin actividad.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startProspectPurgeSweep } from '../services/prospectPurgeSweep.service.js';
import { sweepBoundary } from './helpers/asesorSweepMocks.js';
import { loggedInfoLines } from './helpers/loggedLines.js';
import { hasConversation } from './helpers/prospectPurgeDb.js';
import { PURGE_WAID } from './helpers/prospectPurgeFixtures.js';
import { purgeEnv } from './helpers/prospectPurgeMocks.js';
import { givenInactivePerson } from './helpers/prospectPurgeSeeds.js';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  givenInactivePerson();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('startProspectPurgeSweep', () => {
  it('apagado (por defecto) → no se programa; el log lo dice una vez', () => {
    startProspectPurgeSweep();
    expect(sweepBoundary.schedule).not.toHaveBeenCalled();
    expect(loggedInfoLines().map(({ module, message }) => ({ module, message }))).toStrictEqual([
      { module: 'prospect-purge-sweep', message: 'Limpieza de prospectos apagada' }
    ]);
  });

  it('encendido → todos los días a las 03:00 de México; el tic borra a quien lleva 30 días', async () => {
    purgeEnv.prospectPurgeEnabled = true;
    startProspectPurgeSweep();
    expect(sweepBoundary.schedule).toHaveBeenCalledWith('0 3 * * *', expect.any(Function), { timezone: 'America/Mexico_City' });
    vi.setSystemTime(new Date('2026-12-02T09:00:00.000Z'));
    const [[, tick] = []] = sweepBoundary.schedule.mock.calls;
    await tick?.();
    expect(hasConversation({ waId: PURGE_WAID })).toBe(false);
  });
});
