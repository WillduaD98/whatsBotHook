// Aviso del Embudo de la limpieza de prospectos inactivos (previewProspectPurge, services/prospectPurge.service.ts,
// spec-34), sobre la BD falsa de setup/prospectPurge.setup.ts. Esperados desde el spec y sus decisiones:
// - (d) cuenta a quienes se borrarán en los próximos 7 días: última actividad ≤ ahora − 23×24 h, INCLUIDOS los que ya
//   pasaron de 30 y siguen sin borrarse; con la misma regla del borrado (los protegidos no cuentan);
// - separado por etapa del embudo; sin tarjeta → "SIN_ETAPA" (la tarjeta se encuentra aunque esté guardada con 521);
// - dice si el borrado está encendido (`PROSPECT_PURGE_ENABLED`, apagado por defecto) y nunca borra nada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { previewProspectPurge } from '../services/prospectPurge.service.js';
import { leadOf } from './helpers/funnelFixtures.js';
import { givenConversation, leftoversOf, purgeDb } from './helpers/prospectPurgeDb.js';
import { PURGE_WAID } from './helpers/prospectPurgeFixtures.js';
import { purgeEnv, purgeMedia } from './helpers/prospectPurgeMocks.js';
import { givenActivePerson, givenInactivePerson } from './helpers/prospectPurgeSeeds.js';

/** 23×24 h exactas después del último mensaje de la persona inactiva (02/11 05:00 UTC). */
const AT_23_DAYS = '2026-11-25T05:00:00.000Z';

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  givenInactivePerson();
  givenActivePerson();
});

// vitest 4 (spec-39): sin restaurar, cada `vi.spyOn` del caso siguiente reusa el mismo espía y sus llamadas se
// acumulan (los logs de un caso aparecían en otro). Solo se restauran los espías; los `vi.fn` se reinician arriba.
afterEach(() => {
  vi.restoreAllMocks();
});

describe('previewProspectPurge · cuántos se borrarán en 7 días', () => {
  it('1 ms antes de los 23 días → nadie', async () => {
    expect(await previewProspectPurge({ now: new Date('2026-11-25T04:59:59.999Z') })).toStrictEqual({ enabled: false, total: 0, byStage: [] });
  });

  it('a los 23 días exactos → ella, con su etapa; la activa no', async () => {
    expect(await previewProspectPurge({ now: new Date(AT_23_DAYS) })).toStrictEqual({
      enabled: false,
      total: 1,
      byStage: [{ stage: 'CALIFICANDO', count: 1 }]
    });
  });

  it('incluye a los que ya pasaron de 30 días; separa por etapa (tarjeta guardada con 521; sin tarjeta → SIN_ETAPA)', async () => {
    givenConversation({ waId: '525533334444', lastUserInteractionAt: new Date('2026-11-10T18:00:00.000Z') });
    purgeDb.leads.push(leadOf({ stage: 'CALIFICANDO', waId: '5215533334444' }));
    givenConversation({ waId: '525566667777', lastUserInteractionAt: new Date('2026-11-12T18:00:00.000Z') });
    givenConversation({ waId: '525588889999', lastUserInteractionAt: new Date('2026-11-13T18:00:00.000Z') });
    givenConversation({ waId: '525500001111', lastUserInteractionAt: new Date('2026-11-13T18:00:00.000Z') });
    expect(await previewProspectPurge({ now: new Date('2026-12-06T18:00:00.000Z') })).toStrictEqual({
      enabled: false,
      total: 5,
      byStage: [
        { stage: 'SIN_ETAPA', count: 3 },
        { stage: 'CALIFICANDO', count: 2 }
      ]
    });
  });

  it('un protegido (perfil del piloto) no cuenta', async () => {
    purgeDb.clienteCreditos.push({ waId: PURGE_WAID });
    expect(await previewProspectPurge({ now: new Date(AT_23_DAYS) })).toStrictEqual({ enabled: false, total: 0, byStage: [] });
  });

  it('con el borrado encendido → enabled true', async () => {
    purgeEnv.prospectPurgeEnabled = true;
    expect((await previewProspectPurge({ now: new Date(AT_23_DAYS) })).enabled).toBe(true);
  });

  it('nunca borra ni guarda registro, aunque ya pasaran los 30 días', async () => {
    const before = leftoversOf({ waId: PURGE_WAID });
    await previewProspectPurge({ now: new Date('2026-12-06T18:00:00.000Z') });
    expect([leftoversOf({ waId: PURGE_WAID }), purgeDb.archives, purgeMedia.deleteMediaFiles.mock.calls]).toStrictEqual([before, [], []]);
  });
});
