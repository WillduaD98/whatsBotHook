// Flujo de la solicitud de atención personalizada (flows/attention.flow.ts, spec-14 A4a). Reemplaza a asesor.flow.test
// (el flujo de asesor se borró en esta ronda). Frontera falsa: setup/clientes.setup.ts (WhatsApp y modelos);
// attention.service, clienteCredito.service, prospect.service y context.service corren reales. Esperados desde spec-14
// "A4: alcance final aprobado" (WD 2026-12-07) y "1.- atencion personal, 2.- B, 3.- …":
// - Cualquiera puede pedirla. Entrar cierra el prospecto en curso (PASO_A_PERSONA). Pregunta "¿Cuál es tu nombre?",
//   salvo que ya se tenga (cliente con crédito o prospecto con nombre): entonces "Cuéntanos en qué te podemos ayudar".
// - Con el 1.er mensaje del motivo, una sola vez: "¿Es todo o quieres agregar algo más?" con el botón "Es todo ✅"; la
//   conversación ya aparece en la cola (ASESOR) como "Escribiendo…".
// - Mientras escribe (WRITING) todo texto se suma al motivo, también "hola" y "menú", sin respuesta; solo "Es todo ✅"
//   cambia el estado: "Listo ✅ Alguien del equipo te escribe por aquí {CLIENTE_CONTACT_HOURS}" (un solo punto, spec-19) y queda en espera.
// - En espera los escapes siguen como hoy (los de asesor.flow.test): NAV_MENU, "menú", "regresar" o un saludo → menú
//   principal; NAV_FAQ o MENU_FAQ → FAQ; cualquier otra cosa → silencio.
// - 3.er "no entendí" seguido: "Parece que no te estoy entendiendo 🙏 Puedes llamarnos al {CONTACTO_TEL}
//   {CLIENTE_CONTACT_HOURS}, o pedir atención personalizada aquí mismo." con "Atención personal" y "Menú"; sin teléfono,
//   "Parece que no te estoy entendiendo 🙏 Puedes pedir atención personalizada aquí mismo." (aprobado por WD).
// - "Conductas que reportó Tests" (spec-14): entra a la cola desde el 1.er mensaje del motivo, como "Escribiendo…" (WD
//   "me parece bien"); desde el 11.º mensaje del motivo no se suma ni se avisa (decisión del Arquitecto: tope de limits).
// - Los datos van en Conversation y nunca a los logs (no se revisan aquí).
import { describe, expect, it } from 'vitest';
import {
  answerAttentionQuestion,
  enterAttention,
  handleQueueEscapes,
  sendUnknownEscalation,
  writeAttentionReason
} from '../flows/attention.flow.js';
import { ATTENTION_NAME_QUESTION, ATTENTION_REASON_QUESTION, expectAttentionStarted } from './helpers/attentionExpectations.js';
import type { AttentionMessageCaseInput, QueueEscapeCaseInput } from './helpers/botFlows.types.js';
import { attentionWrites, clienteMocks as m, savedMessages, statePatches, testEnv, withCatalog } from './helpers/clienteModuleMocks.js';
import './helpers/clienteQuietReset.js';

const WAID = '525512345678';
const SEND_OPTS = { senderPhoneNumberId: 'test-inbound-phone-number-id' };
const HOURS = 'de lunes a viernes de 8:30 a.m. a 5:30 p.m.';
const ANYTHING_ELSE = '¿Es todo o quieres agregar algo más?';
const DONE_BUTTON = { id: 'ATTENTION_DONE', title: 'Es todo ✅' };
// spec-19 "Doble punto" (líneas 52–55): el horario ya termina en "p.m."; el texto no lleva otro punto.
const QUEUED = `Listo ✅ Alguien del equipo te escribe por aquí ${HOURS}`;
const MOVED = { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
const NOT_MOVED = { acknowledged: true, matchedCount: 0, modifiedCount: 0 };

/** Un mensaje de texto cualquiera para el flujo, cambiando solo lo que pide el caso. */
function messageOf(input: AttentionMessageCaseInput) {
  return { waId: WAID, type: 'text', text: 'no me llegó mi depósito', interactiveBtnId: undefined, opts: SEND_OPTS, ...input };
}

/** Corre los escapes de la cola con un texto cualquiera sin botón, cambiando solo lo que pide el caso. */
function runQueue(input: QueueEscapeCaseInput): ReturnType<typeof handleQueueEscapes> {
  return handleQueueEscapes({ text: 'necesito ayuda con mi pago', interactiveBtnId: undefined, exitCandidate: 'necesitoayudaconmipago', ...input });
}

/** Lo que se mandó por texto, en orden. */
function sentTexts(): string[] {
  return m.sendText.mock.calls.map(([sent]) => sent.text);
}

describe('enterAttention · cualquiera puede pedirla', () => {
  it('sin crédito ni prospecto con nombre → pregunta el nombre; cierra el prospecto en curso', async () => {
    await enterAttention({ waId: WAID, sendOptions: SEND_OPTS });
    expect(m.prospectUpdateOne).toHaveBeenCalledWith(
      { waId: WAID, outcome: 'EN_CURSO' },
      { $set: { step: 'DONE', outcome: 'PASO_A_PERSONA', finishedAt: expect.any(Date) } }
    );
    expectAttentionStarted({ status: 'ASKING_NAME', name: null });
    expect(sentTexts()).toStrictEqual([ATTENTION_NAME_QUESTION]);
    expect(savedMessages().map((message) => message.text)).toStrictEqual([ATTENTION_NAME_QUESTION]);
  });

  it('prospecto que ya dio su nombre → pregunta directo el motivo, con ese nombre', async () => {
    m.prospectFindOne.mockResolvedValue({ waId: WAID, fullName: '  Ana López  ' });
    await enterAttention({ waId: WAID, sendOptions: SEND_OPTS });
    expectAttentionStarted({ status: 'ASKING_REASON', name: 'Ana López' });
    expect(sentTexts()).toStrictEqual([ATTENTION_REASON_QUESTION]);
  });

  it('cliente con crédito → su nombre del crédito, aunque también tenga prospecto', async () => {
    withCatalog({
      clientes: [{ waId: WAID, numeroCredito: '000123', racha: 0, nivel: 1, limite: 0, activo: true }],
      credits: [{ numeroCredito: '000123', nombre: 'Ana María Ruiz', clabe: '0', referencia: 'R', activo: true }]
    });
    m.prospectFindOne.mockResolvedValue({ waId: WAID, fullName: 'Otro Nombre' });
    await enterAttention({ waId: WAID, sendOptions: SEND_OPTS });
    expectAttentionStarted({ status: 'ASKING_REASON', name: 'Ana María Ruiz' });
  });
});

describe('answerAttentionQuestion · nombre y motivo', () => {
  it('un botón no es respuesta → no lo atiende (sigue la escalera)', async () => {
    const result = await answerAttentionQuestion({ ...messageOf({ type: 'interactive', interactiveBtnId: 'NAV_MENU' }), status: 'ASKING_NAME' });
    expect(result).toStrictEqual({ handled: false });
    expect(attentionWrites()).toStrictEqual([]);
  });

  it('nombre → se guarda (sin espacios de sobra) y se pregunta el motivo', async () => {
    m.conversationUpdateOne.mockResolvedValue(MOVED);
    const result = await answerAttentionQuestion({ ...messageOf({ text: '  Ana López ' }), status: 'ASKING_NAME' });
    expect(result).toStrictEqual({ handled: true });
    expect(attentionWrites()).toStrictEqual([[
      { waId: WAID, stage: 'ATENCION', 'attention.status': 'ASKING_NAME' },
      { $set: { 'attention.name': 'Ana López', 'attention.status': 'ASKING_REASON' } }
    ]]);
    expect(sentTexts()).toStrictEqual([ATTENTION_REASON_QUESTION]);
  });

  it.each([
    ['vacío', '   '],
    ['de 121 caracteres', 'A'.repeat(121)]
  ])('nombre %s → se vuelve a pedir, sin guardar', async (_label, text) => {
    const result = await answerAttentionQuestion({ ...messageOf({ text }), status: 'ASKING_NAME' });
    expect(result).toStrictEqual({ handled: true });
    expect(attentionWrites()).toStrictEqual([]);
    expect(sentTexts()).toStrictEqual([ATTENTION_NAME_QUESTION]);
  });

  it('nombre de 120 caracteres → se acepta', async () => {
    m.conversationUpdateOne.mockResolvedValue(MOVED);
    await answerAttentionQuestion({ ...messageOf({ text: 'A'.repeat(120) }), status: 'ASKING_NAME' });
    expect(sentTexts()).toStrictEqual([ATTENTION_REASON_QUESTION]);
  });

  it('1.er mensaje del motivo → entra a la cola (ASESOR) como "Escribiendo…" y se pregunta UNA vez si es todo', async () => {
    m.conversationUpdateOne.mockResolvedValue(MOVED);
    const result = await answerAttentionQuestion({ ...messageOf({}), status: 'ASKING_REASON' });
    expect(result).toStrictEqual({ handled: true });
    expect(attentionWrites()).toStrictEqual([[
      { waId: WAID, stage: 'ATENCION', 'attention.status': 'ASKING_REASON' },
      {
        $set: {
          stage: 'ASESOR',
          'attention.reason': 'no me llegó mi depósito',
          'attention.reasonMessages': 1,
          'attention.asesorSince': expect.any(Date),
          'attention.status': 'WRITING'
        }
      }
    ]]);
    expect(m.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: ANYTHING_ELSE, buttons: [DONE_BUTTON], ...SEND_OPTS }]]);
  });

  it('motivo sin texto (una foto sin pie) → se vuelve a preguntar el motivo', async () => {
    await answerAttentionQuestion({ ...messageOf({ type: 'image', text: '' }), status: 'ASKING_REASON' });
    expect(attentionWrites()).toStrictEqual([]);
    expect(sentTexts()).toStrictEqual([ATTENTION_REASON_QUESTION]);
  });

  it('otro mensaje ya la metió a la cola → este se suma al motivo, sin volver a preguntar si es todo', async () => {
    m.conversationUpdateOne.mockResolvedValueOnce(NOT_MOVED).mockResolvedValue(MOVED);
    await answerAttentionQuestion({ ...messageOf({ text: 'y otra cosa' }), status: 'ASKING_REASON' });
    expect(attentionWrites()).toHaveLength(2);
    expect(m.sendButtons).not.toHaveBeenCalled();
  });
});

describe('writeAttentionReason · escribiendo el motivo', () => {
  it.each(['y también quiero renovar', 'hola', 'menú'])('%j → se suma al motivo, sin responder (sin detectar palabras)', async (text) => {
    await writeAttentionReason(messageOf({ text }));
    const [[filter, pipeline]] = attentionWrites();
    expect(filter).toStrictEqual({ waId: WAID, stage: 'ASESOR', 'attention.status': 'WRITING', 'attention.reasonMessages': { $lt: 10 } });
    expect(JSON.stringify(pipeline)).toContain(JSON.stringify({ $literal: text }));
    expect(JSON.stringify(pipeline)).toContain('2000');
    expect(m.sendText).not.toHaveBeenCalled();
    expect(m.sendButtons).not.toHaveBeenCalled();
  });

  it('"Es todo ✅" → pasa a en espera y confirma con el horario', async () => {
    m.conversationUpdateOne.mockResolvedValue(MOVED);
    await writeAttentionReason(messageOf({ type: 'interactive', text: 'Es todo ✅', interactiveBtnId: 'ATTENTION_DONE' }));
    expect(attentionWrites()).toStrictEqual([[
      { waId: WAID, stage: 'ASESOR', 'attention.status': 'WRITING' },
      { $set: { 'attention.status': 'QUEUED' } }
    ]]);
    expect(sentTexts()).toStrictEqual([QUEUED]);
  });

  it('"Es todo ✅" que ya no aplica (otro lo dejó en espera) → no confirma otra vez', async () => {
    m.conversationUpdateOne.mockResolvedValue(NOT_MOVED);
    await writeAttentionReason(messageOf({ type: 'interactive', interactiveBtnId: 'ATTENTION_DONE' }));
    expect(m.sendText).not.toHaveBeenCalled();
  });

  it.each([
    ['otro botón', { type: 'interactive', interactiveBtnId: 'NAV_MENU' }],
    ['una foto', { type: 'image', text: '' }]
  ])('%s → se ignora en silencio', async (_label, input) => {
    await writeAttentionReason(messageOf(input));
    expect(attentionWrites()).toStrictEqual([]);
    expect(m.sendText).not.toHaveBeenCalled();
  });
});

describe('handleQueueEscapes · en espera, los escapes de siempre', () => {
  it('botón NAV_MENU → menú principal', () => {
    expect(runQueue({ interactiveBtnId: 'NAV_MENU' })).toStrictEqual({ handled: true, goToMainMenu: true });
  });

  it.each(['NAV_FAQ', 'MENU_FAQ'])('botón %s → preguntas frecuentes', (interactiveBtnId) => {
    expect(runQueue({ interactiveBtnId })).toStrictEqual({ handled: true, goToFaqMenu: true });
  });

  it.each([
    ['"menu"', { text: 'Menú', exitCandidate: 'menu' }],
    ['"regresar al menú"', { text: 'regresar', exitCandidate: 'regresar' }],
    ['un saludo', { text: 'Hola', exitCandidate: 'hola' }]
  ])('%s → menú principal', (_label, input) => {
    expect(runQueue(input)).toStrictEqual({ handled: true, goToMainMenu: true });
  });

  it.each([
    ['cualquier otro texto', {}],
    ['un botón de otro flujo', { interactiveBtnId: 'PRS_HAS_BUSINESS_YES' }],
    ['"quiero suscribirme"', { text: 'quiero suscribirme', exitCandidate: 'quierosuscribirme' }]
  ])('%s → silencio: atendido, sin mandar ni escribir nada', (_label, input) => {
    expect(runQueue(input)).toStrictEqual({ handled: true });
    expect(m.sendText).not.toHaveBeenCalled();
    expect(statePatches()).toStrictEqual([]);
  });
});

describe('sendUnknownEscalation · 3.er "no entendí" seguido', () => {
  const BUTTONS = [{ id: 'ATTENTION_MENU', title: 'Atención personal' }, { id: 'NAV_MENU', title: 'Menú' }];

  it('con teléfono de contacto → el teléfono con el horario, y los botones "Atención personal" y "Menú"', async () => {
    testEnv.CONTACTO_TEL = '477 123 4567';
    await sendUnknownEscalation({ waId: WAID, opts: SEND_OPTS });
    expect(m.sendButtons.mock.calls).toStrictEqual([[{
      to: WAID,
      bodyText: `Parece que no te estoy entendiendo 🙏 Puedes llamarnos al 477 123 4567 ${HOURS}, o pedir atención personalizada aquí mismo.`,
      buttons: BUTTONS,
      ...SEND_OPTS
    }]]);
  });

  it('sin teléfono de contacto → se omite esa parte', async () => {
    await sendUnknownEscalation({ waId: WAID, opts: SEND_OPTS });
    expect(m.sendButtons.mock.calls).toStrictEqual([[
      { to: WAID, bodyText: 'Parece que no te estoy entendiendo 🙏 Puedes pedir atención personalizada aquí mismo.', buttons: BUTTONS, ...SEND_OPTS }
    ]]);
  });
});
