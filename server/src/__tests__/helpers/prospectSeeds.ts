// Prospectos guardados en cada paso del flujo (spec-11 y spec-12), tal como los deja la app al avanzar: cada paso trae las
// respuestas de los anteriores (nunca un estado que el recorrido no produce, §13). Recorrido base: tiene negocio de 1 a
// 3 años, es su actividad principal, Guanajuato → León, aceptó el aviso, ubicación en el centro de León (CON_COBERTURA,
// zona "Centro"), $5,000 a 8 semanas = $750; parte 2 (spec-12): vende abarrotes, abre lunes a sábado, 3 fotos
// distintas, nombre y comprobante en JPEG. Ids, huellas, archivos y fechas ficticios.
import { Types } from 'mongoose';
import type { ProspectLean } from '../../types/prospect.types.js';
import { GTO_LEAN, LEON_CENTRO_LEAN, LEON_LEAN, LEON_POINT } from './prospectFixtures.js';

/** Teléfono del prospecto. */
export const PROSPECT_WAID = '5214771234567';
/** Número de WhatsApp por el que se le contesta. */
export const PROSPECT_OPTS = { senderPhoneNumberId: 'test-phone-number-id' };

const STARTED_AT = new Date('2026-12-04T09:00:00.000Z');
const PRIVACY_AT = new Date('2026-12-04T09:05:00.000Z');
const FINISHED_AT = new Date('2026-12-04T09:10:00.000Z');
const SUBMITTED_AT = new Date('2026-12-04T09:30:00.000Z');
const CONFIRMED_AT = new Date('2026-12-04T17:00:00.000Z');

/** sha256 de la foto de la fachada de prueba (`FF D8 FF E0` + "fachada"), calculada aparte con `crypto` de Node. */
export const FACADE_HASH = '364e982ffffc2e76abdae45598d9bc26bcfb83407bb397d1d96b24aa8862eb76';
/** sha256 de la foto de adentro de prueba (`FF D8 FF E0` + "adentro"). */
export const INSIDE_HASH = '253f92eb16a529dd59a7c89ba0b2661c80ba8cfc922d13bee02247ea26f0a763';
/** sha256 de la foto del mostrador de prueba (`FF D8 FF E0` + "mostrador"). */
export const COUNTER_HASH = 'f5571e2cbca80e510e794070614bc85be6350b7f9022a9a642edf03a9a859261';

/** Recién entró (o volvió a empezar): primera pregunta. */
export const AT_HAS_BUSINESS: ProspectLean = {
  _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f63001'),
  waId: PROSPECT_WAID,
  step: 'HAS_BUSINESS',
  outcome: 'EN_CURSO',
  flags: [],
  businessPhotos: [],
  startedAt: STARTED_AT,
  createdAt: STARTED_AT,
  updatedAt: STARTED_AT
};
/** Contestó que tiene negocio. */
export const AT_BUSINESS_AGE: ProspectLean = { ...AT_HAS_BUSINESS, step: 'BUSINESS_AGE', hasBusiness: true };
/** Contestó el tiempo del negocio. */
export const AT_MAIN_ACTIVITY: ProspectLean = { ...AT_BUSINESS_AGE, step: 'MAIN_ACTIVITY', businessAge: 'DE_1_A_3_ANOS' };
/** Contestó que es su actividad principal. */
export const AT_STATE: ProspectLean = { ...AT_MAIN_ACTIVITY, step: 'STATE', isMainActivity: true };
/** Tocó "Otro estado". */
export const AT_OTHER_STATE: ProspectLean = { ...AT_STATE, step: 'OTHER_STATE' };
/** Eligió Guanajuato. */
export const AT_CITY: ProspectLean = { ...AT_STATE, step: 'CITY', stateId: GTO_LEAN._id };
/** Tocó "Otra ciudad". */
export const AT_OTHER_CITY: ProspectLean = { ...AT_CITY, step: 'OTHER_CITY' };
/** Eligió León: falta el aviso de privacidad. */
export const AT_PRIVACY: ProspectLean = { ...AT_CITY, step: 'PRIVACY', cityId: LEON_LEAN._id };
/** Aceptó el aviso: falta la ubicación. */
export const AT_LOCATION: ProspectLean = { ...AT_PRIVACY, step: 'LOCATION', privacyAcceptedAt: PRIVACY_AT };
/** Mandó su ubicación (centro de León, con cobertura): falta el monto. */
export const AT_AMOUNT: ProspectLean = {
  ...AT_LOCATION,
  step: 'AMOUNT',
  location: LEON_POINT,
  coverageKind: 'CON_COBERTURA',
  matchedCircleId: LEON_CENTRO_LEAN._id
};
/** Eligió $5,000: falta el plazo. */
export const AT_TERM: ProspectLean = { ...AT_AMOUNT, step: 'TERM', amount: 5000 };
/** Eligió 8 semanas: ve el estimado de $750 por semana (T10). */
export const AT_RESULT: ProspectLean = { ...AT_TERM, step: 'RESULT', termWeeks: 8, weeklyPayment: 750 };
/** Tocó "Seguir" (spec-12): N1, qué vende. */
export const AT_BUSINESS_DESCRIPTION: ProspectLean = { ...AT_RESULT, step: 'BUSINESS_DESCRIPTION' };
/** Contestó qué vende: N2, días que abre. */
export const AT_OPEN_DAYS: ProspectLean = { ...AT_BUSINESS_DESCRIPTION, step: 'OPEN_DAYS', businessDescription: 'Abarrotes y refrescos' };
/** Eligió lunes a sábado: F1, las 3 fotos (todavía ninguna). */
export const AT_PHOTOS: ProspectLean = { ...AT_OPEN_DAYS, step: 'PHOTOS', openDays: 'LUNES_A_SABADO' };
/** Mandó las 3 fotos distintas: D1, nombre completo. */
export const AT_FULL_NAME: ProspectLean = {
  ...AT_PHOTOS,
  step: 'FULL_NAME',
  businessPhotos: [
    { mediaUrl: '/uploads/fachada.jpg', hash: FACADE_HASH, kind: 'jpeg' },
    { mediaUrl: '/uploads/adentro.jpg', hash: INSIDE_HASH, kind: 'jpeg' },
    { mediaUrl: '/uploads/mostrador.jpg', hash: COUNTER_HASH, kind: 'jpeg' }
  ]
};
/** Dio su nombre: D2, comprobante de domicilio. */
export const AT_ADDRESS_PROOF: ProspectLean = { ...AT_FULL_NAME, step: 'ADDRESS_PROOF', fullName: 'María López Hernández' };
/** Mandó el comprobante (C1): espera que el panel confirme su visita. */
export const AWAITING_VISIT: ProspectLean = {
  ...AT_ADDRESS_PROOF,
  step: 'AWAITING_VISIT',
  outcome: 'POR_CONFIRMAR',
  addressProof: { mediaUrl: '/uploads/comprobante.jpg', kind: 'jpeg' },
  submittedAt: SUBMITTED_AT
};
/** El panel confirmó la visita para el jueves 10 de diciembre de 2026 (C2; spec-12 precisión 2: DONE + CITA_CONFIRMADA + visitDate/confirmedBy/confirmedAt). */
export const VISIT_CONFIRMED: ProspectLean = {
  ...AWAITING_VISIT,
  step: 'DONE',
  outcome: 'CITA_CONFIRMADA',
  visitDate: '2026-12-10',
  confirmedBy: 'admin',
  confirmedAt: CONFIRMED_AT
};
/** Pasó con una persona a media pregunta de la ciudad (spec-11, un solo flujo activo): el bot ya no le pregunta. */
export const DONE_HANDED_TO_PERSON: ProspectLean = { ...AT_CITY, step: 'DONE', outcome: 'PASO_A_PERSONA', finishedAt: FINISHED_AT };
/** Tocó "Voy a empezar": salió en la primera pregunta. */
export const DONE_NOT_YET: ProspectLean = {
  ...AT_HAS_BUSINESS,
  step: 'DONE',
  outcome: 'SALIO_VOY_A_EMPEZAR',
  hasBusiness: false,
  finishedAt: FINISHED_AT
};
