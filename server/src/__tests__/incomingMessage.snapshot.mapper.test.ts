// Tests de mappers/incomingMessage.mapper.ts (spec-02 Fase 2), parte 2: la foto de la conversación (P6) y los atajos
// de texto del flujo de prospectos. Separado de incomingMessage.mapper.test.ts (spec-28) para que ningún archivo pase
// de 300 líneas; los casos se movieron tal cual. Funciones puras: sin mocks.
import { describe, it, expect } from 'vitest';
import { toConversationSnapshot, asksForInformation, isInBotFlow } from '../mappers/incomingMessage.mapper';

// spec-08 (cambio declarado): el snapshot ya no lleva subscriptionOfferPending, aunque una conversación vieja en BD
// todavía lo tenga. spec-43 (cambio declarado): lleva clienteVerificado (solo `true` cuenta; sin conversación, false).
describe('toConversationSnapshot (P6)', () => {
  it('sin conversación → etapa "start", intención vacía, sin slots', () => {
    expect(toConversationSnapshot({ conversation: null })).toStrictEqual({ stage: 'start', lastIntent: '', slots: undefined, attentionStatus: null, clienteVerificado: false });
    expect(toConversationSnapshot({ conversation: undefined })).toStrictEqual({ stage: 'start', lastIntent: '', slots: undefined, attentionStatus: null, clienteVerificado: false });
  });

  it('con conversación → copia stage, lastIntent y slots; una oferta de suscripción vieja en BD se ignora', () => {
    const conversation = { stage: 'CLIENTE:MENU', lastIntent: 'PAGOS', slots: { numeroCredito: '123' }, subscriptionOfferPending: true, clienteVerificado: true };
    expect(toConversationSnapshot({ conversation })).toStrictEqual({
      stage: 'CLIENTE:MENU', lastIntent: 'PAGOS', slots: { numeroCredito: '123' }, attentionStatus: null, clienteVerificado: true
    });
  });

  it('etapa vacía → "start"; slots que no son objeto → undefined', () => {
    const conversation = { stage: '', lastIntent: '', slots: 'roto', clienteVerificado: false };
    expect(toConversationSnapshot({ conversation })).toStrictEqual({ stage: 'start', lastIntent: '', slots: undefined, attentionStatus: null, clienteVerificado: false });
  });

  // spec-14 A4a: la foto lleva el estado de la solicitud de atención personalizada (o null si no hay).
  it.each(['ASKING_NAME', 'WRITING', 'QUEUED'] as const)('con solicitud de atención en %s → attentionStatus %s', (status) => {
    const conversation = { stage: 'ASESOR', lastIntent: 'ATENCION', slots: {}, attention: { status, reasonMessages: 1 }, clienteVerificado: false };
    expect(toConversationSnapshot({ conversation }).attentionStatus).toBe(status);
  });

  it('sin solicitud (attention null, como queda por default) → attentionStatus null', () => {
    const conversation = { stage: 'start', lastIntent: '', slots: {}, attention: null, clienteVerificado: false };
    expect(toConversationSnapshot({ conversation }).attentionStatus).toBeNull();
  });
});

// spec-11/12: el único flujo del bot con preguntas es el de prospectos (stage exacto "PROSPECTO"); la pre-solicitud vieja
// se borró en spec-12 (paso 1).
describe('isInBotFlow', () => {
  it.each([
    ['PROSPECTO', true],
    ['prospecto', false],
    ['PROSPECTO:STATE', false],
    ['start', false],
    ['CLIENTE:MENU', false],
    ['ASESOR', false]
  ])('etapa %s → %s', (stage, expected) => {
    expect(isInBotFlow({ stage })).toBe(expected);
  });
});

// spec-11: "información" entra al flujo de prospectos (E27). Recibe el texto ya en forma `menuCandidate` (minúsculas,
// sin acentos).
describe('asksForInformation', () => {
  it.each([
    ['quiero informacion', true],
    ['informacion', true],
    ['mas informacion por favor', true],
    ['hola', false],
    ['info', false]
  ])('%j → %s', (text, expected) => {
    expect(asksForInformation({ text })).toBe(expected);
  });
});
