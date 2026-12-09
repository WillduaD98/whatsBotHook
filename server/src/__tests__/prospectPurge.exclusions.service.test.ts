// A quién NO borra la limpieza de prospectos inactivos (runProspectPurge, spec-34), aunque lleve 30 días sin actividad,
// sobre la BD falsa de setup/prospectPurge.setup.ts. Esperados desde el spec y las decisiones de WD (2026-12-09):
// - crédito: perfil del piloto (ClienteCredito), Credit o conversación marcada como cliente; en cualquier formato del
//   teléfono (52 o 521);
// - solicitud por confirmar (POR_CONFIRMAR) o cita: la etapa CITA_AGENDADA o el outcome CITA_CONFIRMADA (basta una);
// - etapas desde la cita: EN_ANALISIS, APROBADO, CREDITO_COLOCADO, y Perdido que había llegado a una de ellas (D1);
// - atención con asesor activa; comprobante de pago o cita de renovación (D7); evento a Meta PENDING en esa corrida (D2).
// Protegida = su conversación, sus datos y sus archivos quedan y no se guarda registro.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runProspectPurge } from '../services/prospectPurge.service.js';
import { leadAt } from './helpers/funnelFixtures.js';
import type { LeadAtInput } from './helpers/funnelTest.types.js';
import { leftoversOf, purgeDb } from './helpers/prospectPurgeDb.js';
import { PURGE_WAID, PURGE_WAID_521 } from './helpers/prospectPurgeFixtures.js';
import { purgeMedia } from './helpers/prospectPurgeMocks.js';
import { givenInactivePerson } from './helpers/prospectPurgeSeeds.js';
import type { PatchConversationInput, PurgeExclusionCase, SetOutcomeInput } from './helpers/prospectPurgeTest.types.js';

/** 30×24 h exactas después de su último mensaje. */
const AT_30_DAYS = new Date('2026-12-02T05:00:00.000Z');

/** Le cambia algo a su conversación (la que dejó la semilla). */
function patchConversation(input: PatchConversationInput): void {
  const conversation = purgeDb.conversations.find((doc) => doc.waId === PURGE_WAID);
  if (conversation) Object.assign(conversation, input.patch);
}

/** Le pone a su tarjeta del embudo esa etapa (y, si es Perdido, la de antes). */
function setLead(input: LeadAtInput): void {
  purgeDb.leads.splice(0, purgeDb.leads.length, { ...leadAt(input), waId: PURGE_WAID });
}

/** Le pone a su solicitud ese desenlace. */
function setOutcome(input: SetOutcomeInput): void {
  for (const prospect of purgeDb.prospects) prospect.outcome = input.outcome;
}

const PROTECTED: PurgeExclusionCase[] = [
  { label: 'perfil del piloto (ClienteCredito) con 52', seed: () => purgeDb.clienteCreditos.push({ waId: PURGE_WAID }) },
  { label: 'perfil del piloto (ClienteCredito) guardado con 521', seed: () => purgeDb.clienteCreditos.push({ waId: PURGE_WAID_521 }) },
  { label: 'crédito (Credit) guardado con 521', seed: () => purgeDb.credits.push({ waId: PURGE_WAID_521 }) },
  { label: 'conversación marcada como cliente', seed: () => patchConversation({ patch: { clienteVerificado: true } }) },
  { label: 'solicitud por confirmar (POR_CONFIRMAR)', seed: () => setOutcome({ outcome: 'POR_CONFIRMAR' }) },
  { label: 'cita confirmada (CITA_CONFIRMADA)', seed: () => setOutcome({ outcome: 'CITA_CONFIRMADA' }) },
  { label: 'etapa CITA_AGENDADA', seed: () => setLead({ stage: 'CITA_AGENDADA' }) },
  { label: 'etapa EN_ANALISIS', seed: () => setLead({ stage: 'EN_ANALISIS' }) },
  { label: 'etapa APROBADO', seed: () => setLead({ stage: 'APROBADO' }) },
  { label: 'etapa CREDITO_COLOCADO', seed: () => setLead({ stage: 'CREDITO_COLOCADO' }) },
  { label: 'Perdido desde CITA_AGENDADA', seed: () => setLead({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' }) },
  { label: 'Perdido desde EN_ANALISIS', seed: () => setLead({ stage: 'PERDIDO', lostReason: 'RECHAZADO_BURO', stageBeforeLost: 'EN_ANALISIS' }) },
  { label: 'atención con asesor activa', seed: () => patchConversation({ patch: { attention: { status: 'QUEUED' } } }) },
  { label: 'comprobante de pago', seed: () => purgeDb.paymentProofs.push({ waId: PURGE_WAID }) },
  { label: 'cita de renovación', seed: () => purgeDb.renewals.push({ waId: PURGE_WAID_521 }) },
  { label: 'evento a Meta pendiente', seed: () => purgeDb.metaEvents.push({ waId: PURGE_WAID, status: 'PENDING' }) }
];

const NOT_PROTECTED: PurgeExclusionCase[] = [
  { label: 'Perdido desde SOLICITUD_COMPLETA', seed: () => setLead({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA', stageBeforeLost: 'SOLICITUD_COMPLETA' }) },
  { label: 'Perdido por el bot desde CALIFICANDO', seed: () => setLead({ stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }) },
  { label: 'solicitud que salió sin terminar', seed: () => setOutcome({ outcome: 'SALIO_VOY_A_EMPEZAR' }) },
  { label: 'otra persona tiene crédito', seed: () => purgeDb.clienteCreditos.push({ waId: '525599990000' }) }
];

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  givenInactivePerson();
});

describe('runProspectPurge · protegidos (no se borran)', () => {
  it.each(PROTECTED)('$label → no se borra nada suyo, ni archivos, ni se guarda registro', async ({ seed }) => {
    seed();
    const before = leftoversOf({ waId: PURGE_WAID });
    expect(await runProspectPurge({ now: AT_30_DAYS })).toBe(0);
    expect(leftoversOf({ waId: PURGE_WAID })).toStrictEqual(before);
    expect([purgeDb.archives, purgeMedia.deleteMediaFiles.mock.calls]).toStrictEqual([[], []]);
  });
});

describe('runProspectPurge · no protegidos (sí se borran)', () => {
  it.each(NOT_PROTECTED)('$label → se borra y se guarda su registro', async ({ seed }) => {
    seed();
    expect(await runProspectPurge({ now: AT_30_DAYS })).toBe(1);
    expect([leftoversOf({ waId: PURGE_WAID }), purgeDb.archives.length]).toStrictEqual([{}, 1]);
  });
});
