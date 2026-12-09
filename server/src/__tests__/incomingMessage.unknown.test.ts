// Escalera de "no entendí" (spec-14 A4 "alcance final aprobado", A4a punto 3, WD 2026-12-07). Fuera de los flujos de
// preguntas, cada mensaje que el bot no entiende suma uno al contador de seguidos: el 1.º y el 2.º reciben "no te
// entendí" + el menú principal, como antes; el 3.º seguido (MAX_CONSECUTIVE_UNKNOWN = 3) recibe el aviso con el
// teléfono y los botones "Atención personal" y "Menú" (su texto se fija en attention.flow.test). El contador vuelve a 0
// con cualquier mensaje entendido. Antes de A4 (línea base) no había contador: siempre "no te entendí" + menú.
// Frontera falsa: setup/escalera.setup.ts (registerUnknownMessage / resetUnknownCount y sendUnknownEscalation aislados).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import {
  APPLY_BUTTON,
  CLIENTE_BUTTON,
  FAQ_BUTTON,
  interactiveMsg,
  loadSubject,
  MAIN_MENU_BODY,
  SEND_OPTS,
  textMsg,
  UNKNOWN_REPLY,
  WAID
} from './helpers/incomingMessageFixtures.js';
import type { IncomingSubject } from './helpers/incomingMessage.types.js';

let subject: IncomingSubject;

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  subject = await loadSubject(incomingMocks, { stage: 'start', lastIntent: '', slots: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('"no entendí" seguidos', () => {
  it.each([1, 2])('el %i.º seguido → suma al contador, "no te entendí" + el menú principal, como antes; no se reinicia el contador', async (count) => {
    const { run, m } = subject;
    m.registerUnknownMessage.mockResolvedValue(count);
    await run(textMsg('asdkjaslkdj'));
    expect(m.registerUnknownMessage).toHaveBeenCalledWith({ waId: WAID });
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: UNKNOWN_REPLY, ...SEND_OPTS }]]);
    expect(m.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: MAIN_MENU_BODY, buttons: [FAQ_BUTTON, CLIENTE_BUTTON, APPLY_BUTTON], ...SEND_OPTS }]]);
    expect(m.sendUnknownEscalation).not.toHaveBeenCalled();
    expect(m.resetUnknownCount).not.toHaveBeenCalled();
  });

  it('el 3.º seguido → el aviso con teléfono y botones, en lugar de "no te entendí" + menú', async () => {
    const { run, m } = subject;
    m.registerUnknownMessage.mockResolvedValue(3);
    await run(textMsg('asdkjaslkdj'));
    expect(m.sendUnknownEscalation).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expect(m.sendText).not.toHaveBeenCalled();
    expect(m.sendButtons).not.toHaveBeenCalled();
  });

  // spec-14 "Inventario A4a… decisiones" (el ciclo: el 6.º vuelve a ofrecer): después del aviso del 3.º el contador
  // vuelve a 0, así que el 4.º seguido se atiende otra vez como el 1.º.
  it('después del aviso del 3.º, el contador vuelve a 0', async () => {
    const { run, m } = subject;
    m.registerUnknownMessage.mockResolvedValue(3);
    await run(textMsg('asdkjaslkdj'));
    expect(m.resetUnknownCount).toHaveBeenCalledWith({ waId: WAID });
  });

  it.each([
    ['"requisitos" (una intención)', textMsg('requisitos')],
    ['"hola" (saludo)', textMsg('hola')],
    ['el botón NAV_MENU', interactiveMsg('NAV_MENU', 'Menú')]
  ])('un mensaje entendido (%s) → el contador vuelve a 0 y no se suma', async (_label, msg) => {
    const { run, m } = subject;
    await run(msg);
    expect(m.resetUnknownCount).toHaveBeenCalledWith({ waId: WAID });
    expect(m.registerUnknownMessage).not.toHaveBeenCalled();
  });

  it('dentro del flujo de prospectos un texto que no se entiende no cuenta como "no entendí"', async () => {
    // El flujo de prospectos no lo atiende (por defecto) y llega a la intención: aun así no se cuenta.
    const { run, m } = await loadSubject(incomingMocks, { stage: 'PROSPECTO', lastIntent: '', slots: {} });
    await run(textMsg('asdkjaslkdj'));
    expect(m.registerUnknownMessage).not.toHaveBeenCalled();
  });

  it('el botón "Atención personal" (del aviso o de "Tengo dudas") → enterAttention', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('ATTENTION_MENU', 'Atención personal'));
    expect(m.enterAttention).toHaveBeenCalledWith({ waId: WAID, sendOptions: SEND_OPTS });
    expect(m.resetUnknownCount).toHaveBeenCalledWith({ waId: WAID });
  });
});
