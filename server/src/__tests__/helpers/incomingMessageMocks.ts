// Colaboradores falsos de processIncomingMessage (spec-02 Fase 1b). Este archivo NO importa código de la app:
// cada archivo de test lo carga UNA vez dentro de `vi.hoisted` y sus fábricas de `vi.mock` usan esa misma
// instancia, así los `vi.fn` son los mismos aunque `loadSubject` reinicie el registro de módulos.
import { vi } from 'vitest';
import type { CampaignKeyword } from '../../types/campaign.types.js';
import type { IncomingMockName, MockedModuleGroup, WithMocksInput } from './incomingMessage.types.js';

/**
 * Catálogo de palabras activas que "devuelve la BD" por defecto (spec-06): las 4 que se siembran al arrancar
 * (SURTIR, APLICAR, ASESOR, APLICO). Escrito a mano, no importado de la semilla: es el estado que el bot ve en
 * producción recién desplegado. Un caso que necesita otro catálogo lo fija con `mockResolvedValue`.
 */
export const SEEDED_CAMPAIGN_CATALOG: readonly CampaignKeyword[] = ['SURTIR', 'APLICAR', 'ASESOR', 'APLICO'];

/** Un `vi.fn` por export con efectos (Meta, BD, flujos). La pieza bajo prueba y los puros quedan reales. */
export const incomingMocks = {
  sendText: vi.fn(),
  sendButtons: vi.fn(),
  getMediaUrl: vi.fn(),
  downloadMedia: vi.fn(),
  // spec-48 M6: el tope diario de archivos por número (lo que le queda y el aviso al cliente); se prueba aparte
  // (incomingMedia.service.test.ts).
  remainingInboundMediaBytes: vi.fn(),
  notifyMediaQuotaReached: vi.fn(),
  upsertConversation: vi.fn(),
  saveIncomingMessage: vi.fn(),
  saveOutgoingMessage: vi.fn(),
  updateConversationState: vi.fn(),
  handlePilotoPaymentButton: vi.fn(),
  receiveLinkedReceipt: vi.fn(),
  explainStreak: vi.fn(),
  enterRenewal: vi.fn(),
  handleRenewalFlow: vi.fn(),
  // spec-14 A4a: atención personalizada (reemplaza a enterAsesor / handleAsesorFlow).
  enterAttention: vi.fn(),
  // spec-19: el botón del aviso de comprobante rechazado entra directo a la cola.
  enterAttentionForRejectedProof: vi.fn(),
  answerAttentionQuestion: vi.fn(),
  writeAttentionReason: vi.fn(),
  handleQueueEscapes: vi.fn(),
  sendUnknownEscalation: vi.fn(),
  registerUnknownMessage: vi.fn(),
  resetUnknownCount: vi.fn(),
  // spec-14 A4a ronda 3: al llegar el mensaje, la conversación vencida en la cola (24 h) sale primero.
  releaseExpiredAttention: vi.fn(),
  enterClienteMenu: vi.fn(),
  handleClienteFlow: vi.fn(),
  sendFaqMenu: vi.fn(),
  handleFaqFlow: vi.fn(),
  // spec-11: flujo de prospectos (reemplaza a Engage) y la búsqueda de cliente registrado para la palabra ASESOR.
  enterProspectFlow: vi.fn(),
  handleProspectFlow: vi.fn(),
  handleProspectLocation: vi.fn(),
  findClienteCreditoByWaId: vi.fn(),
  // spec-14: si el teléfono está en el reporte del Piloto (activo o no), no entra al embudo.
  existsClienteCredito: vi.fn(),
  // spec-43: "es cliente" (chat verificado o de cliente, perfil del piloto o Credit con ese teléfono); la regla de los
  // prospectos cerrados no toca a los clientes. Se prueba aparte (clienteCreditoKnown.service.test.ts).
  isKnownClient: vi.fn(),
  recordCampaignTouch: vi.fn(),
  // Con implementación propia: `mockReset` (en loadSubject) la restaura, así cada caso arranca con el catálogo sembrado.
  getActiveCampaignKeywords: vi.fn(() => Promise.resolve(SEEDED_CAMPAIGN_CATALOG)),
  // spec-23: la IA que dirige lo que hoy da "no te entendí". Por defecto NO_SE (como la IA apagada): la escalera de
  // siempre. Con implementación propia, `mockReset` la restaura en cada caso.
  routeUnknownText: vi.fn((_input: object) => Promise.resolve('NO_SE'))
};

/** Qué exports se sustituyen en cada módulo aislado. */
const MOCKED_EXPORTS: Record<MockedModuleGroup, readonly IncomingMockName[]> = {
  whatsapp: ['sendText', 'sendButtons'],
  media: ['getMediaUrl', 'downloadMedia'],
  mediaQuota: ['remainingInboundMediaBytes', 'notifyMediaQuotaReached'],
  context: ['upsertConversation', 'saveIncomingMessage', 'saveOutgoingMessage', 'updateConversationState'],
  pilotoPago: ['handlePilotoPaymentButton', 'receiveLinkedReceipt'],
  pilotoRacha: ['explainStreak'],
  renovacion: ['enterRenewal', 'handleRenewalFlow'],
  attention: ['enterAttention', 'enterAttentionForRejectedProof', 'answerAttentionQuestion', 'writeAttentionReason', 'handleQueueEscapes', 'sendUnknownEscalation'],
  attentionService: ['registerUnknownMessage', 'resetUnknownCount'],
  asesorQueue: ['releaseExpiredAttention'],
  cliente: ['enterClienteMenu', 'handleClienteFlow'],
  faq: ['sendFaqMenu', 'handleFaqFlow'],
  prospect: ['enterProspectFlow', 'handleProspectFlow', 'handleProspectLocation'],
  clienteCredito: ['findClienteCreditoByWaId', 'existsClienteCredito', 'isKnownClient'],
  // spec-03: el registro de origen de campaña escribe en BD (CampaignTouch).
  campaignTouch: ['recordCampaignTouch'],
  // spec-06: el catálogo de palabras activas se lee de BD (CampaignKeyword) en cada mensaje.
  campaignKeyword: ['getActiveCampaignKeywords'],
  aiRouter: ['routeUnknownText']
};

/** Todos los flujos que la escalera puede invocar (para revisar que se llamó SOLO uno). */
export const FLOW_MOCK_NAMES: readonly IncomingMockName[] = [
  'handlePilotoPaymentButton', 'receiveLinkedReceipt', 'explainStreak',
  'enterRenewal', 'handleRenewalFlow', 'enterAttention', 'enterAttentionForRejectedProof', 'answerAttentionQuestion', 'writeAttentionReason', 'handleQueueEscapes', 'enterClienteMenu', 'handleClienteFlow',
  'sendFaqMenu', 'handleFaqFlow', 'enterProspectFlow', 'handleProspectFlow', 'handleProspectLocation'
];

/** Módulo original con sus exports con efectos sustituidos por los `vi.fn` de este archivo. */
export function withMocks(input: WithMocksInput): Record<string, unknown> {
  const replaced = Object.fromEntries(MOCKED_EXPORTS[input.group].map((name) => [name, incomingMocks[name]]));
  return { ...input.original, ...replaced };
}
