// Revisión compartida de "empezó una solicitud de atención personalizada" (spec-14 A4a, enterAttention) en los tests del
// proyecto "clientes": la escritura de la conversación y la pregunta que se manda. Textos aprobados por WD (spec-14 A4
// "alcance final aprobado", punto 2): "¿Cuál es tu nombre?", salvo que ya se tenga (cliente con crédito o prospecto con
// nombre); entonces "Cuéntanos en qué te podemos ayudar".
import { expect } from 'vitest';
import { attentionStarts, clienteMocks } from './clienteModuleMocks.js';
import type { AttentionStartedInput } from './clienteModule.types.js';

/** Pregunta del nombre. */
export const ATTENTION_NAME_QUESTION = '¿Cuál es tu nombre?';

/** Pregunta del motivo. */
export const ATTENTION_REASON_QUESTION = 'Cuéntanos en qué te podemos ayudar';

/**
 * Empezó UNA solicitud: stage ATENCION, el contador de "no entendí" en 0 y la solicitud nueva (sin motivo, sin tiempos
 * de espera); se mandó la pregunta que toca.
 */
export function expectAttentionStarted(input: AttentionStartedInput): void {
  expect(attentionStarts()).toStrictEqual([
    {
      stage: 'ATENCION',
      lastIntent: 'ATENCION',
      consecutiveUnknown: 0,
      attention: {
        status: input.status,
        name: input.name,
        reason: null,
        reasonMessages: 0,
        requestedAt: expect.any(Date),
        asesorSince: null,
        lastPanelReplyAt: null,
        unansweredAt: null
      }
    }
  ]);
  const question = input.status === 'ASKING_NAME' ? ATTENTION_NAME_QUESTION : ATTENTION_REASON_QUESTION;
  expect(clienteMocks.sendText.mock.calls.map(([sent]) => sent.text)).toContain(question);
}
