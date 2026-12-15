// Menú de cliente y verificación de identidad (spec-05; inventario C0–C6, C17), con la verificación por teléfono de
// spec-48 (A4 y los bordes decididos por el Arquitecto): el crédito debe estar registrado al MISMO WhatsApp que
// escribe (el 52 y el 521 cuentan igual); si no coincide o no existe, el mismo texto; el nombre ya no se muestra (se
// quitó la pregunta "¿Tu nombre es…?", C7–C12); 3 intentos fallidos por WhatsApp en una ventana móvil de 24 h, que no
// se reinician al volver al menú ni con un acierto; cualquier stage
// `CLIENTE:` sin handler vuelve a pedir el número (reemplaza la rareza #22). Siguen: volver al menú (#1), aviso + pedir
// el número (#4), tope con teléfono y regreso al menú (#6), salir ANTES de mandar los datos (#9), messageId (#18).
// spec-52 (cambio declarado, WD): ningún texto dice cuántos dígitos tiene un número de crédito; con dígitos pero de largo
// equivocado → el mismo "No encontramos…" y SÍ cuenta (sin consultar la base); sin ningún dígito → se vuelve a pedir y
// no cuenta (reemplaza la rareza #3 de spec-21).
// spec-56 E1c ("Bordes de E1c" 2): su número de cliente se traduce a su único crédito sin liquidar de su mismo teléfono y
// cuenta como acierto; ambiguo (dos sin liquidar) cuenta como intento fallido, igual que un número desconocido.
// Corren reales cliente.flow, context.service, credit.service y los puros; solo se aísla la
// frontera (modelos, envío de WhatsApp, config). Los textos esperados son literales.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// La traducción lee qué créditos están liquidados (CreditPayment): su BD falsa de siempre; aquí ninguno lo está.
const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

// Frontera aislada: setup/clientes.setup.ts (proyecto vitest "clientes", spec-03c).
import * as harness from './helpers/clienteModuleMocks.js';
import { verificationAttempts } from './helpers/verificationAttemptStore.js';
import { handleClienteFlow } from '../flows/cliente.flow.js';
import * as clienteConstants from '../shared/cliente.constants.js';
import type { ClientCreditsInput } from './helpers/clientNumberTest.types.js';
import type { ClienteFlowTestInput, FakeCredit } from './helpers/clienteModule.types.js';
import { PHONE_NUMBER_ID, SEND_OPTS, WAID } from './helpers/incomingMessageFixtures.js';

const { clienteMocks, OUT_IDS, savedMessages, statePatches, withCatalog } = harness;

const MENU = 'CLIENTE:menu';
const ESPERA_NUM = 'CLIENTE:espera_num_credito';
// spec-56 E2 (cambio declarado, "WD APRUEBA los textos de E2"): el bot pide el "número de cliente".
const ASK_NUMERO = 'Escribe tu número de cliente';
const NOT_FOUND = 'No encontramos ese número, verifícalo.';
const CLIENTE_MENU_BODY = '👤 *Menú de cliente*\n\n¿Qué necesitas?';
const CLIENTE_MENU_BUTTONS = [
  { id: 'CLIENTE_DATOS_PAGO', title: '💳 Datos para pagar' },
  { id: 'CLIENTE_COMPROBANTE', title: '🧾 Ya pagué' },
  { id: 'CLIENTE_MENU_PRINCIPAL', title: '↩️ Menú principal' }
];
/** El crédito registrado al WhatsApp que escribe (WAID, con 52). */
const CREDIT: FakeCredit = { numeroCredito: '000123', nombre: 'Ana María Ruiz', clabe: '012180001234567890', referencia: 'REF-123', activo: true, waId: WAID };
/** Las dos formas del WhatsApp que escribe: con 52 y con 521 (spec-48, `waIdVariants`). */
const PHONE_FILTER = { $in: [WAID, '5215512345678'] };
const T0 = new Date('2026-12-10T15:00:00.000Z');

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
  board.resetCreditPaymentDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('C0 · volver al menú principal (cualquier stage CLIENTE:*)', () => {
  it.each(['menu', 'Menú', '0', ' REGRESAR ', 'menú!'])('texto %j → goToMainMenu sin tocar nada más', async (text) => {
    expect(await run({ stage: ESPERA_NUM, type: 'text', text, slots: {} })).toEqual({ handled: true, goToMainMenu: true });
    expect(statePatches()).toEqual([]);
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
  });

  it('también desde un botón de plantilla (type "button") y en un stage CLIENTE:* desconocido', async () => {
    expect(await run({ stage: 'CLIENTE:otro', type: 'button', text: 'Menú', slots: {} })).toEqual({ handled: true, goToMainMenu: true });
  });

  it('un botón interactivo con título "Menú" NO es escape: en el menú de cliente se re-envía el menú', async () => {
    expect(await run({ stage: MENU, type: 'interactive', text: 'Menú', interactiveBtnId: 'OTRO', slots: {} })).toEqual({ handled: true });
    expect(clienteMocks.sendButtons).toHaveBeenCalledWith({ to: WAID, bodyText: CLIENTE_MENU_BODY, buttons: CLIENTE_MENU_BUTTONS, ...SEND_OPTS });
  });

  it.each(['regresar al menú', 'regresa al inicio'])('rareza #1: en espera del número, la frase %j → goToMainMenu sin contar intento', async (text) => {
    expect(await run({ stage: ESPERA_NUM, type: 'text', text, slots: { cliente: { purpose: 'datos_pago' } } })).toEqual({ handled: true, goToMainMenu: true });
    expect([statePatches(), verificationAttempts]).toEqual([[], []]);
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
  });
});

describe('C1–C4 · CLIENTE:menu', () => {
  it('C1 · "↩️ Menú principal" → goToMainMenu', async () => {
    const result = await run({ stage: MENU, type: 'interactive', text: '↩️ Menú principal', interactiveBtnId: 'CLIENTE_MENU_PRINCIPAL', slots: {} });
    expect(result).toEqual({ handled: true, goToMainMenu: true });
  });

  it.each([
    ['CLIENTE_DATOS_PAGO', 'datos_pago'],
    ['CLIENTE_COMPROBANTE', 'comprobante']
  ])('C2/C3 · %s → espera_num_credito con su purpose; pide el número', async (interactiveBtnId, purpose) => {
    const result = await run({ stage: MENU, type: 'interactive', text: 'x', interactiveBtnId, slots: { otro: 1 } });
    expect(result).toEqual({ handled: true });
    expect(statePatches()).toEqual([{ stage: ESPERA_NUM, slots: { otro: 1, cliente: { purpose } } }]);
    expect(clienteMocks.sendText.mock.calls).toEqual([[{ to: WAID, text: ASK_NUMERO, ...SEND_OPTS }]]);
    expect(savedMessages()).toMatchObject([{ waId: WAID, text: ASK_NUMERO, type: 'text', messageId: OUT_IDS.text }]);
  });

  it('C4 · cualquier otra cosa re-envía el menú de cliente y lo guarda como interactive con su messageId', async () => {
    expect(await run({ stage: MENU, type: 'text', text: 'hola', slots: {} })).toEqual({ handled: true });
    expect(clienteMocks.sendButtons.mock.calls).toEqual([[{ to: WAID, bodyText: CLIENTE_MENU_BODY, buttons: CLIENTE_MENU_BUTTONS, ...SEND_OPTS }]]);
    expect(savedMessages()).toMatchObject([
      { waId: WAID, type: 'interactive', messageId: OUT_IDS.buttons, text: `${CLIENTE_MENU_BODY}\n\nOpciones: 💳 Datos para pagar | 🧾 Ya pagué | ↩️ Menú principal` }
    ]);
    expect(statePatches()).toEqual([]);
  });
});

describe('C5–C6 · CLIENTE:espera_num_credito, intento fallido (no existe o es de otro teléfono: el mismo camino)', () => {
  it('C5 · texto vacío (foto sin caption) → vuelve a pedir el número sin gastar intento', async () => {
    await run({ stage: ESPERA_NUM, type: 'image', text: '', slots: { cliente: { purpose: 'datos_pago' } } });
    expect([sentTexts(), statePatches(), verificationAttempts]).toEqual([[ASK_NUMERO], [], []]);
  });

  it.each([
    ['no existe', [CREDIT], '999999'],
    ['existe pero es de otro teléfono', [{ ...CREDIT, waId: '525598765432' }], '000123']
  ])('C6 · %s → se busca con el teléfono; se guarda el intento; aviso + pide el número; el stage y los slots no cambian', async (_label, credits, text) => {
    withCatalog({ credits });
    await run({ stage: ESPERA_NUM, type: 'text', text, slots: { otro: 1, cliente: { purpose: 'comprobante' } } });
    expect(clienteMocks.creditFindOne.mock.calls).toEqual([[{ numeroCredito: text, activo: true, waId: PHONE_FILTER }]]);
    expect(verificationAttempts).toEqual([{ waId: WAID, at: T0 }]);
    expect(statePatches()).toEqual([]);
    expect(clienteMocks.sendText.mock.calls).toEqual([[{ to: WAID, text: NOT_FOUND, ...SEND_OPTS }], [{ to: WAID, text: ASK_NUMERO, ...SEND_OPTS }]]);
  });

  it('C6 · de otro teléfono no deja ver el nombre del titular ni lo marca verificado', async () => {
    withCatalog({ credits: [{ ...CREDIT, waId: '525598765432' }] });
    await run({ stage: ESPERA_NUM, type: 'text', text: '000123', slots: {} });
    expect(JSON.stringify([clienteMocks.sendText.mock.calls, clienteMocks.sendButtons.mock.calls, savedMessages()])).not.toMatch(/Ana/);
    expect(JSON.stringify(statePatches())).not.toMatch(/clienteVerificado/);
  });

  // spec-21: de 4 a 10 dígitos se busca; si no existe, cuenta como intento fallido (C6).
  it.each(['1234', '12345', '1234567', '1234567890'])('%j (dentro del rango 4–10) → se busca; no existe → intento fallido', async (text) => {
    withCatalog({ credits: [CREDIT] });
    await run({ stage: ESPERA_NUM, type: 'text', text, slots: { cliente: { purpose: 'datos_pago' } } });
    expect(clienteMocks.creditFindOne).toHaveBeenCalledWith({ numeroCredito: text, activo: true, waId: PHONE_FILTER });
    expect(sentTexts()).toEqual([NOT_FOUND, ASK_NUMERO]);
  });

  it('C6 · crédito inactivo (de su teléfono) cuenta como no encontrado', async () => {
    withCatalog({ credits: [{ ...CREDIT, activo: false }] });
    await run({ stage: ESPERA_NUM, type: 'text', text: '000123', slots: {} });
    expect(sentTexts()).toEqual([NOT_FOUND, ASK_NUMERO]);
  });

  // spec-52 (decisión del Arquitecto): sin ningún dígito es como vacío.
  it.each([
    ['texto vacío', 'text', '', undefined],
    ['texto sin dígitos', 'text', 'hola', undefined],
    ['una pregunta', 'text', '¿cuál es?', undefined],
    ['un botón tocado (antes rareza #2)', 'interactive', '💳 Datos para pagar', 'CLIENTE_DATOS_PAGO']
  ])('spec-52: %s → vuelve a pedir el número, sin buscar ni gastar intento', async (_label, type, text, interactiveBtnId) => {
    await run({ stage: ESPERA_NUM, type, text, interactiveBtnId, slots: { cliente: { purpose: 'datos_pago' } } });
    expect(sentTexts()).toEqual([ASK_NUMERO]);
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
    expect([statePatches(), verificationAttempts]).toEqual([[], []]);
  });

  // spec-52 (cambio declarado; antes "El número de crédito tiene de 4 a 10 dígitos" y no contaba).
  it.each([
    ['3 dígitos', '123'],
    ['11 dígitos', '12345678901'],
    ['3 dígitos con guion', '12-3'],
    ['un dígito suelto en una frase', 'tengo 2 créditos']
  ])('spec-52: %s → "No encontramos…" + pide el número, cuenta como intento y no consulta la base', async (_label, text) => {
    await run({ stage: ESPERA_NUM, type: 'text', text, slots: { cliente: { purpose: 'datos_pago' } } });
    expect(sentTexts()).toEqual([NOT_FOUND, ASK_NUMERO]);
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
    expect([statePatches(), verificationAttempts]).toEqual([[], [{ waId: WAID, at: T0 }]]);
  });
});

describe('spec-52 · ningún texto del bot dice cuántos dígitos tiene un número de crédito', () => {
  it('ningún texto de las constantes del flujo de cliente menciona "dígitos"', () => {
    const texts = Object.values(clienteConstants).filter((value) => typeof value === 'string');
    expect(texts.filter((text) => /d[ií]gito/i.test(text))).toEqual([]);
  });
});

describe('C17 · stage CLIENTE: sin handler (spec-48, decisión 6: reemplaza la rareza #22)', () => {
  it('a medio "¿Tu nombre es…?" (pregunta quitada) → vuelve a pedir el número con su purpose, sin rastro del crédito ni del nombre', async () => {
    const slots = { otro: 1, cliente: { attempts: 1, numeroCredito: '000123', nombre: 'Ana María Ruiz', purpose: 'datos_pago' } };
    expect(await run({ stage: 'CLIENTE:confirma_nombre', type: 'interactive', text: 'Sí', interactiveBtnId: 'CLIENTE_NOMBRE_SI', slots })).toEqual({ handled: true });
    expect(statePatches()).toEqual([{ stage: ESPERA_NUM, slots: { otro: 1, cliente: { purpose: 'datos_pago' } } }]);
    expect(sentTexts()).toEqual([ASK_NUMERO]);
    expect(clienteMocks.sendButtons).not.toHaveBeenCalled();
  });

  it('cualquier otro stage desconocido → vuelve a pedir el número (sin purpose)', async () => {
    expect(await run({ stage: 'CLIENTE:otro', type: 'text', text: 'hola', slots: {} })).toEqual({ handled: true });
    expect(statePatches()).toEqual([{ stage: ESPERA_NUM, slots: { cliente: {} } }]);
    expect([sentTexts(), verificationAttempts]).toEqual([[ASK_NUMERO], []]);
  });
});

describe('spec-56 E1c · su número de cliente', () => {
  /** Sus créditos con número de cliente 1234 (de su teléfono, activos): los que encuentra la traducción. */
  function givenClientCredits(input: ClientCreditsInput): void {
    const credits = input.numerosCredito.map((numeroCredito) => ({ ...CREDIT, numeroCredito, numeroCliente: '1234' }));
    clienteMocks.creditPhonesLean.mockImplementation((filter) => Promise.resolve('numeroCliente' in filter ? credits : []));
  }

  it('"12-34" con un crédito sin liquidar → acierto: no cuenta intento ni dice "No encontramos…"', async () => {
    withCatalog({ credits: [] });
    givenClientCredits({ numerosCredito: ['007777'] });
    await run({ stage: ESPERA_NUM, type: 'text', text: '12-34', slots: { cliente: { purpose: 'datos_pago' } } });
    expect([verificationAttempts, sentTexts().includes(NOT_FOUND)]).toStrictEqual([[], false]);
  });

  it('con dos créditos sin liquidar (ambiguo) → intento fallido: "No encontramos…" y pide el número', async () => {
    withCatalog({ credits: [] });
    givenClientCredits({ numerosCredito: ['007777', '008888'] });
    await run({ stage: ESPERA_NUM, type: 'text', text: '1234', slots: { cliente: { purpose: 'datos_pago' } } });
    expect([verificationAttempts, sentTexts()]).toStrictEqual([[{ waId: WAID, at: T0 }], [NOT_FOUND, ASK_NUMERO]]);
  });
});
