// Semillas de la limpieza de prospectos inactivos (spec-34): la persona de helpers/prospectPurgeFixtures.ts guardada
// en la BD falsa con todo lo que la app le deja (conversación, solicitud, tarjeta e historial del embudo, campaña,
// anuncio, mensajes con archivos, eventos a Meta ya enviados y los nombres del catálogo), y otra persona activa.
// Datos ficticios; no calcula esperados.
import { Types } from 'mongoose';
import { leadAt } from './funnelFixtures.js';
import { givenConversation, givenMessage, purgeDb } from './prospectPurgeDb.js';
import {
  PURGE_CIRCLE_ID,
  PURGE_CITY_ID,
  PURGE_CONVERSATION,
  PURGE_PROSPECT,
  PURGE_STATE_ID,
  PURGE_WAID,
  PURGE_WAID_521
} from './prospectPurgeFixtures.js';

/** Teléfono de otra persona que escribió hace poco (nunca se borra en los casos). */
export const ACTIVE_WAID = '525511112222';

/** Guarda la persona inactiva con todo lo suyo (un mensaje guardado con el formato 521, como a veces llega). */
export function givenInactivePerson(): void {
  givenConversation({ ...PURGE_CONVERSATION });
  purgeDb.prospects.push({ ...PURGE_PROSPECT });
  purgeDb.leads.push({ ...leadAt({ stage: 'CALIFICANDO' }), waId: PURGE_WAID });
  purgeDb.stageChanges.push({ waId: PURGE_WAID }, { waId: PURGE_WAID });
  purgeDb.touches.push({ waId: PURGE_WAID, firstKeyword: 'CREDITO', lastKeyword: 'NEGOCIO' });
  // spec-45: le reagendaron la cita una vez.
  purgeDb.visitChanges.push({ waId: PURGE_WAID });
  // spec-48: tocó "Soy cliente" y escribió un número de crédito que no era suyo.
  purgeDb.verificationAttempts.push({ waId: PURGE_WAID });
  purgeDb.adReferrals.push({ waId: PURGE_WAID });
  purgeDb.metaEvents.push({ waId: PURGE_WAID, status: 'SENT' }, { waId: PURGE_WAID, status: 'FAILED' }, { waId: PURGE_WAID, status: 'EXPIRED' });
  givenMessage({ waId: PURGE_WAID, direction: 'incoming', mediaUrl: '/uploads/chat-ine.jpg' });
  givenMessage({ waId: PURGE_WAID_521, direction: 'incoming' });
  givenMessage({ waId: PURGE_WAID, direction: 'outgoing' });
  purgeDb.states.push({ _id: new Types.ObjectId(PURGE_STATE_ID), name: 'Guanajuato' });
  purgeDb.cities.push({ _id: new Types.ObjectId(PURGE_CITY_ID), name: 'León' });
  purgeDb.circles.push({ _id: new Types.ObjectId(PURGE_CIRCLE_ID), name: 'León Centro' });
}

/** Guarda otra persona que escribió el 25/11 (activa), con su solicitud y un mensaje. */
export function givenActivePerson(): void {
  givenConversation({ waId: ACTIVE_WAID, lastUserInteractionAt: new Date('2026-11-25T18:00:00.000Z') });
  purgeDb.prospects.push({ ...PURGE_PROSPECT, _id: new Types.ObjectId(), waId: ACTIVE_WAID });
  givenMessage({ waId: ACTIVE_WAID, direction: 'incoming' });
}
