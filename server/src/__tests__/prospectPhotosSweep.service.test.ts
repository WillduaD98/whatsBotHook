// Barrido del aviso de fotos faltantes (services/prospectPhotosSweep.service.ts y sus lecturas de prospect.service,
// spec-20 B). Frontera falsa: el modelo Prospect, el envío de WhatsApp, el historial (context.service) y node-cron; el
// barrido, sus filtros y el texto corren reales. Esperados desde spec-20:
// - "Aprobado por WD" y Diseño B: 1 minuto después de la última foto (PROSPECT_PHOTOS_NOTICE_DELAY_MS, 60 000, literal
//   §4), si van 1 o 2 fotos y aún no se avisó ese conteo, "Recibí {N} de 3 fotos. Te falta {1 foto | 2 fotos}.", guardado
//   en el historial. Reclamo atómico (photosNoticeCount = el conteo); una foto nueva cambia el conteo y vuelve a avisar.
// - "Inventario: decisiones" (1): cada 15 s (`*/15 * * * * *`); (2): sale del número por defecto (sin phoneNumberId).
// - "Precisiones" (a): una primera pasada al arrancar; si una pasada falla, incluida la primera, solo log.error sin PII
//   y el server arranca igual. Diseño B: si Meta rechaza el aviso, warn sin PII.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => {
  const candidatesLean = vi.fn((): Promise<object[]> => Promise.resolve([]));
  const claimedLean = vi.fn((): Promise<object | null> => Promise.resolve(null));
  return {
    candidatesLean,
    claimedLean,
    find: vi.fn((_filter: object, _projection: object) => ({ lean: candidatesLean })),
    findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean: claimedLean })),
    sendText: vi.fn((_input: object) => Promise.resolve('wamid.notice')),
    saveOutgoingMessage: vi.fn((_message: object) => Promise.resolve()),
    schedule: vi.fn((_expression: string, _task: () => Promise<void>) => ({}))
  };
});
vi.mock('../models/Prospect.js', () => ({ Prospect: { find: fakes.find, findOneAndUpdate: fakes.findOneAndUpdate } }));
vi.mock('../services/whatsappMessage.service.js', () => ({ sendText: fakes.sendText, sendButtons: vi.fn(), sendList: vi.fn() }));
vi.mock('../services/context.service.js', () => ({ saveOutgoingMessage: fakes.saveOutgoingMessage }));
vi.mock('node-cron', () => ({ default: { schedule: fakes.schedule } }));

import { startProspectPhotosSweep } from '../services/prospectPhotosSweep.service.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');
/** 60 000 ms antes de NOW: la última foto tiene que haber llegado en o antes de este momento. */
const CUTOFF = new Date('2026-12-08T11:59:00.000Z');
const WAID = '525512345678';
const PROSPECT_ID = new Types.ObjectId();
/** El filtro del aviso: en fotos, en curso, última foto antes del corte, 1 o 2 fotos y ese conteo sin avisar. */
const NOTICE_FILTER = {
  step: 'PHOTOS',
  outcome: 'EN_CURSO',
  lastPhotoAt: { $lte: CUTOFF },
  'businessPhotos.0': { $exists: true },
  'businessPhotos.2': { $exists: false },
  $expr: { $ne: ['$photosNoticeCount', { $size: '$businessPhotos' }] }
};
const PHOTO = { mediaUrl: '/uploads/f.jpg', hash: 'h1', kind: 'jpeg' };

beforeEach(() => {
  for (const fake of [fakes.find, fakes.findOneAndUpdate, fakes.sendText, fakes.saveOutgoingMessage, fakes.schedule]) fake.mockClear();
  fakes.candidatesLean.mockReset();
  fakes.candidatesLean.mockResolvedValue([]);
  fakes.claimedLean.mockReset();
  fakes.claimedLean.mockResolvedValue(null);
  fakes.sendText.mockResolvedValue('wamid.notice');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('startProspectPhotosSweep · arranque', () => {
  it('una primera pasada al arrancar y luego cada 15 s', async () => {
    await startProspectPhotosSweep();
    expect(fakes.find).toHaveBeenCalledTimes(1);
    expect(fakes.schedule).toHaveBeenCalledWith('*/15 * * * * *', expect.any(Function));
    expect(fakes.find.mock.invocationCallOrder[0]).toBeLessThan(fakes.schedule.mock.invocationCallOrder[0] ?? 0);
  });

  it('la primera pasada falla → no lanza (el server arranca igual), error sin PII y se programa igual', async () => {
    fakes.candidatesLean.mockRejectedValue(new Error(`Mongo caído ${WAID}`));
    await expect(startProspectPhotosSweep()).resolves.toBeUndefined();
    expect(fakes.schedule).toHaveBeenCalledTimes(1);
    expect(loggedLinesAt({ level: 'error' })).toMatchObject([{ module: 'prospect-photos-sweep' }]);
  });

  it('una pasada programada que falla → no lanza; la siguiente vuelve a intentar', async () => {
    await startProspectPhotosSweep();
    const [[, tick]] = fakes.schedule.mock.calls;
    fakes.candidatesLean.mockRejectedValueOnce(new Error('Mongo caído'));
    await expect(tick()).resolves.toBeUndefined();
    await tick();
    expect(fakes.find).toHaveBeenCalledTimes(3);
  });
});

describe('una pasada · a quién y qué se le avisa', () => {
  it('busca con el filtro del aviso (60 s, 1–2 fotos, conteo sin avisar) y solo trae el _id', async () => {
    await startProspectPhotosSweep();
    expect(fakes.find.mock.calls).toStrictEqual([[NOTICE_FILTER, { _id: 1 }]]);
  });

  it.each([
    [1, 'Recibí 1 de 3 fotos. Te falta 2 fotos.'],
    [2, 'Recibí 2 de 3 fotos. Te falta 1 foto.']
  ])('con %j foto(s) → reclamo atómico (photosNoticeCount = conteo) y el aviso, del número por defecto, al historial', async (count, text) => {
    fakes.candidatesLean.mockResolvedValue([{ _id: PROSPECT_ID }]);
    fakes.claimedLean.mockResolvedValue({ waId: WAID, businessPhotos: Array.from({ length: count }, () => PHOTO) });

    await startProspectPhotosSweep();

    expect(fakes.findOneAndUpdate.mock.calls).toStrictEqual([[
      { _id: PROSPECT_ID, ...NOTICE_FILTER },
      [{ $set: { photosNoticeCount: { $size: '$businessPhotos' } } }],
      // spec-39 (cambio declarado): mongoose 9 exige `updatePipeline: true` en cada escritura con pipeline.
      { returnDocument: 'after', projection: { waId: 1, businessPhotos: 1 }, updatePipeline: true }
    ]]);
    expect(fakes.sendText.mock.calls).toStrictEqual([[{ to: WAID, text, senderPhoneNumberId: undefined }]]);
    expect(fakes.saveOutgoingMessage.mock.calls).toStrictEqual([[{ waId: WAID, text, messageId: 'wamid.notice' }]]);
    expect(loggedLinesAt({ level: 'warn' })).toStrictEqual([]);
  });

  it('el reclamo pierde (otro ya avisó, llegó otra foto o salió de fotos) → no se manda nada', async () => {
    fakes.candidatesLean.mockResolvedValue([{ _id: PROSPECT_ID }]);
    await startProspectPhotosSweep();
    expect(fakes.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(fakes.sendText).not.toHaveBeenCalled();
  });

  it('un aviso por conteo: la segunda pasada con el mismo conteo ya no encuentra candidatos y no manda', async () => {
    fakes.candidatesLean.mockResolvedValueOnce([{ _id: PROSPECT_ID }]).mockResolvedValueOnce([]);
    fakes.claimedLean.mockResolvedValueOnce({ waId: WAID, businessPhotos: [PHOTO] });
    await startProspectPhotosSweep();
    const [[, tick]] = fakes.schedule.mock.calls;
    await tick();
    expect(fakes.sendText).toHaveBeenCalledTimes(1);
  });

  it('Meta rechaza el aviso → warn sin PII; no lanza y no se guarda en el historial', async () => {
    fakes.candidatesLean.mockResolvedValue([{ _id: PROSPECT_ID }]);
    fakes.claimedLean.mockResolvedValue({ waId: WAID, businessPhotos: [PHOTO] });
    fakes.sendText.mockRejectedValue(new Error('(#131047) Re-engagement message'));
    await expect(startProspectPhotosSweep()).resolves.toBeUndefined();
    const warns = loggedLinesAt({ level: 'warn' });
    expect(warns).toMatchObject([{ module: 'prospect-photos-sweep' }]);
    expect(JSON.stringify(warns)).not.toContain('5512345678');
    expect(fakes.saveOutgoingMessage).not.toHaveBeenCalled();
  });

  it('log de la pasada: solo cuántos avisos salieron (sin teléfonos)', async () => {
    fakes.candidatesLean.mockResolvedValue([{ _id: PROSPECT_ID }, { _id: new Types.ObjectId() }]);
    fakes.claimedLean.mockResolvedValueOnce({ waId: WAID, businessPhotos: [PHOTO] }).mockResolvedValueOnce(null);
    await startProspectPhotosSweep();
    const infos = vi.mocked(process.stdout.write).mock.calls.map(([chunk]) => JSON.parse(String(chunk)));
    expect(infos).toMatchObject([{ module: 'prospect-photos-sweep', count: 1 }]);
    expect(JSON.stringify(infos)).not.toContain('5512345678');
  });
});
