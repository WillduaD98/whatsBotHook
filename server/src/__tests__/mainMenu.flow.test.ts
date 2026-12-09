// Tests de flows/mainMenu.flow.ts: el menú principal y el envío de botones con su copia en el historial. Frontera falsa:
// setup/clientes.setup.ts (WhatsApp, modelos, config); context.service corre real. Reglas que se fijan:
// - sendMainMenu: reinicia la conversación (stage "start", lastIntent "SALUDO", sin slots y subscriptionOfferPending
//   false) y manda el menú con "Tengo dudas 📌", "👤 Soy cliente" y "Quiero un crédito", en ese orden. Desde spec-12
//   (paso 1, se borró la pre-solicitud vieja) el menú ya no depende de ninguna bandera; el grupo C agrega "Quiero un
//   crédito", que entra al flujo de prospectos.
// - sendButtonsAndLog (flows/_shared; antes sendButtonsAndSave de este archivo, spec-12 ronda 5f-2): manda los botones
//   y guarda en el historial "cuerpo + Opciones: a | b" como `interactive` con el messageId de Meta (si Meta no lo
//   devuelve, el historial genera uno propio).
// - toInteractiveHistoryText (mappers/interactiveText.mapper; antes formatInteractive): el texto del historial de un
//   mensaje con botones.
import { describe, expect, it } from 'vitest';
import { sendButtonsAndLog, sendTextAndLog } from '../flows/_shared.js';
import { sendMainMenu } from '../flows/mainMenu.flow.js';
import { toInteractiveHistoryText } from '../mappers/interactiveText.mapper.js';
import { clienteMocks as m, OUT_IDS, savedMessages, statePatches } from './helpers/clienteModuleMocks.js';
import './helpers/clienteQuietReset.js';

const WAID = '525512345678';
const PHONE_NUMBER_ID = 'test-inbound-phone-number-id';
const SEND_OPTS = { senderPhoneNumberId: PHONE_NUMBER_ID };

const MAIN_MENU_BODY = 'Hola 👋 Soy el asistente de *TandaYa*.\n\n¿Qué necesitas el día de hoy?';
const FAQ_BUTTON = { id: 'MENU_FAQ', title: 'Tengo dudas 📌' };
const CLIENTE_BUTTON = { id: 'CLIENTE_SOY', title: '👤 Soy cliente' };
const APPLY_BUTTON = { id: 'MENU_CREDITO', title: 'Quiero un crédito' };

describe('sendMainMenu', () => {
  it('reinicia la conversación: stage "start", lastIntent "SALUDO", sin slots y subscriptionOfferPending false', async () => {
    await sendMainMenu({ waId: WAID, phoneNumberId: PHONE_NUMBER_ID });
    expect(statePatches()).toStrictEqual([{ stage: 'start', lastIntent: 'SALUDO', slots: {}, subscriptionOfferPending: false }]);
  });

  it('manda el menú con "Tengo dudas", "Soy cliente" y "Quiero un crédito" y lo guarda en el historial', async () => {
    await sendMainMenu({ waId: WAID, phoneNumberId: PHONE_NUMBER_ID });
    expect(m.sendButtons).toHaveBeenCalledWith({ to: WAID, bodyText: MAIN_MENU_BODY, buttons: [FAQ_BUTTON, CLIENTE_BUTTON, APPLY_BUTTON], ...SEND_OPTS });
    expect(savedMessages()).toEqual([expect.objectContaining({
      waId: WAID,
      text: `${MAIN_MENU_BODY}\n\nOpciones: Tengo dudas 📌 | 👤 Soy cliente | Quiero un crédito`,
      messageId: OUT_IDS.buttons,
      type: 'interactive'
    })]);
  });
});

describe('sendButtonsAndLog', () => {
  it('manda los botones y guarda "cuerpo + Opciones" como interactive con el messageId de Meta', async () => {
    await sendButtonsAndLog({
      waId: WAID, body: '¿Qué quieres hacer?', buttons: [FAQ_BUTTON, { id: 'NAV_MENU', title: 'Menú' }], opts: SEND_OPTS
    });
    expect(m.sendButtons).toHaveBeenCalledWith({ to: WAID, bodyText: '¿Qué quieres hacer?', buttons: [FAQ_BUTTON, { id: 'NAV_MENU', title: 'Menú' }], ...SEND_OPTS });
    expect(savedMessages()).toEqual([expect.objectContaining({
      text: '¿Qué quieres hacer?\n\nOpciones: Tengo dudas 📌 | Menú',
      messageId: OUT_IDS.buttons,
      type: 'interactive'
    })]);
  });

  it('Meta no devuelve id → el historial genera uno propio ("out-…")', async () => {
    m.sendButtons.mockResolvedValue(undefined);
    await sendButtonsAndLog({ waId: WAID, body: 'Cuerpo', buttons: [FAQ_BUTTON], opts: SEND_OPTS });
    expect(savedMessages()[0]?.messageId?.startsWith('out-')).toBe(true);
  });
});

// spec-12 ronda 5f-2: las respuestas de texto de la escalera, el FAQ y el asesor pasan por aquí (aprobado por WD).
describe('sendTextAndLog', () => {
  it('manda el texto y lo guarda con el messageId de Meta', async () => {
    await sendTextAndLog({ waId: WAID, text: 'Hola', opts: SEND_OPTS });
    expect(m.sendText).toHaveBeenCalledWith({ to: WAID, text: 'Hola', ...SEND_OPTS });
    expect(savedMessages()).toEqual([expect.objectContaining({ waId: WAID, text: 'Hola', messageId: OUT_IDS.text })]);
  });

  it('Meta no devuelve id → el historial genera uno propio ("out-…"), como antes', async () => {
    m.sendText.mockResolvedValue(undefined);
    await sendTextAndLog({ waId: WAID, text: 'Hola', opts: SEND_OPTS });
    expect(savedMessages()[0]?.messageId?.startsWith('out-')).toBe(true);
  });
});

describe('toInteractiveHistoryText', () => {
  it('cuerpo, línea en blanco y los títulos separados por " | "', () => {
    expect(toInteractiveHistoryText({ body: 'Cuerpo', buttons: [FAQ_BUTTON, CLIENTE_BUTTON] })).toBe('Cuerpo\n\nOpciones: Tengo dudas 📌 | 👤 Soy cliente');
  });

  it('sin botones: "Opciones: " vacío', () => {
    expect(toInteractiveHistoryText({ body: 'Cuerpo', buttons: [] })).toBe('Cuerpo\n\nOpciones: ');
  });
});
