// Datos de prueba de la ficha "Detalles del contacto" del embudo (spec-14 A5a), compartidos por los tests de
// GET /api/funnel/:id y GET /api/funnel/conversation/:conversationId. Datos ficticios.
import { Types } from 'mongoose';
import { LEAD_WAID } from './funnelFixtures.js';
import type { ContactConversationFixture } from './funnelTest.types.js';

/** Id de la conversación de la persona (texto, como llega en la URL del panel). */
export const CONVERSATION_ID = '64b7f0c2a1b2c3d4e5f66001';

/** Id del estado y de la ciudad del catálogo de cobertura que eligió el prospecto. */
export const STATE_ID = '64b7f0c2a1b2c3d4e5f61001';
export const CITY_ID = '64b7f0c2a1b2c3d4e5f61101';

/**
 * La conversación de la persona tal como está guardada (lectura sin proyección): incluye lo que el panel no debe ver
 * (la última intención y los slots de los flujos, cuándo se creó).
 */
export const CONTACT_CONVERSATION: ContactConversationFixture = {
  _id: new Types.ObjectId(CONVERSATION_ID),
  waId: LEAD_WAID,
  stage: 'start',
  lastIntent: 'PAGOS',
  slots: { numeroCredito: '000123' },
  verificationStatus: 'NONE',
  subscriptionStatus: '',
  subscriptionOfferPending: false,
  clienteVerificado: false,
  attention: null,
  consecutiveUnknown: 0,
  lastUserInteractionAt: new Date('2026-12-07T15:59:00.000Z'),
  lastMessageAt: new Date('2026-12-07T16:00:00.000Z'),
  createdAt: new Date('2026-12-01T08:00:00.000Z'),
  updatedAt: new Date('2026-12-07T16:00:01.000Z')
};

/** La misma conversación como la recibe el panel (spec-08 D10: id en texto, fechas ISO, solo los campos aprobados). */
export const CONTACT_CONVERSATION_DTO = {
  id: CONVERSATION_ID,
  waId: LEAD_WAID,
  stage: 'start',
  verificationStatus: 'NONE',
  clienteVerificado: false,
  lastMessageAt: '2026-12-07T16:00:00.000Z',
  updatedAt: '2026-12-07T16:00:01.000Z',
  // spec-16: sin crédito en el CSV.
  creditName: null,
  creditNumber: null,
  // spec-56 E1c: el número de cliente del crédito de su teléfono (null si no tiene).
  clientNumber: null,
  // spec-35 (cambio declarado): sin bloqueo → null.
  block: null
};

/** Id de la solicitud del prospecto de la ficha (spec-31: el panel lo usa para confirmar la cita). */
export const APPLICATION_ID = '64b7f0c2a1b2c3d4e5f63101';

/**
 * Un prospecto que recién empezó, tal como lo lee la consulta de la ficha (spec-31): su id, `EN_CURSO` y los arreglos
 * que Mongo siempre da (sin fotos ni marcas); sin respuestas, nombre ni comprobante.
 */
export const STARTED_PROSPECT = {
  _id: new Types.ObjectId(APPLICATION_ID),
  outcome: 'EN_CURSO',
  businessPhotos: [],
  flags: []
};

/**
 * Lo que contestó un prospecto que llegó al resultado, tal como lo lee la única consulta de la ficha: sus respuestas y,
 * desde spec-31, su solicitud (id, resultado, nombre completo, fotos, comprobante y marcas).
 */
export const ANSWERED_PROSPECT = {
  _id: new Types.ObjectId(APPLICATION_ID),
  outcome: 'POR_CONFIRMAR',
  fullName: 'María López Hernández',
  businessPhotos: [{ mediaUrl: '/uploads/fachada.jpg', hash: 'hash-fachada', kind: 'jpeg' }],
  addressProof: { mediaUrl: '/uploads/comprobante.pdf', kind: 'pdf' },
  stateId: new Types.ObjectId(STATE_ID),
  cityId: new Types.ObjectId(CITY_ID),
  hasBusiness: true,
  businessDescription: 'Tienda de abarrotes',
  businessAge: 'DE_1_A_3_ANOS',
  isMainActivity: true,
  openDays: 'LUNES_A_SABADO',
  amount: 5000,
  termWeeks: 8,
  weeklyPayment: 750,
  coverageKind: 'CON_COBERTURA',
  // spec-28: el punto que mandó en el paso de ubicación y sus marcas (Mongo las da como [] por default).
  location: { lat: 21.125, lng: -101.686 },
  flags: []
};
