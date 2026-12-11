// El tope diario de archivos por número dentro de processIncomingMessage (spec-48 M6), con la descarga real de
// services/incomingMedia.service.ts. Frontera falsa: setup/escalera.setup.ts (Meta: getMediaUrl/downloadMedia; la suma
// de lo guardado y el aviso: inboundMediaQuota.service, probado aparte en inboundMediaQuota.service.test.ts).
// Esperados desde el spec y las respuestas del Implementador/Arquitecto:
// - no cabe (lo que queda es 0, Meta anuncia un `file_size` mayor o el corte de la descarga lo pasa) → no se guarda el
//   archivo; el mensaje se guarda con `mediaRejected: "DAILY_QUOTA"`, se avisa al cliente (el servicio decide si ya se
//   le avisó hoy) y el bot se detiene ahí: sin "No pudimos recibir tu foto", sin registro de campaña y sin escalera;
// - justo lo que queda sí cabe; la descarga se corta en lo que queda;
// - un fallo de la BD al sumar lo guardado sube (§9): no se descarga a ciegas.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import { expectNoOtherFlow, imageMsg, loadSubject, MEDIA_URL, MESSAGE_ID, PHONE_NUMBER_ID, WAID } from './helpers/incomingMessageFixtures.js';
import type { IncomingSubject } from './helpers/incomingMessage.types.js';

const NOW = 1_700_000_000_000;
let subject: IncomingSubject;

/** Lo que se guarda de una foto que no entró por el tope (con su caption y su tipo, sin archivo ni peso). */
const REJECTED_RECORD = { waId: WAID, text: 'APLICAR', type: 'image', messageId: MESSAGE_ID, mimeType: 'image/jpeg', caption: 'APLICAR', mediaRejected: 'DAILY_QUOTA' };

/** Una foto con una palabra de campaña en el caption (si el bot siguiera, la registraría). */
function photo() {
  return imageMsg({ id: 'img-tope', mime_type: 'image/jpeg', caption: 'APLICAR' });
}

/** No se guardó el archivo: se avisó al cliente y el bot se detuvo después de guardar el mensaje. */
function expectRejectedByDailyQuota(): void {
  const { m } = subject;
  expect(m.saveIncomingMessage.mock.calls).toStrictEqual([[REJECTED_RECORD]]);
  // spec-49 (corrección del Arquitecto): el aviso sale desde el número del negocio al que escribió el cliente.
  expect(m.notifyMediaQuotaReached.mock.calls).toStrictEqual([[{ waId: WAID, senderPhoneNumberId: PHONE_NUMBER_ID }]]);
  expect([m.recordCampaignTouch.mock.calls, m.sendText.mock.calls, m.sendButtons.mock.calls]).toStrictEqual([[], [], []]);
  expectNoOtherFlow(m);
}

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  subject = await loadSubject(incomingMocks);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('spec-48 · el archivo no cabe en el tope diario del número', () => {
  it('ya no le queda nada (0) → ni se le pide la URL a Meta ni se descarga; DAILY_QUOTA y el aviso', async () => {
    subject.m.remainingInboundMediaBytes.mockResolvedValue(0);
    await subject.run(photo());
    expect(subject.m.remainingInboundMediaBytes).toHaveBeenCalledWith({ waId: WAID, now: expect.any(Date) });
    expect([subject.m.getMediaUrl.mock.calls, subject.m.downloadMedia.mock.calls]).toStrictEqual([[], []]);
    expectRejectedByDailyQuota();
  });

  it('Meta anuncia un file_size mayor que lo que queda (1001 > 1000) → no se descarga; DAILY_QUOTA y el aviso', async () => {
    subject.m.remainingInboundMediaBytes.mockResolvedValue(1000);
    subject.m.getMediaUrl.mockResolvedValue({ url: MEDIA_URL, fileSize: 1001 });
    await subject.run(photo());
    expect(subject.m.downloadMedia).not.toHaveBeenCalled();
    expectRejectedByDailyQuota();
  });

  it('sin file_size, el corte por flujo lo pasa (OVER_QUOTA) → DAILY_QUOTA y el aviso', async () => {
    subject.m.remainingInboundMediaBytes.mockResolvedValue(1000);
    subject.m.downloadMedia.mockResolvedValue({ status: 'OVER_QUOTA' });
    await subject.run(photo());
    expect(subject.m.downloadMedia).toHaveBeenCalledWith({ mediaUrl: MEDIA_URL, filename: `${WAID}-${NOW}-img-tope.jpeg`, maxBytes: 1000 });
    expectRejectedByDailyQuota();
  });
});

describe('spec-48 · el archivo sí cabe', () => {
  it('Meta anuncia justo lo que queda (1000 = 1000) → se descarga con el corte en 1000 y sigue el bot', async () => {
    const { m, run } = subject;
    m.remainingInboundMediaBytes.mockResolvedValue(1000);
    m.getMediaUrl.mockResolvedValue({ url: MEDIA_URL, fileSize: 1000 });
    m.downloadMedia.mockResolvedValue({ status: 'DOWNLOADED', mediaUrl: `/uploads/${WAID}-${NOW}-img-tope.jpeg`, bytes: 1000 });
    await run(photo());
    expect(m.downloadMedia).toHaveBeenCalledWith({ mediaUrl: MEDIA_URL, filename: `${WAID}-${NOW}-img-tope.jpeg`, maxBytes: 1000 });
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({
      waId: WAID, text: 'APLICAR', type: 'image', messageId: MESSAGE_ID, mimeType: 'image/jpeg', caption: 'APLICAR',
      mediaUrl: `/uploads/${WAID}-${NOW}-img-tope.jpeg`, mediaBytes: 1000
    });
    expect([m.notifyMediaQuotaReached.mock.calls.length, m.recordCampaignTouch.mock.calls.length]).toStrictEqual([0, 1]);
  });

  it('la descarga falla por otra razón (FAILED) → no es el tope: sin aviso y el mensaje sin archivo ni marca', async () => {
    subject.m.downloadMedia.mockResolvedValue({ status: 'FAILED' });
    await subject.run(photo());
    expect(subject.m.notifyMediaQuotaReached).not.toHaveBeenCalled();
    expect(subject.m.saveIncomingMessage).toHaveBeenCalledWith({
      waId: WAID, text: 'APLICAR', type: 'image', messageId: MESSAGE_ID, mimeType: 'image/jpeg', caption: 'APLICAR'
    });
  });
});

describe('spec-48 · falla nuestra', () => {
  it('la BD falla al sumar lo guardado → el error sube; no se descarga nada', async () => {
    subject.m.remainingInboundMediaBytes.mockRejectedValue(new Error('Mongo caído'));
    await expect(subject.run(photo())).rejects.toThrow('Mongo caído');
    expect([subject.m.getMediaUrl.mock.calls, subject.m.downloadMedia.mock.calls]).toStrictEqual([[], []]);
  });
});
