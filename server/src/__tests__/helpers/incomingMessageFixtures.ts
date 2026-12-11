// Fixtures, carga y aserciones compartidas de los tests de processIncomingMessage (spec-02 Fase 1b).
// `loadSubject` reinicia el registro de módulos (env.ts se vuelve a leer en cada carga), importa el service REAL (incomingMessage.service, spec-02 Fase 2) y devuelve los colaboradores falsos de ESA carga.
// Los textos esperados (menú, botones) se copian del código: es el comportamiento actual que se caracteriza.
import mongoose from 'mongoose';
import { expect, vi } from 'vitest';
import type { MediaDownloadInput } from '../../types/media.types.js';
import type { ConversationFixture, IncomingMocks, IncomingSubject, InboundMessage, TestButton } from './incomingMessage.types.js';
import { FLOW_MOCK_NAMES } from './incomingMessageMocks.js';

/** waId del cliente de prueba, ya normalizado (52 + 10 dígitos, ficticio): así lo entrega el worker. */
export const WAID = '525512345678';
/** phone_number_id del número que recibió el mensaje; toda respuesta debe salir por ese mismo número. */
export const PHONE_NUMBER_ID = 'test-inbound-phone-number-id';
/** messageId (wamid) del mensaje entrante; se guarda con él para la idempotencia. */
export const MESSAGE_ID = 'wamid.INBOUND-1';
/** URL temporal de descarga que "da" Meta en los casos de foto/documento. */
export const MEDIA_URL = 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1';
/** Peso del archivo que baja la descarga falsa (spec-48: se guarda junto al mensaje). */
export const MEDIA_BYTES = 2048;
/** Opciones de envío que cada respuesta y cada flujo deben recibir (responder desde el número que recibió). */
export const SEND_OPTS = { senderPhoneNumberId: PHONE_NUMBER_ID };

/** Cuerpo del menú principal (copiado de `sendMainMenu`; antes webhookController.ts, desde spec-02 Fase 2 flows/mainMenu.flow.ts). */
export const MAIN_MENU_BODY = 'Hola 👋 Soy el asistente de *TandaYa*.\n\n¿Qué necesitas el día de hoy?';
/** Botón de preguntas frecuentes del menú principal. */
export const FAQ_BUTTON: TestButton = { id: 'MENU_FAQ', title: 'Tengo dudas 📌' };
/** Botón "Soy cliente" del menú principal (CLIENTE_SOY_BUTTON de whatsapp.service). */
export const CLIENTE_BUTTON: TestButton = { id: 'CLIENTE_SOY', title: '👤 Soy cliente' };
/** Botón "Quiero un crédito" del menú principal (spec-12 grupo C): entra a la bienvenida del flujo de prospectos. */
export const APPLY_BUTTON: TestButton = { id: 'MENU_CREDITO', title: 'Quiero un crédito' };
/** Botón "Menú" de los mensajes de retomar y de siguiente paso. */
export const NAV_MENU_BUTTON: TestButton = { id: 'NAV_MENU', title: 'Menú' };

/** Conversación por defecto: stage inicial, sin intención previa ni oferta de suscripción pendiente. */
export const START_CONVERSATION: ConversationFixture = { stage: 'start', lastIntent: '', slots: {} };

/** Mensaje de texto escrito por el cliente, con la forma con que lo manda Meta. */
export function textMsg(body: string): InboundMessage {
  return { from: WAID, id: MESSAGE_ID, type: 'text', text: { body } };
}

/** Botón de PLANTILLA (Meta manda el texto del botón como payload). */
export function templateButtonMsg(text: string, payload: string = text): InboundMessage {
  return { from: WAID, id: MESSAGE_ID, type: 'button', button: { text, payload } };
}

/** Botón (o fila de lista) de un mensaje interactivo del bot. */
export function interactiveMsg(id: string, title?: string, kind: 'button_reply' | 'list_reply' = 'button_reply'): InboundMessage {
  return { from: WAID, id: MESSAGE_ID, type: 'interactive', interactive: { type: kind, [kind]: { id, title } } };
}

/** Foto del cliente: el bot pide su URL a Meta con `image.id` y la descarga. */
export function imageMsg(image: { id: string; mime_type?: string; caption?: string }): InboundMessage {
  return { from: WAID, id: MESSAGE_ID, type: 'image', image };
}

/** Documento (PDF, etc.) del cliente: el nombre original pasa a ser el texto y la extensión del archivo guardado. */
export function documentMsg(document: { id?: string; filename?: string; mime_type?: string }): InboundMessage {
  return { from: WAID, id: MESSAGE_ID, type: 'document', document };
}

/**
 * Carga el service real (módulos frescos: env.ts se vuelve a leer) y deja los colaboradores falsos `m`
 * (los del `vi.hoisted` del archivo de test, estables entre cargas) limpios y en su comportamiento por defecto.
 */
export async function loadSubject(m: IncomingMocks, conversation: ConversationFixture | null = START_CONVERSATION): Promise<IncomingSubject> {
  vi.resetModules();
  // mongoose es externo (no se reinicia): sin esto, re-importar los modelos lanza OverwriteModelError.
  mongoose.deleteModel(/.+/);
  const { processIncomingMessage } = await import('../../services/incomingMessage.service.js');
  for (const fake of Object.values(m)) fake.mockReset();

  m.sendText.mockResolvedValue('wamid-out-text');
  m.sendButtons.mockResolvedValue('wamid-out-buttons');
  // spec-48: Meta da la URL (sin anunciar el peso) y la descarga guarda el archivo con su peso; el número no ha
  // recibido archivos hoy (le quedan los 300 MB completos).
  m.getMediaUrl.mockResolvedValue({ url: MEDIA_URL, fileSize: null });
  m.downloadMedia.mockImplementation(async (input: MediaDownloadInput) => ({ status: 'DOWNLOADED', mediaUrl: `/uploads/${input.filename}`, bytes: MEDIA_BYTES }));
  m.remainingInboundMediaBytes.mockResolvedValue(300 * 1024 * 1024);
  m.notifyMediaQuotaReached.mockResolvedValue(undefined);
  m.upsertConversation.mockResolvedValue(conversation);
  m.receiveLinkedReceipt.mockResolvedValue(false);
  for (const flow of [m.answerAttentionQuestion, m.handleRenewalFlow, m.handleClienteFlow, m.handleFaqFlow, m.handleProspectFlow]) {
    flow.mockResolvedValue({ handled: false });
  }
  // spec-11: por defecto la ubicación no es del flujo de prospectos y el teléfono no es de un cliente registrado.
  m.handleProspectLocation.mockResolvedValue(false);
  m.findClienteCreditoByWaId.mockResolvedValue(null);
  m.existsClienteCredito.mockResolvedValue(false);
  m.isKnownClient.mockResolvedValue(false);
  // spec-14 A4a: en la cola el bot se calla (los escapes los decide handleQueueEscapes); cada "no entendí" es el 1.º.
  m.handleQueueEscapes.mockReturnValue({ handled: true });
  m.registerUnknownMessage.mockResolvedValue(1);
  m.resetUnknownCount.mockResolvedValue(undefined);
  // spec-14 A4a ronda 3: por defecto la conversación en la cola no ha vencido (sigue en la cola).
  m.releaseExpiredAttention.mockResolvedValue(false);

  return {
    m,
    run: (msg) => processIncomingMessage({ waId: WAID, messageId: MESSAGE_ID, msg, inboundPhoneNumberId: PHONE_NUMBER_ID })
  };
}

/** Texto con que se guarda un mensaje interactivo en el historial: cuerpo + "Opciones: a | b". */
export function formatInteractive(body: string, buttons: TestButton[]): string {
  return `${body}\n\nOpciones: ${buttons.map((button) => button.title).join(' | ')}`;
}

/** Respuesta genérica cuando el bot no entiende el texto (E34); va seguida del menú principal. */
export const UNKNOWN_REPLY = 'Ups, no te entendí del todo. Para ayudarte mejor, elige una opción aquí abajo 👇';

/** Se mandó el menú principal: reinicia el estado, manda los botones y lo guarda en el historial. */
export function expectMainMenu(m: IncomingMocks, buttons: TestButton[] = [FAQ_BUTTON, CLIENTE_BUTTON, APPLY_BUTTON]): void {
  expect(m.updateConversationState).toHaveBeenCalledWith({
    waId: WAID, patch: { stage: 'start', lastIntent: 'SALUDO', slots: {}, subscriptionOfferPending: false }
  });
  expect(m.sendButtons).toHaveBeenCalledWith({ to: WAID, bodyText: MAIN_MENU_BODY, buttons, ...SEND_OPTS });
  expect(m.saveOutgoingMessage).toHaveBeenCalledWith({
    waId: WAID, text: formatInteractive(MAIN_MENU_BODY, buttons), messageId: 'wamid-out-buttons', type: 'interactive'
  });
}

/** Ningún flujo se invocó, salvo los nombrados. */
export function expectNoOtherFlow(m: IncomingMocks, ...allowed: Array<keyof IncomingMocks>): void {
  for (const name of FLOW_MOCK_NAMES) {
    if (!allowed.includes(name)) expect(m[name], `${name} no debía llamarse`).not.toHaveBeenCalled();
  }
}

/** La rama delegó en UN flujo y la escalera no respondió nada por su cuenta. */
export function expectOnlyFlow(m: IncomingMocks, flow: keyof IncomingMocks): void {
  expect(m[flow]).toHaveBeenCalledTimes(1);
  expectNoOtherFlow(m, flow);
  expect(m.sendText).not.toHaveBeenCalled();
  expect(m.sendButtons).not.toHaveBeenCalled();
}

/**
 * Se respondió con un texto y quedó en el historial con el messageId que devolvió Meta. spec-12 ronda 5f-2, aprobado
 * por WD (2026-12-07: "si a las 3", spec-12:272): antes se guardaba sin messageId (el historial generaba "out-…").
 */
export function expectTextReply(m: IncomingMocks, text: string): void {
  expect(m.sendText).toHaveBeenCalledWith({ to: WAID, text, ...SEND_OPTS });
  expect(m.saveOutgoingMessage).toHaveBeenCalledWith({ waId: WAID, text, messageId: 'wamid-out-text' });
}
