// Colaboradores falsos de processIncomingMessage (spec-02 Fase 1b). Este archivo NO importa código de la app:
// cada archivo de test lo carga UNA vez dentro de `vi.hoisted` y sus fábricas de `vi.mock` usan esa misma
// instancia, así los `vi.fn` son los mismos aunque `loadSubject` reinicie el registro de módulos.
import { vi } from 'vitest';
import type { MockedModuleGroup } from './incomingMessage.types.js';

/** Un `vi.fn` por export con efectos (Meta, BD, flujos). La pieza bajo prueba y los puros quedan reales. */
export const incomingMocks = {
  sendText: vi.fn(),
  sendButtons: vi.fn(),
  getMediaUrl: vi.fn(),
  downloadMedia: vi.fn(),
  upsertConversation: vi.fn(),
  saveIncomingMessage: vi.fn(),
  saveOutgoingMessage: vi.fn(),
  updateConversationState: vi.fn(),
  handleLocationFlow: vi.fn(),
  sendActiveWeeklyTipImages: vi.fn(),
  handlePilotoPagoBoton: vi.fn(),
  recibirComprobanteLigado: vi.fn(),
  explicarRacha: vi.fn(),
  enterRenovacion: vi.fn(),
  handleRenovacionFlow: vi.fn(),
  enterAsesor: vi.fn(),
  handleAsesorFlow: vi.fn(),
  enterClienteMenu: vi.fn(),
  handleClienteFlow: vi.fn(),
  sendFaqMenu: vi.fn(),
  handleFaqFlow: vi.fn(),
  enterEngageFlow: vi.fn(),
  handleEngageFlow: vi.fn(),
  enterPreSolicitud: vi.fn(),
  handlePreSolicitudFlow: vi.fn()
};

type MockName = keyof typeof incomingMocks;

/** Qué exports se sustituyen en cada módulo aislado. */
const MOCKED_EXPORTS: Record<MockedModuleGroup, readonly MockName[]> = {
  whatsapp: ['sendText', 'sendButtons'],
  media: ['getMediaUrl', 'downloadMedia'],
  context: ['upsertConversation', 'saveIncomingMessage', 'saveOutgoingMessage', 'updateConversationState'],
  location: ['handleLocationFlow'],
  weeklyTip: ['sendActiveWeeklyTipImages'],
  pilotoPago: ['handlePilotoPagoBoton', 'recibirComprobanteLigado'],
  pilotoRacha: ['explicarRacha'],
  renovacion: ['enterRenovacion', 'handleRenovacionFlow'],
  asesor: ['enterAsesor', 'handleAsesorFlow'],
  cliente: ['enterClienteMenu', 'handleClienteFlow'],
  faq: ['sendFaqMenu', 'handleFaqFlow'],
  engage: ['enterEngageFlow', 'handleEngageFlow'],
  preSolicitud: ['enterPreSolicitud', 'handlePreSolicitudFlow']
};

/** Todos los flujos que la escalera puede invocar (para revisar que se llamó SOLO uno). */
export const FLOW_MOCK_NAMES: readonly MockName[] = [
  'handleLocationFlow', 'sendActiveWeeklyTipImages', 'handlePilotoPagoBoton', 'recibirComprobanteLigado', 'explicarRacha',
  'enterRenovacion', 'handleRenovacionFlow', 'enterAsesor', 'handleAsesorFlow', 'enterClienteMenu', 'handleClienteFlow',
  'sendFaqMenu', 'handleFaqFlow', 'enterEngageFlow', 'handleEngageFlow', 'enterPreSolicitud', 'handlePreSolicitudFlow'
];

/** Módulo original con sus exports con efectos sustituidos por los `vi.fn` de este archivo. */
export function withMocks(group: MockedModuleGroup, original: Record<string, unknown>): Record<string, unknown> {
  const replaced = Object.fromEntries(MOCKED_EXPORTS[group].map((name) => [name, incomingMocks[name]]));
  return { ...original, ...replaced };
}
