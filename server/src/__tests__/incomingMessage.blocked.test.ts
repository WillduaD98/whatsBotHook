// La escalera de processIncomingMessage con el contacto bloqueado (spec-35, "Reglas de seguridad del Arquitecto": "Un
// moroso sigue pudiendo pagar. El bloqueo solo frena el flujo de solicitud de crédito: cobranza, mandar comprobantes de
// pago y la atención con asesor siguen funcionando. Un cliente que escribe para pagar no puede recibir 'no podemos
// continuar'"; "Confirmaciones de WD" 2: un moroso que escribe para pagar sigue con la cobranza normal). Un cliente
// registrado, bloqueado como "Cliente moroso", que manda su comprobante o abre su menú llega a su flujo de siempre:
// nunca al flujo de solicitud ni al mensaje neutro. Entorno y colaboradores aislados: setup/escalera.setup.ts; el
// bloqueo, la BD falsa de helpers/contactBlockStore.ts (setup/funnel.setup.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { givenContactBlock } from './helpers/contactBlockStore.js';
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import { expectOnlyFlow, imageMsg, interactiveMsg, loadSubject, SEND_OPTS, textMsg, WAID } from './helpers/incomingMessageFixtures.js';
import type { IncomingSubject } from './helpers/incomingMessage.types.js';

const NEUTRAL_TEXT = 'Por el momento no podemos continuar con tu solicitud. Gracias por tu interés.';
const SLOTS = { numeroCredito: '000123' };
const NOW = 1_700_000_000_000;
let subject: IncomingSubject;

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  subject = await loadSubject(incomingMocks, { stage: 'start', lastIntent: '', slots: SLOTS });
  subject.m.findClienteCreditoByWaId.mockResolvedValue({ waId: WAID });
  givenContactBlock({ waId: WAID, reason: 'CLIENTE_MOROSO', source: 'AUTO' });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** No entró al flujo de solicitud ni recibió el mensaje neutro. */
function expectNotTreatedAsBlocked(): void {
  const { m } = subject;
  expect([m.enterProspectFlow.mock.calls, m.handleProspectFlow.mock.calls]).toStrictEqual([[], []]);
  expect(m.sendText.mock.calls.filter(([send]) => send.text === NEUTRAL_TEXT)).toStrictEqual([]);
}

describe('spec-35 · un moroso bloqueado que escribe para pagar sigue con la cobranza normal', () => {
  it('manda la foto de su comprobante → receiveLinkedReceipt, como cualquier cliente ligado', async () => {
    const { run, m } = subject;
    m.receiveLinkedReceipt.mockResolvedValue(true);
    await run(imageMsg({ id: 'img-pago', mime_type: 'image/jpeg' }));
    expect(m.receiveLinkedReceipt).toHaveBeenCalledWith({
      waId: WAID, stage: 'start', type: 'image', mediaUrl: `/uploads/${WAID}-${NOW}-img-pago.jpeg`, mimeType: 'image/jpeg', slots: SLOTS, ...SEND_OPTS
    });
    expectOnlyFlow(m, 'receiveLinkedReceipt');
    expectNotTreatedAsBlocked();
  });

  it('"Soy cliente" → su menú de cliente', async () => {
    const { run, m } = subject;
    await run(textMsg('Soy cliente'));
    expect(m.enterClienteMenu).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(m, 'enterClienteMenu');
    expectNotTreatedAsBlocked();
  });

  it('en su flujo de cliente (CLIENTE:…) contesta → handleClienteFlow', async () => {
    subject = await loadSubject(incomingMocks, { stage: 'CLIENTE:MENU', lastIntent: '', slots: SLOTS });
    const { run, m } = subject;
    m.handleClienteFlow.mockResolvedValue({ handled: true });
    await run(textMsg('1'));
    expectOnlyFlow(m, 'handleClienteFlow');
    expectNotTreatedAsBlocked();
  });

  // spec-56 E2 ("Para el reporte final a WD", L489): sin crédito activo recibe la oferta en su menú de cliente; si toca
  // "Quiero un crédito", su flujo de cliente no lo atiende ({ handled: false }, cliente.flow.phoneRecognition.test.ts) y
  // la escalera lo lleva a la entrada del prospecto, que es donde vive el bloqueo de siempre (el mensaje neutro,
  // prospect.block.flow.test.ts): bloqueado, NO se le cuela por el menú de cliente.
  it('en su menú de cliente toca "Quiero un crédito" → a la entrada del prospecto (donde está el bloqueo de siempre)', async () => {
    subject = await loadSubject(incomingMocks, { stage: 'CLIENTE:menu', lastIntent: '', slots: SLOTS });
    const { run, m } = subject;
    m.handleClienteFlow.mockResolvedValue({ handled: false });
    await run(interactiveMsg('MENU_CREDITO', 'Quiero un crédito'));
    expect(m.enterProspectFlow.mock.calls).toStrictEqual([[{ waId: WAID, opts: SEND_OPTS }]]);
    expect(m.sendText.mock.calls.filter(([send]) => send.text === NEUTRAL_TEXT)).toStrictEqual([]);
  });
});
