// Verificación por el teléfono del crédito (spec-48 A4 y "Bordes decididos por el Arquitecto"), con el flujo de
// cliente real y la frontera de setup/clientes.setup.ts (los intentos fallidos en la BD falsa `verificationAttempts`).
// Esperados desde el spec:
// - coincide (el crédito está registrado al mismo WhatsApp; el 52 y el 521 cuentan igual) → verificado, como hoy:
//   datos para pagar o pedir el comprobante; `clienteVerificado` solo en ese camino; el nombre nunca se muestra;
// - 3 intentos fallidos por WhatsApp en una ventana MÓVIL de 24 h (los de las últimas 24 h); no se reinician al volver
//   al menú ni con un acierto; el 52 y el 521 cuentan juntos; con el tope, el botón y el número mandan el texto del tope.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Frontera aislada: setup/clientes.setup.ts (proyecto vitest "clientes", spec-03c).
import * as harness from './helpers/clienteModuleMocks.js';
import { verificationAttempts } from './helpers/verificationAttemptStore.js';
import { handleClienteFlow } from '../flows/cliente.flow.js';
import type { ClienteFlowFromInput, FailedAttemptsInput, FakeCredit } from './helpers/clienteModule.types.js';
import { PHONE_NUMBER_ID, WAID } from './helpers/incomingMessageFixtures.js';

const { clienteMocks, OUT_IDS, savedMessages, statePatches, testEnv, withCatalog } = harness;

const ESPERA_NUM = 'CLIENTE:espera_num_credito';
const WAID_521 = '5215512345678';
// spec-56 E2 (cambio declarado, "WD APRUEBA los textos de E2"): "número de cliente" en lo que pide y en el tope.
const ASK_NUMERO = 'Escribe tu número de cliente';
const ASK_RECEIPT = 'Envíame la foto o el PDF de tu comprobante de pago.';
const NOT_FOUND = 'No encontramos ese número, verifícalo.';
const CONTACTO_TEL = '55 1234 5678';
/** Tope de 3 intentos (texto con horario decidido por WD el 2026-12-02). */
const MAX_ATTEMPTS_WITH_TEL =
  `No pudimos encontrar tu número de cliente después de 3 intentos. Comunícate al ${CONTACTO_TEL} ` +
  'de lunes a viernes de 8:30 a.m. a 5:30 p.m. y con gusto te ayudamos.';
const MAX_ATTEMPTS_NO_TEL = 'No pudimos encontrar tu número de cliente después de 3 intentos.';
const DATOS_PAGO_TEXTS = [
  'Cuenta CLABE a depositar: 012180001234567890',
  'Número de referencia (concepto): REF-123',
  '📋 Copia la CLABE y la referencia para tu transferencia. Con estas tu puedes realizar tu transferencia.'
];
const CREDIT: FakeCredit = { numeroCredito: '000123', nombre: 'Ana María Ruiz', clabe: '012180001234567890', referencia: 'REF-123', activo: true, waId: WAID };
const UNKNOWN_NUMBER = '555555';
const T0 = new Date('2026-12-10T15:00:00.000Z');
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Un mensaje del cliente desde ese WhatsApp. */
function runFrom(input: ClienteFlowFromInput) {
  return handleClienteFlow({ senderPhoneNumberId: PHONE_NUMBER_ID, ...input });
}

/** Intentos fallidos por el camino real (un número de crédito que no existe), con el reloj donde esté. */
async function failAttempts(input: FailedAttemptsInput): Promise<void> {
  for (let attempt = 0; attempt < input.count; attempt += 1) {
    await runFrom({ waId: input.waId, stage: ESPERA_NUM, type: 'text', text: UNKNOWN_NUMBER, slots: { cliente: { purpose: 'datos_pago' } } });
  }
}

/** Olvida lo enviado y lo escrito antes del paso que se revisa (los intentos guardados se quedan). */
function clearSends(): void {
  for (const mock of [clienteMocks.sendText, clienteMocks.sendButtons, clienteMocks.conversationFindOneAndUpdate, clienteMocks.messageCreate, clienteMocks.creditFindOne]) {
    mock.mockClear();
  }
}

/** Textos enviados con `sendText`, en orden. */
function sentTexts(): unknown[] {
  return clienteMocks.sendText.mock.calls.map(([sent]) => sent.text);
}

beforeEach(() => {
  harness.resetClienteMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('coincide el teléfono → verificado', () => {
  it('"Ya pagué" → verificado y espera el comprobante, en una sola escritura; pide el comprobante; sin nombre', async () => {
    withCatalog({ credits: [CREDIT] });
    const result = await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: 'CR-000.123', slots: { otro: 1, cliente: { purpose: 'comprobante' } } });
    expect(result).toEqual({ handled: true });
    expect(statePatches()).toEqual([
      { clienteVerificado: true, stage: 'CLIENTE:espera_comprobante', slots: { otro: 1, cliente: { numeroCredito: '000123', purpose: 'comprobante' } } }
    ]);
    expect(sentTexts()).toEqual([ASK_RECEIPT]);
    expect(clienteMocks.sendButtons).not.toHaveBeenCalled();
    expect(verificationAttempts).toEqual([]);
  });

  it.each([
    ['datos_pago', { otro: 1, cliente: { purpose: 'datos_pago' } }],
    ['sin purpose', { otro: 1 }]
  ])('"Datos para pagar" (%s) → verificado, stage start sin slots.cliente y los datos de pago', async (_label, slots) => {
    withCatalog({ credits: [CREDIT] });
    await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: '000123', slots });
    expect(statePatches()).toEqual([{ clienteVerificado: true, stage: 'start', lastIntent: 'SALUDO', slots: { otro: 1 } }]);
    expect(sentTexts()).toEqual(DATOS_PAGO_TEXTS);
    expect(JSON.stringify(savedMessages())).not.toMatch(/Ana/);
  });

  it.each([
    ['crédito con 521, escribe con 52', WAID_521, WAID],
    ['crédito con 52, escribe con 521', WAID, WAID_521]
  ])('%s → es el mismo número: verificado', async (_label, creditWaId, writerWaId) => {
    withCatalog({ credits: [{ ...CREDIT, waId: creditWaId }] });
    await runFrom({ waId: writerWaId, stage: ESPERA_NUM, type: 'text', text: '000123', slots: {} });
    expect(statePatches()).toMatchObject([{ clienteVerificado: true }]);
    expect(sentTexts()).toEqual(DATOS_PAGO_TEXTS);
  });

  it('rareza #9: "Datos para pagar" sale del flujo ANTES de mandar los datos; sin menú ni cierre', async () => {
    withCatalog({ credits: [CREDIT] });
    await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: '000123', slots: { cliente: { purpose: 'datos_pago' } } });
    const lastPatch = Math.max(...clienteMocks.conversationFindOneAndUpdate.mock.invocationCallOrder);
    const firstSend = Math.min(...clienteMocks.sendText.mock.invocationCallOrder);
    expect(lastPatch).toBeLessThan(firstSend);
    expect(clienteMocks.sendButtons).not.toHaveBeenCalled();
  });

  it('rareza #18: los 3 mensajes de datos de pago se guardan con el messageId de Meta', async () => {
    withCatalog({ credits: [CREDIT] });
    await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: '000123', slots: {} });
    expect(savedMessages().map((message) => message.messageId)).toEqual([OUT_IDS.text, OUT_IDS.text, OUT_IDS.text]);
  });
});

describe('3 intentos fallidos por WhatsApp en las últimas 24 h', () => {
  it.each([
    [1, CONTACTO_TEL, NOT_FOUND],
    [2, '', NOT_FOUND],
    [2, CONTACTO_TEL, `No encontramos ese número, verifícalo o comunícate al ${CONTACTO_TEL}.`]
  ])('intento %i con teléfono %j → %j y vuelve a pedir el número', async (attempt, tel, expected) => {
    testEnv.CONTACTO_TEL = tel;
    await failAttempts({ count: attempt - 1, waId: WAID });
    clearSends();
    await failAttempts({ count: 1, waId: WAID });
    expect(sentTexts()).toEqual([expected, ASK_NUMERO]);
  });

  it.each([
    [CONTACTO_TEL, MAX_ATTEMPTS_WITH_TEL],
    ['', MAX_ATTEMPTS_NO_TEL]
  ])('el 3º (tel %j) → %j y regresa al menú principal', async (tel, expected) => {
    testEnv.CONTACTO_TEL = tel;
    await failAttempts({ count: 2, waId: WAID });
    clearSends();
    const result = await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: UNKNOWN_NUMBER, slots: {} });
    expect(result).toEqual({ handled: true, goToMainMenu: true });
    expect([sentTexts(), statePatches()]).toEqual([[expected], []]);
  });

  it.each(['CLIENTE_DATOS_PAGO', 'CLIENTE_COMPROBANTE'])('con el tope, volver al menú y tocar %s → el texto del tope (no se reinicia)', async (interactiveBtnId) => {
    testEnv.CONTACTO_TEL = CONTACTO_TEL;
    await failAttempts({ count: 3, waId: WAID });
    clearSends();
    const result = await runFrom({ waId: WAID, stage: 'CLIENTE:menu', type: 'interactive', text: 'x', interactiveBtnId, slots: {} });
    expect(result).toEqual({ handled: true, goToMainMenu: true });
    expect([sentTexts(), statePatches()]).toEqual([[MAX_ATTEMPTS_WITH_TEL], []]);
  });

  it('con el tope, aun su número correcto → el texto del tope, sin buscar, sin verificar y sin otro intento', async () => {
    withCatalog({ credits: [CREDIT] });
    await failAttempts({ count: 3, waId: WAID });
    clearSends();
    vi.setSystemTime(new Date(T0.getTime() + DAY_MS - 60_000));
    await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: '000123', slots: {} });
    expect([sentTexts(), statePatches(), verificationAttempts.length]).toEqual([[MAX_ATTEMPTS_NO_TEL], [], 3]);
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
  });

  // spec-52 (cambio declarado): el largo equivocado cuenta como intento; al 3º, el tope.
  it('3 intentos de largo equivocado ("123", "12345678901", "12-3") → el 3º da el tope y regresa al menú, sin consultar la base', async () => {
    for (const text of ['123', '12345678901']) await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text, slots: {} });
    clearSends();
    const result = await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: '12-3', slots: {} });
    expect(result).toEqual({ handled: true, goToMainMenu: true });
    expect([sentTexts(), verificationAttempts.length]).toEqual([[MAX_ATTEMPTS_NO_TEL], 3]);
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
  });

  it.each(['123', '12345678901', '999999'])('spec-52: con el tope, %j (con dígitos, cualquier largo) → el texto del tope, sin otro intento', async (text) => {
    await failAttempts({ count: 3, waId: WAID });
    clearSends();
    await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text, slots: {} });
    expect([sentTexts(), verificationAttempts.length]).toEqual([[MAX_ATTEMPTS_NO_TEL], 3]);
  });

  // spec-52 (b), decisión del Arquitecto: queda como hoy (casi no se alcanza: al tope el cliente vuelve al menú).
  it('spec-52: con el tope, un texto sin dígitos ("hola") → vuelve a pedir el número, sin otro intento', async () => {
    await failAttempts({ count: 3, waId: WAID });
    clearSends();
    await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: 'hola', slots: {} });
    expect([sentTexts(), verificationAttempts.length]).toEqual([[ASK_NUMERO], 3]);
  });

  it('ventana móvil: 1 fallo a T0 y 2 a T0+1h; a las 24 h y 1 s del primero solo vence ese → el siguiente fallo es el 3º', async () => {
    await failAttempts({ count: 1, waId: WAID });
    vi.setSystemTime(new Date(T0.getTime() + HOUR_MS));
    await failAttempts({ count: 2, waId: WAID });
    vi.setSystemTime(new Date(T0.getTime() + DAY_MS + 1000));
    clearSends();
    expect(await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: UNKNOWN_NUMBER, slots: {} })).toEqual({ handled: true, goToMainMenu: true });
    expect(sentTexts()).toEqual([MAX_ATTEMPTS_NO_TEL]);
  });

  it('pasadas 24 h del último fallo, todo vencido → vuelve a intentar: con su número queda verificado', async () => {
    withCatalog({ credits: [CREDIT] });
    await failAttempts({ count: 3, waId: WAID });
    vi.setSystemTime(new Date(T0.getTime() + DAY_MS + 1000));
    clearSends();
    await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: '000123', slots: {} });
    expect(sentTexts()).toEqual(DATOS_PAGO_TEXTS);
  });

  it('un acierto no reinicia: 2 fallos, verificado, y el siguiente fallo es el 3º', async () => {
    withCatalog({ credits: [CREDIT] });
    await failAttempts({ count: 2, waId: WAID });
    await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: '000123', slots: {} });
    clearSends();
    expect(await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: UNKNOWN_NUMBER, slots: {} })).toEqual({ handled: true, goToMainMenu: true });
    expect(sentTexts()).toEqual([MAX_ATTEMPTS_NO_TEL]);
  });

  it('el 52 y el 521 cuentan juntos: 2 fallos desde el 521 y 1 desde el 52 → el tope', async () => {
    await failAttempts({ count: 2, waId: WAID_521 });
    clearSends();
    expect(await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: UNKNOWN_NUMBER, slots: {} })).toEqual({ handled: true, goToMainMenu: true });
    expect(sentTexts()).toEqual([MAX_ATTEMPTS_NO_TEL]);
  });

  it('otro WhatsApp no comparte la cuenta', async () => {
    await failAttempts({ count: 3, waId: '525598765432' });
    clearSends();
    await runFrom({ waId: WAID, stage: ESPERA_NUM, type: 'text', text: UNKNOWN_NUMBER, slots: {} });
    expect(sentTexts()).toEqual([NOT_FOUND, ASK_NUMERO]);
  });
});
