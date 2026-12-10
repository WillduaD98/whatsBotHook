// A quién NO borra la limpieza de prospectos inactivos (runProspectPurge, spec-34), aunque lleve 30 días sin actividad,
// sobre la BD falsa de setup/prospectPurge.setup.ts. Esperados desde el spec y las decisiones de WD (2026-12-09):
// - crédito: perfil del piloto (ClienteCredito), Credit o conversación marcada como cliente; en cualquier formato del
//   teléfono (52 o 521);
// - solicitud por confirmar (POR_CONFIRMAR) o cita: la etapa CITA_AGENDADA o el outcome CITA_CONFIRMADA (basta una);
// - etapas desde la cita: EN_ANALISIS, APROBADO, CREDITO_COLOCADO, y Perdido que había llegado a una de ellas (D1);
// - atención con asesor activa; comprobante de pago o cita de renovación (D7); evento a Meta PENDING en esa corrida (D2);
// - spec-35 ("Aprobado por WD" 5 y "Decisiones del inventario"): un bloqueo ACTIVO (se conserva como evidencia); un
//   desbloqueado vuelve a la regla normal y su historial del bloqueo sobrevive aparte.
// Protegida = su conversación, sus datos y sus archivos quedan y no se guarda registro.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runProspectPurge } from '../services/prospectPurge.service.js';
import { contactBlockDb, contactBlockChangeModel, givenContactBlock } from './helpers/contactBlockStore.js';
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
  // spec-38 ("Bordes" 3): se purga igual que RECHAZADO_BURO, según de qué etapa venía.
  { label: 'No cumplió condiciones desde EN_ANALISIS (spec-38)', seed: () => setLead({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'EN_ANALISIS' }) },
  { label: 'atención con asesor activa', seed: () => patchConversation({ patch: { attention: { status: 'QUEUED' } } }) },
  { label: 'comprobante de pago', seed: () => purgeDb.paymentProofs.push({ waId: PURGE_WAID }) },
  { label: 'cita de renovación', seed: () => purgeDb.renewals.push({ waId: PURGE_WAID_521 }) },
  { label: 'evento a Meta pendiente', seed: () => purgeDb.metaEvents.push({ waId: PURGE_WAID, status: 'PENDING' }) },
  { label: 'bloqueo activo (spec-35)', seed: () => givenContactBlock({ waId: PURGE_WAID }) },
  {
    label: 'bloqueado como moroso, Perdido desde CALIFICANDO (spec-35)',
    seed: () => {
      givenContactBlock({ waId: PURGE_WAID, reason: 'CLIENTE_MOROSO', source: 'AUTO' });
      setLead({ stage: 'PERDIDO', lostReason: 'CLIENTE_MOROSO', stageBeforeLost: 'CALIFICANDO' });
    }
  },
  {
    // spec-44 (R2): la etapa de donde venía lo protege, aunque su solicitud ya esté cerrada por el panel.
    label: 'No cumplió condiciones desde EN_ANALISIS con la solicitud cerrada (spec-44)',
    seed: () => {
      setLead({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'EN_ANALISIS' });
      setOutcome({ outcome: 'NO_CUMPLE_CONDICIONES' });
    }
  }
];

const NOT_PROTECTED: PurgeExclusionCase[] = [
  { label: 'Perdido desde SOLICITUD_COMPLETA', seed: () => setLead({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA', stageBeforeLost: 'SOLICITUD_COMPLETA' }) },
  { label: 'No cumplió condiciones desde SOLICITUD_COMPLETA (spec-38)', seed: () => setLead({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA' }) },
  {
    // spec-44 (R2): cerrar la solicitud por "No cumplió condiciones" la saca de "Por confirmar", que la protegía.
    label: 'No cumplió condiciones desde SOLICITUD_COMPLETA con la solicitud cerrada (spec-44)',
    seed: () => {
      setLead({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA' });
      setOutcome({ outcome: 'NO_CUMPLE_CONDICIONES' });
    }
  },
  { label: 'Perdido por el bot desde CALIFICANDO', seed: () => setLead({ stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }) },
  { label: 'solicitud que salió sin terminar', seed: () => setOutcome({ outcome: 'SALIO_VOY_A_EMPEZAR' }) },
  { label: 'otra persona tiene crédito', seed: () => purgeDb.clienteCreditos.push({ waId: '525599990000' }) },
  { label: 'se desbloqueó (spec-35: solo protege el bloqueo activo)', seed: () => givenContactBlock({ waId: PURGE_WAID, active: false }) },
  { label: 'otra persona está bloqueada (spec-35)', seed: () => givenContactBlock({ waId: '525599990000' }) }
];

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  givenInactivePerson();
});

// vitest 4 (spec-39): sin restaurar, cada `vi.spyOn` del caso siguiente reusa el mismo espía y sus llamadas se
// acumulan (los logs de un caso aparecían en otro). Solo se restauran los espías; los `vi.fn` se reinician arriba.
afterEach(() => {
  vi.restoreAllMocks();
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

describe('runProspectPurge · el historial del bloqueo (spec-35)', () => {
  it('un desbloqueado se borra; su historial del bloqueo se queda como evidencia', async () => {
    givenContactBlock({ waId: PURGE_WAID, active: false });
    const actor = { kind: 'PANEL', username: 'panel' } as const;
    await contactBlockChangeModel.create({ waId: PURGE_WAID, action: 'BLOCK', reason: 'SOSPECHA_FRAUDE', source: 'PANEL', note: null, actor, at: new Date('2026-11-03T18:00:00.000Z') });
    await contactBlockChangeModel.create({ waId: PURGE_WAID, action: 'UNBLOCK', reason: 'SOSPECHA_FRAUDE', note: null, actor, at: new Date('2026-11-04T18:00:00.000Z') });
    expect(await runProspectPurge({ now: AT_30_DAYS })).toBe(1);
    expect(contactBlockDb.changes.map((change) => [change.waId, change.action])).toStrictEqual([[PURGE_WAID, 'BLOCK'], [PURGE_WAID, 'UNBLOCK']]);
  });
});
