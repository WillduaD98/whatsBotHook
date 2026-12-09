// Caracterización del comprobante de pago y de los botones de pago del piloto (spec-05 Fase 1b; inventario C13–C16,
// C18–C22 y P1–P6). Fija el comportamiento ACTUAL, rarezas incluidas ("rareza #N" del inventario); la Fase 2 cambia
// a propósito algunos esperados y lo declara. Corren reales cliente.flow, pilotoPago.flow, attention.flow,
// context.service, paymentProof.service, clienteCredito.service, credit.service y los puros; solo se aísla la
// frontera (modelos, envío de WhatsApp, config y la pausa entre mensajes). Textos copiados del código.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Frontera aislada: setup/clientes.setup.ts (proyecto vitest "clientes", spec-03c).
import * as harness from './helpers/clienteModuleMocks.js';
import { enterClienteMenu, enterReceiptWithCredit, handleClienteFlow, sendPaymentData } from '../flows/cliente.flow.js';
import { handlePilotoPaymentButton, receiveLinkedReceipt } from '../flows/pilotoPago.flow.js';
import { formatClienteDisplayName } from '../mappers/clienteMessages.mapper.js';
import { ATTENTION_REASON_QUESTION, expectAttentionStarted } from './helpers/attentionExpectations.js';
import type { ClienteFlowTestInput, FakeClienteCredito, FakeCredit } from './helpers/clienteModule.types.js';
import { PHONE_NUMBER_ID, SEND_OPTS, WAID } from './helpers/incomingMessageFixtures.js';

const { clienteMocks, OUT_IDS, savedMessages, statePatches, withCatalog } = harness;

const ESPERA_COMPROBANTE = 'CLIENTE:espera_comprobante';
const PENDIENTE = 'CLIENTE:comprobante_pendiente';
const ASK_COMPROBANTE = 'Envíame la foto o el PDF de tu comprobante de pago.';
const REENVIAR_BUTTON = { id: 'CLIENTE_REENVIAR_COMPROBANTE', title: 'Reenviar comprobante' };
const RECIBIDO = '✅ Recibimos tu comprobante. En breve lo validaremos.';
const EN_REVISION = '⏳ Tu comprobante sigue en revisión. En breve lo validaremos.';
/** Aviso a un cliente del piloto sin crédito activo (rareza #17; texto aprobado por WD el 2026-12-02, entra en E3). */
const NO_ACTIVE_CREDIT =
  'No encontramos un crédito ligado a este número de WhatsApp. Si ya eres cliente, toca 💳 Datos para pagar o 🧾 Ya pagué ' +
  'y escribe tu número de crédito (de 4 a 10 dígitos). Si no eres cliente, toca ↩️ Menú principal.'; // spec-21
/** Foto o PDF que no se pudo descargar (rareza #10). */
const MEDIA_NOT_RECEIVED = 'No pudimos recibir tu foto, intenta de nuevo';
const MEDIA_URL = '/api/media/525512345678-1-img.jpg';
const DATOS_PAGO_TEXTS = [
  'Cuenta CLABE a depositar: 012180001234567890',
  'Número de referencia (concepto): REF-123',
  '📋 Copia la CLABE y la referencia para tu transferencia. Con estas tu puedes realizar tu transferencia.'
];
const CREDIT: FakeCredit = { numeroCredito: '000123', nombre: 'Ana María Ruiz', clabe: '012180001234567890', referencia: 'REF-123', activo: true };
const PILOTO: FakeClienteCredito = { waId: WAID, numeroCredito: '000123', racha: 4, nivel: 2, limite: 8000, activo: true };

/** slots.cliente de un cliente ya verificado que tiene un comprobante en revisión. */
const VERIFIED_CLIENTE = { attempts: 0, numeroCredito: '000123', purpose: 'comprobante' };
/** _id que BD le da al comprobante nuevo (el que NO debe marcarse como regresado). */
const NEW_PROOF_ID = new Types.ObjectId('64b7f0c2a1b2c3d4e5f60799');

/**
 * Toca "Reenviar comprobante" con el comprobante en revisión y devuelve los slots que quedaron en BD (con la marca
 * de reenvío), para seguir el caso como lo haría la escalera con la conversación guardada. Limpia la frontera
 * después, para que el caso solo revise el paso siguiente.
 */
async function slotsAfterResendTap() {
  const persisted = { otro: 1, cliente: { ...VERIFIED_CLIENTE, replacesPending: true } };
  await run({ stage: PENDIENTE, type: 'interactive', text: 'Reenviar comprobante', interactiveBtnId: REENVIAR_BUTTON.id, slots: { otro: 1, cliente: VERIFIED_CLIENTE } });
  expect(statePatches()).toEqual([{ stage: ESPERA_COMPROBANTE, slots: persisted }]);
  harness.resetClienteMocks();
  return persisted;
}

/** Llama a la pieza real con el waId y el número que responde fijos. */
function run(input: ClienteFlowTestInput) {
  return handleClienteFlow({ waId: WAID, senderPhoneNumberId: PHONE_NUMBER_ID, ...input });
}

/** Textos enviados con `sendText`, en orden. */
function sentTexts(): unknown[] {
  return clienteMocks.sendText.mock.calls.map(([sent]) => sent.text);
}

beforeEach(() => {
  harness.resetClienteMocks();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('C13–C14 · CLIENTE:espera_comprobante', () => {
  it.each(['text', 'audio'])('C13 · %s → vuelve a pedir el comprobante sin guardar nada', async (type) => {
    await run({ stage: ESPERA_COMPROBANTE, type, text: '', slots: { cliente: { numeroCredito: '000123' } } });
    expect(sentTexts()).toEqual([ASK_COMPROBANTE]);
    expect(clienteMocks.paymentProofCreate).not.toHaveBeenCalled();
    expect(statePatches()).toEqual([]);
  });

  it.each(['image', 'document'])('rareza #10 (arreglada en E3): %s que no se pudo descargar → "No pudimos recibir tu foto…"', async (type) => {
    await run({ stage: ESPERA_COMPROBANTE, type, text: '', slots: { cliente: { numeroCredito: '000123' } } });
    expect(sentTexts()).toEqual([MEDIA_NOT_RECEIVED]);
    expect(clienteMocks.paymentProofCreate).not.toHaveBeenCalled();
    expect(statePatches()).toEqual([]);
  });

  it('#11/#13 (WD, E3 ronda 3): SIN haber tocado "Reenviar" (p. ej. el comprobante de la semana 2), solo se crea el nuevo; el anterior sigue pendiente', async () => {
    await run({ stage: ESPERA_COMPROBANTE, type: 'image', text: '', mediaUrl: MEDIA_URL, mimeType: 'image/jpeg', slots: { cliente: { numeroCredito: '000123' } } });
    // El nuevo se crea sin status: el modelo lo deja en 'pendiente' (default del schema).
    expect(clienteMocks.paymentProofCreate).toHaveBeenCalledWith({ waId: WAID, numeroCredito: '000123', mediaUrl: MEDIA_URL, mimeType: 'image/jpeg' });
    expect(clienteMocks.paymentProofFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it.each([false, 'true', 1])('#11 · la marca de reenvío solo cuenta si es true: replacesPending = %j → no reemplaza', async (replacesPending) => {
    await run({ stage: ESPERA_COMPROBANTE, type: 'image', text: '', mediaUrl: MEDIA_URL, slots: { cliente: { numeroCredito: '000123', replacesPending } } });
    expect(clienteMocks.paymentProofCreate).toHaveBeenCalledTimes(1);
    expect(clienteMocks.paymentProofFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it.each(['image', 'document'])('C14 · %s con mediaUrl → PaymentProof con su crédito, comprobante_pendiente y aviso con botón', async (type) => {
    const result = await run({ stage: ESPERA_COMPROBANTE, type, text: '', mediaUrl: MEDIA_URL, mimeType: 'image/jpeg', slots: { cliente: { numeroCredito: '000123' } } });
    expect(result).toEqual({ handled: true });
    expect(clienteMocks.paymentProofCreate).toHaveBeenCalledWith({ waId: WAID, numeroCredito: '000123', mediaUrl: MEDIA_URL, mimeType: 'image/jpeg' });
    expect(statePatches()).toEqual([{ stage: PENDIENTE }]);
    expect(clienteMocks.sendButtons.mock.calls).toEqual([[{ to: WAID, bodyText: RECIBIDO, buttons: [REENVIAR_BUTTON], ...SEND_OPTS }]]);
    expect(savedMessages()).toMatchObject([{ type: 'interactive', messageId: OUT_IDS.buttons, text: `${RECIBIDO}\n\nOpciones: Reenviar comprobante` }]);
  });

  it('C14 · el stage cambia ANTES de enviar el aviso (un reintento no duplica el comprobante)', async () => {
    await run({ stage: ESPERA_COMPROBANTE, type: 'image', text: '', mediaUrl: MEDIA_URL, slots: {} });
    const [patchOrder] = clienteMocks.conversationFindOneAndUpdate.mock.invocationCallOrder;
    const [sendOrder] = clienteMocks.sendButtons.mock.invocationCallOrder;
    expect(patchOrder).toBeLessThan(sendOrder);
  });
});

describe('C15–C16 · CLIENTE:comprobante_pendiente', () => {
  it('C15 · rareza #11 (WD, E3 ronda 3): "Reenviar comprobante" marca el reenvío en slots.cliente y pide otro directo; no toca PaymentProof', async () => {
    const result = await run({ stage: PENDIENTE, type: 'interactive', text: 'Reenviar comprobante', interactiveBtnId: REENVIAR_BUTTON.id, slots: { otro: 1, cliente: VERIFIED_CLIENTE } });
    expect(result).toEqual({ handled: true });
    expect(clienteMocks.paymentProofFindOneAndUpdate).not.toHaveBeenCalled();
    expect(clienteMocks.paymentProofCreate).not.toHaveBeenCalled();
    expect(statePatches()).toEqual([{ stage: ESPERA_COMPROBANTE, slots: { otro: 1, cliente: { ...VERIFIED_CLIENTE, replacesPending: true } } }]);
    expect(sentTexts()).toEqual([ASK_COMPROBANTE]);
  });

  it('#11 · reenviar y no mandar nada (otro texto en espera) → el anterior sigue pendiente', async () => {
    const slots = await slotsAfterResendTap();
    await run({ stage: ESPERA_COMPROBANTE, type: 'text', text: 'luego lo mando', slots });
    expect(clienteMocks.paymentProofFindOneAndUpdate).not.toHaveBeenCalled();
    expect(clienteMocks.paymentProofCreate).not.toHaveBeenCalled();
  });

  it('#11 · reenviar y mandar el nuevo → se crea el nuevo, DESPUÉS el anterior pendiente (no el nuevo) pasa a regresado y se quita la marca', async () => {
    const slots = await slotsAfterResendTap();
    clienteMocks.paymentProofCreate.mockResolvedValue({ _id: NEW_PROOF_ID });

    await run({ stage: ESPERA_COMPROBANTE, type: 'image', text: '', mediaUrl: MEDIA_URL, mimeType: 'image/jpeg', slots });

    expect(clienteMocks.paymentProofCreate).toHaveBeenCalledWith({ waId: WAID, numeroCredito: '000123', mediaUrl: MEDIA_URL, mimeType: 'image/jpeg' });
    expect(clienteMocks.paymentProofFindOneAndUpdate).toHaveBeenCalledWith(
      { waId: WAID, status: 'pendiente', _id: { $ne: NEW_PROOF_ID } },
      { $set: { status: 'regresado_por_cliente' } },
      { sort: { createdAt: -1 } }
    );
    expect(clienteMocks.paymentProofCreate.mock.invocationCallOrder[0]).toBeLessThan(clienteMocks.paymentProofFindOneAndUpdate.mock.invocationCallOrder[0]);
    expect(statePatches()).toEqual([{ stage: PENDIENTE, slots: { otro: 1, cliente: VERIFIED_CLIENTE } }]);
    expect(clienteMocks.sendButtons.mock.calls).toEqual([[{ to: WAID, bodyText: RECIBIDO, buttons: [REENVIAR_BUTTON], ...SEND_OPTS }]]);
  });

  it('#11 · reenviar y falla guardar el nuevo → el error sube y el anterior sigue pendiente', async () => {
    const slots = await slotsAfterResendTap();
    const dbError = new Error('connection lost');
    clienteMocks.paymentProofCreate.mockRejectedValue(dbError);

    await expect(run({ stage: ESPERA_COMPROBANTE, type: 'image', text: '', mediaUrl: MEDIA_URL, slots })).rejects.toBe(dbError);
    expect(clienteMocks.paymentProofFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('C16 · rareza #12: una foto nueva no se guarda; solo "sigue en revisión" con el botón', async () => {
    await run({ stage: PENDIENTE, type: 'image', text: '', mediaUrl: MEDIA_URL, slots: {} });
    expect(clienteMocks.paymentProofCreate).not.toHaveBeenCalled();
    expect(clienteMocks.sendButtons.mock.calls).toEqual([[{ to: WAID, bodyText: EN_REVISION, buttons: [REENVIAR_BUTTON], ...SEND_OPTS }]]);
  });
});

describe('C18–C22 · funciones exportadas de cliente.flow', () => {
  it('C18 · enterClienteMenu → stage CLIENTE:menu sin tocar slots y manda el menú de cliente', async () => {
    await enterClienteMenu({ waId: WAID, opts: SEND_OPTS });
    expect(statePatches()).toEqual([{ stage: 'CLIENTE:menu', lastIntent: 'CLIENTE' }]);
    expect(clienteMocks.sendButtons).toHaveBeenCalledTimes(1);
  });

  it('C19 · enterReceiptWithCredit → espera_comprobante con el crédito (sin verificar) y pide el comprobante', async () => {
    await enterReceiptWithCredit({ waId: WAID, opts: SEND_OPTS, baseSlots: { otro: 1, cliente: { attempts: 3 } }, creditNumber: '000123' });
    expect(statePatches()).toEqual([
      { stage: ESPERA_COMPROBANTE, lastIntent: 'CLIENTE', slots: { otro: 1, cliente: { attempts: 0, numeroCredito: '000123', purpose: 'comprobante' } } }
    ]);
    expect(sentTexts()).toEqual([ASK_COMPROBANTE]);
  });

  it.each([
    ['', ''],
    ['  Ana  ', 'Ana'],
    ['ana maría ruiz', 'ana M.'],
    ['ANA   MARIA', 'ANA M.']
  ])('C20 · formatClienteDisplayName(%j) → %j (vive en mappers/clienteMessages.mapper desde E3)', (text, expected) => {
    expect(formatClienteDisplayName({ text })).toBe(expected);
  });

  it('C21 · si Meta falla al mandar el menú de cliente, el mismo error sube; rareza #19 (arreglada en E3): sin console.error', async () => {
    const metaError = Object.assign(new Error('Request failed'), { response: { data: { error: { code: 131026 } } } });
    clienteMocks.sendButtons.mockRejectedValue(metaError);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(enterClienteMenu({ waId: WAID, opts: SEND_OPTS })).rejects.toBe(metaError);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('C22 · sendPaymentData manda CLABE, referencia e instrucción, cada uno guardado con su messageId (rareza #18)', async () => {
    await sendPaymentData({ waId: WAID, opts: SEND_OPTS, credit: { clabe: CREDIT.clabe, referencia: CREDIT.referencia } });
    expect(clienteMocks.sendText.mock.calls).toEqual(DATOS_PAGO_TEXTS.map((text) => [{ to: WAID, text, ...SEND_OPTS }]));
    expect(savedMessages().map((message) => [message.text, message.messageId])).toEqual(DATOS_PAGO_TEXTS.map((text) => [text, OUT_IDS.text]));
  });
});

describe('P1–P4 · handlePilotoPaymentButton', () => {
  // spec-14 A4a punto 1 (WD 2026-12-07): "Necesito ayuda" entra a la atención personalizada. Para saber si ya tenemos
  // su nombre se consulta su crédito (antes no se consultaba el piloto). Entrar cierra el prospecto en curso (spec-11).
  it('P1 · "Necesito ayuda" de un cliente con crédito → atención personalizada con su nombre: pregunta el motivo', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await handlePilotoPaymentButton({ waId: WAID, button: 'AYUDA', stage: 'start', slots: {}, senderPhoneNumberId: PHONE_NUMBER_ID });
    expect(clienteMocks.prospectUpdateOne).toHaveBeenCalledWith(
      { waId: WAID, outcome: 'EN_CURSO' },
      { $set: { step: 'DONE', outcome: 'PASO_A_PERSONA', finishedAt: expect.any(Date) } }
    );
    expectAttentionStarted({ status: 'ASKING_REASON', name: CREDIT.nombre });
    expect(sentTexts()).toEqual([ATTENTION_REASON_QUESTION]);
  });

  it.each([
    ['no está en el piloto', 'YA_PAGUE' as const, { clientes: [], credits: [CREDIT] }],
    ['su crédito no está activo', 'YA_PAGUE' as const, { clientes: [PILOTO], credits: [{ ...CREDIT, activo: false }] }],
    ['no está en el piloto ("Pásame los datos")', 'DATOS_PAGO' as const, { clientes: [], credits: [CREDIT] }]
  ])('P2 · rareza #17 (arreglada en E2): %s → explica que no hay crédito activo y va al menú de cliente', async (_label, boton, catalog) => {
    withCatalog(catalog);
    await handlePilotoPaymentButton({ waId: WAID, button: boton, stage: 'start', slots: {}, senderPhoneNumberId: PHONE_NUMBER_ID });
    expect(sentTexts()).toEqual([NO_ACTIVE_CREDIT]);
    expect(savedMessages()[0]).toMatchObject({ text: NO_ACTIVE_CREDIT, messageId: OUT_IDS.text });
    expect(statePatches()).toEqual([{ stage: 'CLIENTE:menu', lastIntent: 'CLIENTE' }]);
    expect(clienteMocks.sendButtons).toHaveBeenCalledTimes(1);
    expect(clienteMocks.sendText.mock.invocationCallOrder[0]).toBeLessThan(clienteMocks.sendButtons.mock.invocationCallOrder[0]);
  });

  it('P3 · "Pásame los datos de pago" → datos, pausa de 4 s y botón para mandar comprobante; sin cambiar el stage', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await handlePilotoPaymentButton({ waId: WAID, button: 'DATOS_PAGO', stage: 'start', slots: {}, senderPhoneNumberId: PHONE_NUMBER_ID });
    expect(sentTexts()).toEqual(DATOS_PAGO_TEXTS);
    expect(clienteMocks.sleep).toHaveBeenCalledWith(4000);
    const body = '¿Ya hiciste tu pago? 🙌\nToca el botón y mándanos la foto o el PDF de tu comprobante 🧾';
    expect(clienteMocks.sendButtons.mock.calls).toEqual([[{ to: WAID, bodyText: body, buttons: [{ id: 'PILOTO_MANDAR_COMPROBANTE', title: '🧾 Mandar comprobante' }], ...SEND_OPTS }]]);
    expect(Math.max(...clienteMocks.sendText.mock.invocationCallOrder)).toBeLessThan(clienteMocks.sleep.mock.invocationCallOrder[0]);
    expect(statePatches()).toEqual([]);
  });

  it('P4 · "Ya pagué" fuera de la revisión → espera_comprobante con su crédito', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await handlePilotoPaymentButton({ waId: WAID, button: 'YA_PAGUE', stage: 'start', slots: { otro: 1 }, senderPhoneNumberId: PHONE_NUMBER_ID });
    expect(clienteMocks.clienteCreditoFindOne).toHaveBeenCalledWith({ waId: WAID, activo: true });
    expect(statePatches()).toEqual([
      { stage: ESPERA_COMPROBANTE, lastIntent: 'CLIENTE', slots: { otro: 1, cliente: { attempts: 0, numeroCredito: '000123', purpose: 'comprobante' } } }
    ]);
    expect(sentTexts()).toEqual([ASK_COMPROBANTE]);
  });

  it('rareza #14 (arreglada en E2): "Ya pagué" con un comprobante en revisión → "sigue en revisión" + botón reenviar, sin abrir otro', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await handlePilotoPaymentButton({ waId: WAID, button: 'YA_PAGUE', stage: PENDIENTE, slots: {}, senderPhoneNumberId: PHONE_NUMBER_ID });
    expect(clienteMocks.sendButtons.mock.calls).toEqual([[{ to: WAID, bodyText: EN_REVISION, buttons: [REENVIAR_BUTTON], ...SEND_OPTS }]]);
    expect(savedMessages()).toMatchObject([{ type: 'interactive', text: `${EN_REVISION}\n\nOpciones: Reenviar comprobante` }]);
    expect(clienteMocks.clienteCreditoFindOne).not.toHaveBeenCalled();
    expect(statePatches()).toEqual([]);
  });
});

describe('P5–P6 · receiveLinkedReceipt (comprobante automático)', () => {
  const photo = { waId: WAID, stage: 'start', type: 'image', mediaUrl: MEDIA_URL, mimeType: 'image/jpeg', slots: { otro: 1 }, senderPhoneNumberId: PHONE_NUMBER_ID };

  it('P5 · no ligado → false y sin efectos', async () => {
    expect(await receiveLinkedReceipt(photo)).toBe(false);
    expect(clienteMocks.paymentProofCreate).not.toHaveBeenCalled();
    expect(clienteMocks.sendButtons).not.toHaveBeenCalled();
  });

  it('P6 · ligado → PaymentProof con su crédito, comprobante_pendiente y "Recibimos…"', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    expect(await receiveLinkedReceipt(photo)).toBe(true);
    expect(clienteMocks.paymentProofCreate).toHaveBeenCalledWith({ waId: WAID, numeroCredito: '000123', mediaUrl: MEDIA_URL, mimeType: 'image/jpeg' });
    expect(clienteMocks.sendButtons.mock.calls).toEqual([[{ to: WAID, bodyText: RECIBIDO, buttons: [REENVIAR_BUTTON], ...SEND_OPTS }]]);
  });

  it('rareza #15 (arreglada en E2): con un asesor (stage ASESOR) → false, sin consultar el piloto ni crear comprobante', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    expect(await receiveLinkedReceipt({ ...photo, stage: 'ASESOR' })).toBe(false);
    expect(clienteMocks.clienteCreditoFindOne).not.toHaveBeenCalled();
    expect(clienteMocks.paymentProofCreate).not.toHaveBeenCalled();
    expect(statePatches()).toEqual([]);
  });

  it('#11 · cliente del piloto: "Reenviar" + foto (pasa por receiveLinkedReceipt) → conserva la marca, crea el nuevo y DESPUÉS el anterior pasa a regresado', async () => {
    const slots = await slotsAfterResendTap();
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    clienteMocks.paymentProofCreate.mockResolvedValue({ _id: NEW_PROOF_ID });

    expect(await receiveLinkedReceipt({ ...photo, stage: ESPERA_COMPROBANTE, slots })).toBe(true);

    expect(statePatches()).toEqual([
      { slots: { otro: 1, cliente: { attempts: 0, numeroCredito: '000123', purpose: 'comprobante', replacesPending: true } } },
      { stage: PENDIENTE, slots: { otro: 1, cliente: { attempts: 0, numeroCredito: '000123', purpose: 'comprobante' } } }
    ]);
    expect(clienteMocks.paymentProofCreate).toHaveBeenCalledWith({ waId: WAID, numeroCredito: '000123', mediaUrl: MEDIA_URL, mimeType: 'image/jpeg' });
    expect(clienteMocks.paymentProofFindOneAndUpdate).toHaveBeenCalledWith(
      { waId: WAID, status: 'pendiente', _id: { $ne: NEW_PROOF_ID } },
      { $set: { status: 'regresado_por_cliente' } },
      { sort: { createdAt: -1 } }
    );
    expect(clienteMocks.paymentProofCreate.mock.invocationCallOrder[0]).toBeLessThan(clienteMocks.paymentProofFindOneAndUpdate.mock.invocationCallOrder[0]);
  });

  it('#11 · cliente del piloto sin la marca de reenvío → solo crea el nuevo; el anterior sigue pendiente', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await receiveLinkedReceipt(photo);
    expect(clienteMocks.paymentProofCreate).toHaveBeenCalledTimes(1);
    expect(clienteMocks.paymentProofFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rareza #16 (arreglada en E2): primero guarda slots.cliente con su crédito y luego pasa a comprobante_pendiente', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    await receiveLinkedReceipt(photo);
    expect(statePatches()).toEqual([
      { slots: { otro: 1, cliente: { attempts: 0, numeroCredito: '000123', purpose: 'comprobante' } } },
      { stage: PENDIENTE }
    ]);
  });
});
