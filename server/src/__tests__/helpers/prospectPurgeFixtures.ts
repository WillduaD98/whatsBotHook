// Datos de prueba de la limpieza de prospectos inactivos (spec-34), compartidos por el test del mapper y el del
// service: una persona que llegó por campaña, llenó parte de su solicitud y dejó de escribir el 01/11 a las 23:00 MX.
// Datos ficticios. Este archivo NO calcula esperados: solo arma entradas.
import { Types } from 'mongoose';
import type { ProspectLean } from '../../types/prospect.types.js';
import type { PurgeCandidateLean } from '../../types/prospectPurge.types.js';

/** Teléfono de la persona en el formato interno (52 + 10 dígitos) y como a veces se carga (521 + 10). */
export const PURGE_WAID = '525598765432';
export const PURGE_WAID_521 = '5215598765432';

/** Id de su conversación: la clave de su registro de análisis. */
export const PURGE_CONVERSATION_ID = '64b7f0c2a1b2c3d4e5f67001';

/** Ids del estado, la ciudad y la zona de cobertura que le tocaron. */
export const PURGE_STATE_ID = '64b7f0c2a1b2c3d4e5f67101';
export const PURGE_CITY_ID = '64b7f0c2a1b2c3d4e5f67201';
export const PURGE_CIRCLE_ID = '64b7f0c2a1b2c3d4e5f67301';

/** Nombre completo que escribió (no debe llegar al registro). */
export const PURGE_FULL_NAME = 'Rosa Martínez Pérez';

/** Su conversación: llegó el 01/10 y su último mensaje fue el 01/11 a las 23:00 MX (02/11 05:00 UTC). */
export const PURGE_CONVERSATION: PurgeCandidateLean = {
  _id: new Types.ObjectId(PURGE_CONVERSATION_ID),
  waId: PURGE_WAID,
  createdAt: new Date('2026-10-01T16:00:00.000Z'),
  lastUserInteractionAt: new Date('2026-11-02T05:00:00.000Z')
};

/** Su solicitud a medias (en las fotos) sin el lugar: lo que contestó, su punto exacto, su nombre y su comprobante. */
const PROSPECT_WITHOUT_PLACE: ProspectLean = {
  _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f67401'),
  waId: PURGE_WAID,
  step: 'PHOTOS',
  outcome: 'EN_CURSO',
  hasBusiness: true,
  businessAge: 'DE_1_A_3_ANOS',
  isMainActivity: true,
  location: { lat: 21.125, lng: -101.686 },
  coverageKind: 'CON_COBERTURA',
  matchedCircleId: new Types.ObjectId(PURGE_CIRCLE_ID),
  amount: 5000,
  termWeeks: 8,
  weeklyPayment: 750,
  businessDescription: 'Tienda de abarrotes',
  openDays: 'LUNES_A_SABADO',
  businessPhotos: [
    { mediaUrl: '/uploads/purge-fachada.jpg', hash: 'hash-fachada', kind: 'jpeg' },
    { mediaUrl: '/uploads/purge-interior.jpg', hash: 'hash-interior', kind: 'jpeg' }
  ],
  fullName: PURGE_FULL_NAME,
  addressProof: { mediaUrl: '/uploads/purge-comprobante.pdf', kind: 'pdf' },
  flags: ['UBICACION_FUERA_DE_CIUDAD'],
  startedAt: new Date('2026-10-01T16:05:00.000Z'),
  createdAt: new Date('2026-10-01T16:05:00.000Z'),
  updatedAt: new Date('2026-11-02T05:00:00.000Z')
};

/** La solicitud con el estado y la ciudad elegidos del catálogo. */
export const PURGE_PROSPECT: ProspectLean = {
  ...PROSPECT_WITHOUT_PLACE,
  stateId: new Types.ObjectId(PURGE_STATE_ID),
  cityId: new Types.ObjectId(PURGE_CITY_ID)
};

/** La misma solicitud, pero escribió "Otro estado" y "Otra ciudad". */
export const OTHER_PLACE_PROSPECT: ProspectLean = { ...PROSPECT_WITHOUT_PLACE, otherStateText: 'Zacatecas', otherCityText: 'Fresnillo' };
