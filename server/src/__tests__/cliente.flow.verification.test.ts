// Menú de cliente y verificación de identidad (spec-05; inventario C0–C12, C17). Se caracterizó en la Fase 1b y la
// Fase 2 (E3) cambió a propósito los esperados de las rarezas aprobadas por WD; cada uno lo dice ("rareza #N,
// arreglada en E3"). Reglas nuevas: misma regla de volver al menú que el resto del bot (#1), número de crédito de
// exactamente 6 dígitos sin consumir intento (#3), aviso + volver a pedir el número (#4), tope de 3 intentos con
// teléfono y regreso al menú (#6), "sí"/"no" escrito (#7), sin nombre guardado se vuelve a pedir el número (#8),
// salir del flujo ANTES de mandar los datos (#9), mensajes guardados con su messageId (#18). Un stage `CLIENTE:*`
// desconocido se queda como estaba (#22, decisión de WD). Corren reales cliente.flow, context.service, credit.service y los puros; solo se aísla la
// frontera (modelos, envío de WhatsApp, config). Los textos esperados son literales.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Frontera aislada: setup/clientes.setup.ts (proyecto vitest "clientes", spec-03c).
import * as harness from './helpers/clienteModuleMocks.js';
import { handleClienteFlow } from '../flows/cliente.flow.js';
import type { ClienteFlowTestInput, FakeCredit } from './helpers/clienteModule.types.js';
import { PHONE_NUMBER_ID, SEND_OPTS, WAID } from './helpers/incomingMessageFixtures.js';

const { clienteMocks, OUT_IDS, savedMessages, statePatches, testEnv, withCatalog } = harness;

const MENU = 'CLIENTE:menu';
const ESPERA_NUM = 'CLIENTE:espera_num_credito';
const CONFIRMA = 'CLIENTE:confirma_nombre';
const ASK_NUMERO = 'Escribe tu número de crédito';
const NOT_FOUND = 'No encontramos ese número, verifícalo.';
const MISMATCH = 'Ese número no corresponde, verifícalo.';
/** spec-21 "Aprobado por WD": el número de crédito tiene de 4 a 10 dígitos. */
const LENGTH_4_TO_10 = 'El número de crédito tiene de 4 a 10 dígitos';
const CONTACTO_TEL = '55 1234 5678';
/** Tope de 3 intentos (rareza #6; texto con horario decidido por WD el 2026-12-02). */
const MAX_ATTEMPTS_WITH_TEL =
  `No pudimos encontrar tu número de crédito después de 3 intentos. Comunícate al ${CONTACTO_TEL} ` +
  'de lunes a viernes de 8:30 a.m. a 5:30 p.m. y con gusto te ayudamos.';
const MAX_ATTEMPTS_NO_TEL = 'No pudimos encontrar tu número de crédito después de 3 intentos.';
const CLIENTE_MENU_BODY = '👤 *Menú de cliente*\n\n¿Qué necesitas?';
const CLIENTE_MENU_BUTTONS = [
  { id: 'CLIENTE_DATOS_PAGO', title: '💳 Datos para pagar' },
  { id: 'CLIENTE_COMPROBANTE', title: '🧾 Ya pagué' },
  { id: 'CLIENTE_MENU_PRINCIPAL', title: '↩️ Menú principal' }
];
const NOMBRE_BUTTONS = [{ id: 'CLIENTE_NOMBRE_SI', title: 'Sí' }, { id: 'CLIENTE_NOMBRE_NO', title: 'No' }];
const DATOS_PAGO_TEXTS = [
  'Cuenta CLABE a depositar: 012180001234567890',
  'Número de referencia (concepto): REF-123',
  '📋 Copia la CLABE y la referencia para tu transferencia. Con estas tu puedes realizar tu transferencia.'
];
const CREDIT: FakeCredit = { numeroCredito: '000123', nombre: 'Ana María Ruiz', clabe: '012180001234567890', referencia: 'REF-123', activo: true };
/** Número de 6 dígitos que no existe en el catálogo del caso. */
const UNKNOWN_NUMBER = '555555';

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

  it.each([
    [ESPERA_NUM, 'regresar al menú'],
    [ESPERA_NUM, 'regresa al inicio'],
    [CONFIRMA, 'regresar al menú']
  ])('rareza #1 (arreglada en E3): en %s, la frase %j → goToMainMenu sin contar intento', async (stage, text) => {
    const slots = { cliente: { attempts: 0, purpose: 'datos_pago', nombre: 'Ana' } };
    expect(await run({ stage, type: 'text', text, slots })).toEqual({ handled: true, goToMainMenu: true });
    expect(statePatches()).toEqual([]);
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
  ])('C2/C3 · %s → espera_num_credito con intentos en 0 y su purpose; pide el número', async (interactiveBtnId, purpose) => {
    const result = await run({ stage: MENU, type: 'interactive', text: 'x', interactiveBtnId, slots: { otro: 1, cliente: { attempts: 4 } } });
    expect(result).toEqual({ handled: true });
    expect(statePatches()).toEqual([{ stage: ESPERA_NUM, slots: { otro: 1, cliente: { attempts: 0, purpose } } }]);
    expect(clienteMocks.sendText.mock.calls).toEqual([[{ to: WAID, text: ASK_NUMERO, ...SEND_OPTS }]]);
    // rareza #18 (arreglada en E3): se guarda con el messageId que devolvió Meta.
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

describe('C5–C7 · CLIENTE:espera_num_credito', () => {
  it('C5 · texto vacío (foto sin caption) → vuelve a pedir el número sin sumar intento', async () => {
    await run({ stage: ESPERA_NUM, type: 'image', text: '', slots: { cliente: { attempts: 1 } } });
    expect(sentTexts()).toEqual([ASK_NUMERO]);
    expect(statePatches()).toEqual([]);
  });

  it('C6 · número inexistente → suma intento, borra número/nombre, conserva purpose, no cambia el stage; aviso + pide el número (rareza #4)', async () => {
    withCatalog({ credits: [CREDIT] });
    const slots = { otro: 1, cliente: { attempts: 0, numeroCredito: '999', nombre: 'X', purpose: 'comprobante' } };
    await run({ stage: ESPERA_NUM, type: 'text', text: '999999', slots });
    expect(clienteMocks.creditFindOne).toHaveBeenCalledWith({ numeroCredito: '999999', activo: true });
    expect(statePatches()).toEqual([{ slots: { otro: 1, cliente: { attempts: 1, purpose: 'comprobante' } } }]);
    expect(clienteMocks.sendText.mock.calls).toEqual([[{ to: WAID, text: NOT_FOUND, ...SEND_OPTS }], [{ to: WAID, text: ASK_NUMERO, ...SEND_OPTS }]]);
  });

  // spec-21: de 4 a 10 dígitos se busca; si no existe, cuenta como intento fallido (C6).
  it.each(['1234', '12345', '1234567', '1234567890'])('%j (dentro del rango 4–10) → se busca; no existe → intento fallido', async (text) => {
    withCatalog({ credits: [CREDIT] });
    await run({ stage: ESPERA_NUM, type: 'text', text, slots: { cliente: { attempts: 0, purpose: 'datos_pago' } } });
    expect(clienteMocks.creditFindOne).toHaveBeenCalledWith({ numeroCredito: text, activo: true });
    expect(sentTexts()).toEqual([NOT_FOUND, ASK_NUMERO]);
  });

  it('C6 · crédito inactivo cuenta como no encontrado', async () => {
    withCatalog({ credits: [{ ...CREDIT, activo: false }] });
    await run({ stage: ESPERA_NUM, type: 'text', text: '000123', slots: {} });
    expect(sentTexts()).toEqual([NOT_FOUND, ASK_NUMERO]);
  });

  it.each([
    [1, CONTACTO_TEL, NOT_FOUND],
    [2, '', NOT_FOUND],
    [2, CONTACTO_TEL, `No encontramos ese número, verifícalo o comunícate al ${CONTACTO_TEL}.`]
  ])('C6 · intento %i con teléfono %j → %j y vuelve a pedir el número', async (attempt, tel, expected) => {
    testEnv.CONTACTO_TEL = tel;
    await run({ stage: ESPERA_NUM, type: 'text', text: UNKNOWN_NUMBER, slots: { cliente: { attempts: attempt - 1, purpose: 'datos_pago' } } });
    expect(sentTexts()).toEqual([expected, ASK_NUMERO]);
    expect(statePatches()).toEqual([{ slots: { cliente: { attempts: attempt, purpose: 'datos_pago' } } }]);
  });

  it.each([
    [CONTACTO_TEL, MAX_ATTEMPTS_WITH_TEL],
    ['', MAX_ATTEMPTS_NO_TEL]
  ])('rareza #6 (arreglada en E3): 3er intento fallido (tel %j) → %j y regresa al menú principal', async (tel, expected) => {
    testEnv.CONTACTO_TEL = tel;
    const result = await run({ stage: ESPERA_NUM, type: 'text', text: UNKNOWN_NUMBER, slots: { cliente: { attempts: 2, purpose: 'datos_pago' } } });
    expect(result).toEqual({ handled: true, goToMainMenu: true });
    expect(sentTexts()).toEqual([expected]);
    expect(statePatches()).toEqual([]);
  });

  it.each([
    ['texto sin dígitos', 'text', 'hola', undefined],
    ['dígitos sueltos', 'text', 'tengo 2 créditos', undefined],
    // spec-21 "Inventario": 3 y 11 dígitos quedan fuera del rango (literales).
    ['3 dígitos', 'text', '123', undefined],
    ['11 dígitos', 'text', '12345678901', undefined],
    ['un botón tocado (antes rareza #2)', 'interactive', '💳 Datos para pagar', 'CLIENTE_DATOS_PAGO']
  ])('rareza #3 (arreglada en E3): %s → "El número de crédito tiene de 4 a 10 dígitos", sin buscar ni contar intento', async (_label, type, text, interactiveBtnId) => {
    await run({ stage: ESPERA_NUM, type, text, interactiveBtnId, slots: { cliente: { attempts: 1, purpose: 'datos_pago' } } });
    expect(sentTexts()).toEqual([LENGTH_4_TO_10]);
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
    expect(statePatches()).toEqual([]);
  });

  it('C7 · encontrado (solo dígitos) → confirma_nombre con el crédito en slots y pregunta el nombre con Sí/No', async () => {
    withCatalog({ credits: [CREDIT] });
    await run({ stage: ESPERA_NUM, type: 'text', text: 'CR-000.123', slots: { otro: 1, cliente: { attempts: 1, purpose: 'comprobante' } } });
    expect(clienteMocks.creditFindOne).toHaveBeenCalledWith({ numeroCredito: '000123', activo: true });
    expect(statePatches()).toEqual([
      {
        stage: CONFIRMA,
        slots: { otro: 1, cliente: { attempts: 1, numeroCredito: '000123', nombre: 'Ana María Ruiz', purpose: 'comprobante' } }
      }
    ]);
    expect(clienteMocks.sendButtons.mock.calls).toEqual([[{ to: WAID, bodyText: '¿Tu nombre es Ana M.?', buttons: NOMBRE_BUTTONS, ...SEND_OPTS }]]);
    expect(savedMessages()).toMatchObject([
      { type: 'interactive', messageId: OUT_IDS.buttons, text: '¿Tu nombre es Ana M.?\n\nOpciones: Sí | No' }
    ]);
  });
});

describe('C8–C12 · CLIENTE:confirma_nombre', () => {
  const confirmSlots = { otro: 1, cliente: { attempts: 1, numeroCredito: '000123', nombre: 'Ana María Ruiz', purpose: 'datos_pago' } };

  it('C8 · "Sí" pero el crédito ya no está activo → espera_num_credito con intentos en 0 (sin teléfono)', async () => {
    testEnv.CONTACTO_TEL = CONTACTO_TEL;
    withCatalog({ credits: [{ ...CREDIT, activo: false }] });
    const slots = { cliente: { attempts: 4, numeroCredito: '000123', nombre: 'Ana', purpose: 'comprobante' } };
    await run({ stage: CONFIRMA, type: 'interactive', text: 'Sí', interactiveBtnId: 'CLIENTE_NOMBRE_SI', slots });
    expect(statePatches()).toEqual([{ stage: ESPERA_NUM, slots: { cliente: { attempts: 0, purpose: 'comprobante' } } }]);
    expect(sentTexts()).toEqual([NOT_FOUND]);
  });

  it('C9 · "Sí" con purpose comprobante → verificado, espera_comprobante (slots intactos) y pide el comprobante', async () => {
    withCatalog({ credits: [CREDIT] });
    const slots = { cliente: { ...confirmSlots.cliente, purpose: 'comprobante' } };
    await run({ stage: CONFIRMA, type: 'interactive', text: 'Sí', interactiveBtnId: 'CLIENTE_NOMBRE_SI', slots });
    expect(statePatches()).toEqual([{ clienteVerificado: true }, { stage: 'CLIENTE:espera_comprobante' }]);
    expect(sentTexts()).toEqual(['Envíame la foto o el PDF de tu comprobante de pago.']);
  });

  it.each([
    ['datos_pago', confirmSlots],
    ['sin purpose (conversación vieja)', { otro: 1, cliente: { numeroCredito: '000123', nombre: 'Ana' } }]
  ])('C10 · "Sí" con %s → verificado, stage start sin slots.cliente y datos de pago', async (_label, slots) => {
    withCatalog({ credits: [CREDIT] });
    await run({ stage: CONFIRMA, type: 'interactive', text: 'Sí', interactiveBtnId: 'CLIENTE_NOMBRE_SI', slots });
    expect(statePatches()).toEqual([{ clienteVerificado: true }, { stage: 'start', lastIntent: 'SALUDO', slots: { otro: 1 } }]);
    expect(sentTexts()).toEqual(DATOS_PAGO_TEXTS);
  });

  it('rareza #9 (arreglada en E3): "Datos para pagar" sale del flujo ANTES de mandar los datos; sin menú ni cierre', async () => {
    withCatalog({ credits: [CREDIT] });
    await run({ stage: CONFIRMA, type: 'interactive', text: 'Sí', interactiveBtnId: 'CLIENTE_NOMBRE_SI', slots: confirmSlots });
    const lastPatch = Math.max(...clienteMocks.conversationFindOneAndUpdate.mock.invocationCallOrder);
    const firstSend = Math.min(...clienteMocks.sendText.mock.invocationCallOrder);
    expect(lastPatch).toBeLessThan(firstSend);
    expect(clienteMocks.sendButtons).not.toHaveBeenCalled();
  });

  it('rareza #18 (arreglada en E3): los 3 mensajes de datos de pago se guardan con el messageId de Meta', async () => {
    withCatalog({ credits: [CREDIT] });
    await run({ stage: CONFIRMA, type: 'interactive', text: 'Sí', interactiveBtnId: 'CLIENTE_NOMBRE_SI', slots: confirmSlots });
    expect(savedMessages().map((message) => message.messageId)).toEqual([OUT_IDS.text, OUT_IDS.text, OUT_IDS.text]);
  });

  it.each([
    [1, '', [MISMATCH, ASK_NUMERO]],
    [2, CONTACTO_TEL, [`Ese número no corresponde, verifícalo o comunícate al ${CONTACTO_TEL}.`, ASK_NUMERO]]
  ])('C11 · "No" (intento %i, tel %j) → espera_num_credito, aviso y pide el número', async (attempt, tel, expected) => {
    testEnv.CONTACTO_TEL = tel;
    const slots = { otro: 1, cliente: { ...confirmSlots.cliente, attempts: attempt - 1 } };
    await run({ stage: CONFIRMA, type: 'interactive', text: 'No', interactiveBtnId: 'CLIENTE_NOMBRE_NO', slots });
    expect(statePatches()).toEqual([{ stage: ESPERA_NUM, slots: { otro: 1, cliente: { attempts: attempt, purpose: 'datos_pago' } } }]);
    expect(sentTexts()).toEqual(expected);
  });

  it('rareza #6 (arreglada en E3): "No" en el 3er intento → teléfono de contacto y regresa al menú principal', async () => {
    testEnv.CONTACTO_TEL = CONTACTO_TEL;
    const slots = { cliente: { ...confirmSlots.cliente, attempts: 2 } };
    const result = await run({ stage: CONFIRMA, type: 'interactive', text: 'No', interactiveBtnId: 'CLIENTE_NOMBRE_NO', slots });
    expect(result).toEqual({ handled: true, goToMainMenu: true });
    expect(sentTexts()).toEqual([MAX_ATTEMPTS_WITH_TEL]);
    expect(statePatches()).toEqual([]);
  });

  it.each(['sí', 'Sí', 'si'])('rareza #7 (arreglada en E3): escribir %j cuenta como "Sí" → datos de pago', async (text) => {
    withCatalog({ credits: [CREDIT] });
    await run({ stage: CONFIRMA, type: 'text', text, slots: confirmSlots });
    expect(statePatches()).toEqual([{ clienteVerificado: true }, { stage: 'start', lastIntent: 'SALUDO', slots: { otro: 1 } }]);
    expect(sentTexts()).toEqual(DATOS_PAGO_TEXTS);
  });

  it('rareza #7 (arreglada en E3): escribir "no" cuenta como "No" → intento fallido', async () => {
    await run({ stage: CONFIRMA, type: 'text', text: 'no', slots: confirmSlots });
    expect(statePatches()).toEqual([{ stage: ESPERA_NUM, slots: { otro: 1, cliente: { attempts: 2, purpose: 'datos_pago' } } }]);
    expect(sentTexts()).toEqual([MISMATCH, ASK_NUMERO]);
  });

  it('C12 · otra respuesta escrita → se repite la pregunta con el nombre guardado', async () => {
    await run({ stage: CONFIRMA, type: 'text', text: 'hola', slots: confirmSlots });
    expect(clienteMocks.sendButtons.mock.calls).toEqual([[{ to: WAID, bodyText: '¿Tu nombre es Ana M.?', buttons: NOMBRE_BUTTONS, ...SEND_OPTS }]]);
    expect(statePatches()).toEqual([]);
    expect(clienteMocks.creditFindOne).not.toHaveBeenCalled();
  });

  it('rareza #8 (arreglada en E3): sin nombre guardado → vuelve a espera_num_credito (mismos intentos) y pide el número', async () => {
    await run({ stage: CONFIRMA, type: 'text', text: 'hola', slots: { otro: 1, cliente: { attempts: 1, numeroCredito: '000123', purpose: 'datos_pago' } } });
    expect(clienteMocks.sendButtons).not.toHaveBeenCalled();
    expect(statePatches()).toEqual([{ stage: ESPERA_NUM, slots: { otro: 1, cliente: { attempts: 1, purpose: 'datos_pago' } } }]);
    expect(sentTexts()).toEqual([ASK_NUMERO]);
  });
});

describe('C17 · stage CLIENTE:* desconocido (rareza #22: WD decidió conservarlo, 2026-12-02)', () => {
  it('lo que no es escape devuelve handled:false (la escalera sigue) y no manda nada ni toca BD', async () => {
    expect(await run({ stage: 'CLIENTE:otro', type: 'text', text: 'hola', slots: {} })).toEqual({ handled: false });
    expect(clienteMocks.sendText).not.toHaveBeenCalled();
    expect(clienteMocks.sendButtons).not.toHaveBeenCalled();
    expect(statePatches()).toEqual([]);
  });
});
