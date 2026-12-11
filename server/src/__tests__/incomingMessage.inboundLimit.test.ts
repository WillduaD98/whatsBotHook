// El tope de mensajes por número en el bot (spec-49 M5, aprobado por WD) dentro de processIncomingMessage, con el
// limitador real (utils/rateLimiter.ts, en memoria: cada caso lo carga de nuevo con `loadSubject`) y el aviso real
// (botNotice.service). Frontera falsa: setup/escalera.setup.ts y setup/funnel.setup.ts. Esperados del spec y de los
// bordes que confirmó el Arquitecto:
// - 20 mensajes por minuto por número; el 21 se guarda (se ve en el panel) pero el bot no lo procesa: sin campaña,
//   ubicación, escalera ni IA; el clic del anuncio y la entrada al embudo sí corren (Q6, van antes del corte);
// - un archivo de más no se baja (se guarda solo con su tipo);
// - el aviso "Recibimos muchos mensajes seguidos 🙏. Espera un momento y te respondemos." sale UNA vez por ventana (en
//   el 21) desde el número del negocio al que escribió el cliente (spec-49, corrección del Arquitecto) y queda en el
//   chat; del 22 en adelante, nada;
// - pasado el minuto, el bot contesta otra vez;
// - si Meta falla al mandar el aviso, no truena (§9) y el log no lleva el teléfono (§22).
// El 52 y el 521 cuentan juntos: se fija en rateLimiter.test.ts (el worker entrega el waId ya normalizado).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import { expectMainMenu, expectNoOtherFlow, imageMsg, loadSubject, MESSAGE_ID, PHONE_NUMBER_ID, textMsg, WAID } from './helpers/incomingMessageFixtures.js';
import type { IncomingSubject, RunTextsInput } from './helpers/incomingMessage.types.js';
import { loggedErrors } from './helpers/loggedLines.js';

const NOW = Date.parse('2026-12-11T18:00:00.000Z');
const NOTICE = 'Recibimos muchos mensajes seguidos 🙏. Espera un momento y te respondemos.';
const CLID = 'ARAkLmN0pQrStUvWxYz-tope';
let subject: IncomingSubject;

/** `count` textos "Hola" seguidos del número de prueba, en el mismo instante. */
async function runTexts(input: RunTextsInput): Promise<void> {
  for (let sent = 0; sent < input.count; sent += 1) await subject.run(textMsg('Hola'));
}

/** Borra lo que registraron los colaboradores falsos (sin tocar lo que responden). */
function clearCalls(): void {
  for (const fake of Object.values(subject.m)) fake.mockClear();
  for (const fake of Object.values(funnelDb)) fake.mockClear();
}

/** El bot no hizo nada con el mensaje después de guardarlo (ni campaña, ni ubicación, ni escalera, ni IA). */
function expectNotProcessed(): void {
  const { m } = subject;
  expect([m.getActiveCampaignKeywords.mock.calls, m.recordCampaignTouch.mock.calls, m.routeUnknownText.mock.calls]).toStrictEqual([[], [], []]);
  expect([m.sendButtons.mock.calls, m.updateConversationState.mock.calls, m.registerUnknownMessage.mock.calls]).toStrictEqual([[], [], []]);
  expectNoOtherFlow(m);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  subject = await loadSubject(incomingMocks);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('spec-49 M5 · 20 por minuto por número', () => {
  it('los 20 primeros del minuto los atiende el bot (el menú principal a cada uno)', async () => {
    await runTexts({ count: 20 });
    expect([subject.m.saveIncomingMessage.mock.calls.length, subject.m.sendButtons.mock.calls.length, subject.m.sendText.mock.calls.length]).toStrictEqual([20, 20, 0]);
  });

  it('el 21 (del anuncio) se guarda, corren el clic del anuncio y el embudo, sale el aviso una vez y el bot no lo procesa', async () => {
    await runTexts({ count: 20 });
    clearCalls();
    await subject.run({ ...textMsg('Hola'), referral: { source_type: 'ad', source_id: '120200000000000001', ctwa_clid: CLID } });
    const { m } = subject;
    expect(m.saveIncomingMessage.mock.calls).toStrictEqual([[{ waId: WAID, text: 'Hola', type: 'text', messageId: MESSAGE_ID }]]);
    expect(funnelDb.referralUpdateOne).toHaveBeenCalledTimes(1);
    expect(funnelDb.leadExists).toHaveBeenCalledTimes(1);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, senderPhoneNumberId: PHONE_NUMBER_ID, text: NOTICE }]]);
    expect(m.saveOutgoingMessage.mock.calls).toStrictEqual([[{ waId: WAID, text: NOTICE, messageId: 'wamid-out-text' }]]);
    expectNotProcessed();
  });

  it('el 22 y el 23 del mismo minuto → se guardan, sin aviso y sin procesar', async () => {
    await runTexts({ count: 21 });
    clearCalls();
    await runTexts({ count: 2 });
    const { m } = subject;
    expect(m.saveIncomingMessage).toHaveBeenCalledTimes(2);
    expect([m.sendText.mock.calls, m.saveOutgoingMessage.mock.calls]).toStrictEqual([[], []]);
    expectNotProcessed();
  });

  it('una foto de más → no se pide a Meta ni se baja: se guarda solo con su tipo, y no se procesa', async () => {
    await runTexts({ count: 20 });
    clearCalls();
    await subject.run(imageMsg({ id: 'img-de-mas', mime_type: 'image/jpeg', caption: 'APLICAR' }));
    const { m } = subject;
    expect([m.getMediaUrl.mock.calls, m.downloadMedia.mock.calls, m.remainingInboundMediaBytes.mock.calls]).toStrictEqual([[], [], []]);
    expect(m.saveIncomingMessage.mock.calls).toStrictEqual([[{ waId: WAID, text: 'APLICAR', type: 'image', messageId: MESSAGE_ID, caption: 'APLICAR' }]]);
    expectNotProcessed();
  });

  it('pasado el minuto, el bot contesta otra vez (y sin aviso)', async () => {
    await runTexts({ count: 22 });
    vi.setSystemTime(NOW + 60_000);
    clearCalls();
    await runTexts({ count: 1 });
    expectMainMenu(subject.m);
    expect(subject.m.sendText).not.toHaveBeenCalled();
  });

  it('en la ventana siguiente, el 21 vuelve a llevar su aviso (una vez por ventana)', async () => {
    await runTexts({ count: 21 });
    vi.setSystemTime(NOW + 60_000);
    clearCalls();
    await runTexts({ count: 22 });
    expect(subject.m.sendText.mock.calls).toStrictEqual([[{ to: WAID, senderPhoneNumberId: PHONE_NUMBER_ID, text: NOTICE }]]);
  });

  it('Meta falla al mandar el aviso → no truena, el mensaje quedó guardado, el aviso no queda en el chat y el log no lleva el teléfono', async () => {
    await runTexts({ count: 20 });
    clearCalls();
    subject.m.sendText.mockRejectedValueOnce(new Error(`Meta rechazó el envío a ${WAID}`));
    await expect(subject.run(textMsg('Hola'))).resolves.toBeUndefined();
    expect([subject.m.saveIncomingMessage.mock.calls.length, subject.m.saveOutgoingMessage.mock.calls]).toStrictEqual([1, []]);
    expect(loggedErrors()).toStrictEqual([expect.objectContaining({ level: 'error' })]);
    expect(JSON.stringify(loggedErrors())).not.toMatch(/5512345678/);
    expectNotProcessed();
  });
});
