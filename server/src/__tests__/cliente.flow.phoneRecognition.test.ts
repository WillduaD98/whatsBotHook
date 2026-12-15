// "Soy cliente" reconoce al cliente por su WhatsApp (spec-56 E2, opción A, "Bordes de E2", "WD responde (2026-12-15)" y
// "WD APRUEBA los textos de E2"). Desde el menú de cliente, "💳 Datos para pagar" y "🧾 Ya pagué":
// - su WhatsApp (52 o 521) tiene UN crédito activo sin liquidar → reconocido directo: verificado con la misma marca y
//   los mismos slots que un acierto tecleando el número, sin pedir número ni tocar intentos; también si está bloqueado
//   por intentos (WD caso 2);
// - no registrado (ningún crédito con ese WhatsApp) o ambiguo (dos sin liquidar) → pide el número, como hoy;
// - registrado pero sin ninguno sin liquidar (liquidados o dados de baja) → la oferta "No tienes un crédito activo…"
//   con "Quiero un crédito" y "↩️ Menú principal", sin pedir número ni escribir la conversación (WD caso 1);
// - "Quiero un crédito" en el menú de cliente no lo atiende este flujo: sigue la escalera (entrada al prospecto).
// Corren reales cliente.flow, los services y los mappers; frontera falsa: setup/clientes.setup.ts y CreditPayment.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import * as harness from './helpers/clienteModuleMocks.js';
import { verificationAttempts } from './helpers/verificationAttemptStore.js';
import { handleClienteFlow } from '../flows/cliente.flow.js';
import type { ClienteFlowTestInput } from './helpers/clienteModule.types.js';
import type { PhoneCreditsInput } from './helpers/clientNumberTest.types.js';
import { PHONE_NUMBER_ID, WAID } from './helpers/incomingMessageFixtures.js';

const { clienteMocks, OUT_IDS, savedMessages, statePatches, withCatalog } = harness;

const MENU = 'CLIENTE:menu';
const ASK_NUMERO = 'Escribe tu número de cliente';
const ALL_SETTLED = 'No tienes un crédito activo con nosotros. ¿Te gustaría solicitar uno?';
const ALL_SETTLED_BUTTONS = [{ id: 'MENU_CREDITO', title: 'Quiero un crédito' }, { id: 'CLIENTE_MENU_PRINCIPAL', title: '↩️ Menú principal' }];
const T0 = new Date('2026-12-10T15:00:00.000Z');
/** Un crédito activo de su WhatsApp (guardado con 52), como lo deja el CSV. */
const CREDIT = { numeroCredito: '000123', numeroCliente: '0123', nombre: 'Ana María Ruiz', clabe: '012180001234567890', referencia: 'REF-123', activo: true, waId: WAID };

/** Llama a la pieza real desde el menú de cliente (o el stage del caso). */
function run(input: ClienteFlowTestInput) {
  return handleClienteFlow({ waId: WAID, senderPhoneNumberId: PHONE_NUMBER_ID, ...input });
}

/** Los créditos de su WhatsApp (lectura por teléfono) y cuáles están liquidados (su cartera con settledAt). */
function givenPhoneCredits(input: PhoneCreditsInput): void {
  clienteMocks.creditPhonesLean.mockImplementation((filter) => Promise.resolve('numeroCredito' in filter || 'numeroCliente' in filter ? [] : input.credits));
  board.creditPaymentDb.manyLean.mockResolvedValue(input.settled.map((numeroCredito) => ({ numeroCredito })));
}

/** Textos enviados con `sendText`, en orden. */
function sentTexts(): unknown[] {
  return clienteMocks.sendText.mock.calls.map(([sent]) => sent.text);
}

beforeEach(() => {
  harness.resetClienteMocks();
  board.resetCreditPaymentDb();
  withCatalog({ credits: [CREDIT] });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('su WhatsApp tiene un crédito activo sin liquidar → reconocido directo', () => {
  it.each([
    { label: '"🧾 Ya pagué"', button: 'CLIENTE_COMPROBANTE', patch: { clienteVerificado: true, stage: 'CLIENTE:espera_comprobante', slots: { otro: 1, cliente: { numeroCredito: '000123', purpose: 'comprobante' } } } },
    { label: '"💳 Datos para pagar"', button: 'CLIENTE_DATOS_PAGO', patch: { clienteVerificado: true, stage: 'start', lastIntent: 'SALUDO', slots: { otro: 1 } } }
  ])('$label → la misma marca y los mismos slots que un acierto; sin pedir número ni contar intento', async ({ button, patch }) => {
    givenPhoneCredits({ credits: [CREDIT, { ...CREDIT, numeroCredito: '000099' }], settled: ['000099'] });
    expect(await run({ stage: MENU, type: 'interactive', text: 'x', interactiveBtnId: button, slots: { otro: 1 } })).toEqual({ handled: true });
    expect([statePatches(), sentTexts().includes(ASK_NUMERO), verificationAttempts]).toStrictEqual([[patch], false, []]);
  });

  it('bloqueado por 3 intentos fallidos → se reconoce igual (el tope solo aplica al teclear)', async () => {
    verificationAttempts.push(...[1, 2, 3].map((minutes) => ({ waId: WAID, at: new Date(T0.getTime() - minutes * 60_000) })));
    givenPhoneCredits({ credits: [{ ...CREDIT, waId: '5215512345678' }], settled: [] });
    await run({ stage: MENU, type: 'interactive', text: 'x', interactiveBtnId: 'CLIENTE_COMPROBANTE', slots: {} });
    expect(statePatches()).toMatchObject([{ clienteVerificado: true, stage: 'CLIENTE:espera_comprobante' }]);
  });
});

describe('no se reconoce → pide el número', () => {
  it.each([
    { label: 'no registrado', credits: [] },
    { label: 'ambiguo (dos sin liquidar)', credits: [CREDIT, { ...CREDIT, numeroCredito: '000456' }] }
  ])('$label → "Escribe tu número de cliente" y espera el número', async ({ credits }) => {
    givenPhoneCredits({ credits, settled: [] });
    await run({ stage: MENU, type: 'interactive', text: 'x', interactiveBtnId: 'CLIENTE_DATOS_PAGO', slots: {} });
    expect([statePatches(), sentTexts()]).toStrictEqual([[{ stage: 'CLIENTE:espera_num_credito', slots: { cliente: { purpose: 'datos_pago' } } }], [ASK_NUMERO]]);
  });
});

describe('registrado, sin ningún crédito sin liquidar → la oferta (WD caso 1)', () => {
  it.each([
    { label: 'todos liquidados', credits: [CREDIT], settled: ['000123'] },
    { label: 'solo dados de baja (sin cartera)', credits: [{ ...CREDIT, activo: false }], settled: [] }
  ])('$label → "No tienes un crédito activo…" con sus 2 botones; sin pedir número ni escribir la conversación', async ({ credits, settled }) => {
    givenPhoneCredits({ credits, settled });
    expect(await run({ stage: MENU, type: 'interactive', text: 'x', interactiveBtnId: 'CLIENTE_COMPROBANTE', slots: {} })).toEqual({ handled: true });
    const offer = clienteMocks.sendButtons.mock.calls.map(([sent]) => [sent.bodyText, sent.buttons]);
    expect([offer, sentTexts(), statePatches(), verificationAttempts]).toStrictEqual([[[ALL_SETTLED, ALL_SETTLED_BUTTONS]], [], [], []]);
    expect(savedMessages()).toMatchObject([{ waId: WAID, type: 'interactive', messageId: OUT_IDS.buttons, text: `${ALL_SETTLED}\n\nOpciones: Quiero un crédito | ↩️ Menú principal` }]);
  });

  it('bloqueado por intentos y todo liquidado → también la oferta', async () => {
    verificationAttempts.push(...[1, 2, 3].map((minutes) => ({ waId: WAID, at: new Date(T0.getTime() - minutes * 60_000) })));
    givenPhoneCredits({ credits: [CREDIT], settled: ['000123'] });
    await run({ stage: MENU, type: 'interactive', text: 'x', interactiveBtnId: 'CLIENTE_DATOS_PAGO', slots: {} });
    expect(clienteMocks.sendButtons.mock.calls.map(([sent]) => sent.bodyText)).toStrictEqual([ALL_SETTLED]);
  });

  it('en el menú de cliente toca "Quiero un crédito" → este flujo no lo atiende (sigue la escalera), sin mandar ni escribir nada', async () => {
    expect(await run({ stage: MENU, type: 'interactive', text: 'Quiero un crédito', interactiveBtnId: 'MENU_CREDITO', slots: {} })).toEqual({ handled: false });
    expect([sentTexts(), clienteMocks.sendButtons.mock.calls, statePatches()]).toStrictEqual([[], [], []]);
  });
});
