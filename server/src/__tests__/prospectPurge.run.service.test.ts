// Borrado de la limpieza de prospectos inactivos (runProspectPurge, services/prospectPurge.service.ts, spec-34), sobre
// la BD falsa de setup/prospectPurge.setup.ts. Esperados desde el spec y sus decisiones:
// - (a) 30×24 h exactas desde la última actividad: último mensaje el 01/11 23:00 MX (02/11 05:00 UTC) → se borra desde
//   el 01/12 23:00 MX (02/12 05:00 UTC); a los 29 días o 1 ms antes, no;
// - última actividad = la más reciente entre su último mensaje, el último del equipo (`lastTeamMessageAt`) y el último
//   saliente con plantilla; un saliente del bot sin plantilla no cuenta;
// - si nunca escribió, cuenta desde que se creó la conversación;
// - se borra todo lo suyo (en los dos formatos del teléfono) y sus archivos; los eventos a Meta terminados también (D2);
// - antes de borrar se guarda UN registro anónimo (clave: la conversación); dos corridas no lo duplican;
// - una persona que falla no frena a las demás y el log solo lleva su id interno.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runProspectPurge } from '../services/prospectPurge.service.js';
import { loggedInfoLines, loggedLinesAt } from './helpers/loggedLines.js';
import { givenConversation, givenMessage, hasConversation, leftoversOf, purgeDb } from './helpers/prospectPurgeDb.js';
import { PURGE_CONVERSATION, PURGE_FULL_NAME, PURGE_WAID } from './helpers/prospectPurgeFixtures.js';
import { purgeMedia } from './helpers/prospectPurgeMocks.js';
import { ACTIVE_WAID, givenActivePerson, givenInactivePerson } from './helpers/prospectPurgeSeeds.js';

/** 30×24 h exactas después de su último mensaje (01/12 23:00 MX). */
const AT_30_DAYS = '2026-12-02T05:00:00.000Z';

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  givenInactivePerson();
  givenActivePerson();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('runProspectPurge · los 30 días', () => {
  it.each([
    ['29 días', '2026-12-01T05:00:00.000Z'],
    ['1 ms antes de los 30 días', '2026-12-02T04:59:59.999Z']
  ])('a los %s → no se borra nada ni se guarda registro', async (_label, now) => {
    expect(await runProspectPurge({ now: new Date(now) })).toBe(0);
    expect([hasConversation({ waId: PURGE_WAID }), purgeDb.archives, purgeMedia.deleteMediaFiles.mock.calls]).toStrictEqual([true, [], []]);
  });

  it('a los 30 días exactos → se borra todo lo suyo (también lo guardado con 521 y los eventos a Meta terminados); la otra persona queda', async () => {
    const activeBefore = leftoversOf({ waId: ACTIVE_WAID });
    expect(await runProspectPurge({ now: new Date(AT_30_DAYS) })).toBe(1);
    expect(leftoversOf({ waId: PURGE_WAID })).toStrictEqual({});
    expect(purgeDb.messages.map((message) => message.waId)).toStrictEqual([ACTIVE_WAID]);
    expect(leftoversOf({ waId: ACTIVE_WAID })).toStrictEqual(activeBefore);
  });

  it('se borran sus archivos: el del chat, las fotos del negocio y el comprobante', async () => {
    await runProspectPurge({ now: new Date(AT_30_DAYS) });
    expect(purgeMedia.deleteMediaFiles.mock.calls).toStrictEqual([
      [{ mediaUrls: ['/uploads/chat-ine.jpg', '/uploads/purge-fachada.jpg', '/uploads/purge-interior.jpg', '/uploads/purge-comprobante.pdf'] }]
    ]);
  });

  it('nunca escribió (solo el bot le habló) → cuenta desde que se creó la conversación', async () => {
    const createdAt = new Date('2026-11-10T16:00:00.000Z');
    givenConversation({ waId: '525533334444', createdAt, lastUserInteractionAt: createdAt });
    givenMessage({ waId: '525533334444', direction: 'outgoing' });
    await runProspectPurge({ now: new Date('2026-12-10T15:59:59.999Z') });
    expect(hasConversation({ waId: '525533334444' })).toBe(true);
    await runProspectPurge({ now: new Date('2026-12-10T16:00:00.000Z') });
    expect(leftoversOf({ waId: '525533334444' })).toStrictEqual({});
  });
});

describe('runProspectPurge · la actividad del equipo cuenta', () => {
  it('el equipo le escribió el 20/11 → a los 30 días de SU mensaje no se borra; a los 30 del equipo, sí', async () => {
    const conversation = purgeDb.conversations.find((doc) => doc.waId === PURGE_WAID);
    if (conversation) conversation.lastTeamMessageAt = new Date('2026-11-20T18:00:00.000Z');
    await runProspectPurge({ now: new Date(AT_30_DAYS) });
    expect(hasConversation({ waId: PURGE_WAID })).toBe(true);
    await runProspectPurge({ now: new Date('2026-12-20T18:00:00.000Z') });
    expect(hasConversation({ waId: PURGE_WAID })).toBe(false);
  });

  it('un saliente con plantilla después de su último mensaje → no se borra', async () => {
    givenMessage({ waId: PURGE_WAID, direction: 'outgoing', metadata: { template: 'recordatorio_pago' }, createdAt: new Date('2026-11-15T18:00:00.000Z') });
    await runProspectPurge({ now: new Date(AT_30_DAYS) });
    expect([hasConversation({ waId: PURGE_WAID }), purgeDb.archives]).toStrictEqual([true, []]);
  });

  it('un saliente del bot sin plantilla después de su último mensaje → no cuenta: se borra', async () => {
    givenMessage({ waId: PURGE_WAID, direction: 'outgoing', createdAt: new Date('2026-11-15T18:00:00.000Z') });
    await runProspectPurge({ now: new Date(AT_30_DAYS) });
    expect(hasConversation({ waId: PURGE_WAID })).toBe(false);
  });
});

describe('runProspectPurge · el registro de análisis', () => {
  it('se guarda uno, anónimo: fechas, origen, embudo, solicitud, lugar por nombre, marcas, negocio y cuándo se borró', async () => {
    await runProspectPurge({ now: new Date(AT_30_DAYS) });
    expect(purgeDb.archives).toStrictEqual([
      {
        conversationId: PURGE_CONVERSATION._id,
        arrivedAt: new Date('2026-10-01T16:00:00.000Z'),
        lastActivityAt: new Date('2026-11-02T05:00:00.000Z'),
        origin: 'AD',
        firstCampaignKeyword: 'CREDITO',
        lastCampaignKeyword: 'NEGOCIO',
        funnelStage: 'CALIFICANDO',
        lostReason: null,
        stageBeforeLost: null,
        prospectStep: 'PHOTOS',
        prospectOutcome: 'EN_CURSO',
        amount: 5000,
        termWeeks: 8,
        weeklyPayment: 750,
        stateName: 'Guanajuato',
        cityName: 'León',
        zoneName: 'León Centro',
        coverageKind: 'CON_COBERTURA',
        flags: ['UBICACION_FUERA_DE_CIUDAD'],
        hasBusiness: true,
        businessAge: 'DE_1_A_3_ANOS',
        isMainActivity: true,
        openDays: 'LUNES_A_SABADO',
        businessDescription: 'Tienda de abarrotes',
        purgedAt: new Date('2026-12-02T05:00:00.000Z')
      }
    ]);
    const written = JSON.stringify(purgeDb.archives);
    for (const personal of [PURGE_FULL_NAME, '5598765432', 'purge-fachada', '21.125', '-101.686']) expect(written).not.toContain(personal);
  });

  it('se corre dos veces → un solo registro; la segunda no borra a nadie', async () => {
    await runProspectPurge({ now: new Date(AT_30_DAYS) });
    expect(await runProspectPurge({ now: new Date('2026-12-03T05:00:00.000Z') })).toBe(0);
    expect(purgeDb.archives.map((archive) => archive.purgedAt)).toStrictEqual([new Date('2026-12-02T05:00:00.000Z')]);
  });

  it('falla a medias (los archivos) → queda su registro y sus datos; la siguiente corrida termina sin duplicar ni cambiar el registro', async () => {
    purgeMedia.deleteMediaFiles.mockRejectedValueOnce(new Error('disco no disponible'));
    expect(await runProspectPurge({ now: new Date(AT_30_DAYS) })).toBe(0);
    expect([hasConversation({ waId: PURGE_WAID }), purgeDb.archives.length]).toStrictEqual([true, 1]);
    // El reclamo dura 10 min: la corrida del día siguiente ya la puede tomar.
    expect(await runProspectPurge({ now: new Date('2026-12-03T05:00:00.000Z') })).toBe(1);
    expect(leftoversOf({ waId: PURGE_WAID })).toStrictEqual({});
    expect(purgeDb.archives.map((archive) => archive.purgedAt)).toStrictEqual([new Date('2026-12-02T05:00:00.000Z')]);
  });
});

describe('runProspectPurge · varias instancias y fallas', () => {
  it('otra instancia la reclamó y su reclamo no vence → esta corrida no la toca; vencido, sí', async () => {
    const conversation = purgeDb.conversations.find((doc) => doc.waId === PURGE_WAID);
    if (conversation) conversation.purgeClaimedUntil = new Date('2026-12-02T05:05:00.000Z');
    expect(await runProspectPurge({ now: new Date(AT_30_DAYS) })).toBe(0);
    expect(purgeDb.archives).toStrictEqual([]);
    expect(await runProspectPurge({ now: new Date('2026-12-02T05:05:00.000Z') })).toBe(1);
  });

  // spec-34 ronda 2 (B3, caso del Revisor): el borrado final usa el mismo filtro del reclamo.
  it('el equipo le escribe entre el reclamo y el borrado de la conversación → la conversación se queda', async () => {
    purgeMedia.deleteMediaFiles.mockImplementationOnce(() => {
      const conversation = purgeDb.conversations.find((doc) => doc.waId === PURGE_WAID);
      if (conversation) conversation.lastTeamMessageAt = new Date('2026-12-02T05:00:00.500Z');
      return Promise.resolve();
    });
    expect(await runProspectPurge({ now: new Date(AT_30_DAYS) })).toBe(0);
    expect(hasConversation({ waId: PURGE_WAID })).toBe(true);
  });

  it('una persona falla → las demás se borran; el aviso solo lleva su id interno (sin teléfono ni nombre)', async () => {
    const otherId = new Types.ObjectId('64b7f0c2a1b2c3d4e5f67999');
    givenConversation({ _id: otherId, waId: '525533334444', lastUserInteractionAt: new Date('2026-11-01T18:00:00.000Z') });
    purgeMedia.deleteMediaFiles.mockRejectedValueOnce(new Error('disco no disponible'));
    expect(await runProspectPurge({ now: new Date(AT_30_DAYS) })).toBe(1);
    expect([hasConversation({ waId: PURGE_WAID }), hasConversation({ waId: '525533334444' })]).toStrictEqual([true, false]);
    const warnings = loggedLinesAt({ level: 'warn' });
    expect(warnings.map((line) => [line.module, line.conversationId])).toStrictEqual([['prospect-purge', '64b7f0c2a1b2c3d4e5f67001']]);
    expect(JSON.stringify(warnings)).not.toContain('5598765432');
  });

  it('el log de la corrida solo lleva conteos', async () => {
    await runProspectPurge({ now: new Date(AT_30_DAYS) });
    expect(loggedInfoLines().map(({ module, message, purged, batches }) => ({ module, message, purged, batches }))).toStrictEqual([
      { module: 'prospect-purge', message: 'Limpieza de prospectos inactivos', purged: 1, batches: 1 }
    ]);
  });
});
