// Piezas puras de los recordatorios a prospectos atorados (spec-53, mappers/prospectReminder.mapper.ts). Esperados
// literales del spec ("Textos APROBADOS por WD", "Regla" y las decisiones del Arquitecto):
// - el 1º según el paso (4 grupos; RESULT va con las preguntas iniciales) y el último igual para todos;
// - fuera: bloqueado (con 52 o 521), fuera de "Calificando", sin conversación, con asesor o atención humana, o el panel
//   le escribió después del último mensaje del cliente (P2);
// - sin reloj (lastInboundAt) o sin número del negocio, nada (sin backfill); a lo más uno por prospecto en una pasada;
// - "retomó": escribió antes de que se cerraran las 24 h de su mensaje anterior y para ese mensaje ya había salido uno.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { isExcludedFromReminders, reminderText, resumedAfterReminder, selectReminderTargets } from '../mappers/prospectReminder.mapper.js';
import type { ProspectReminderCandidateLean, ReminderConversationLean, ReminderExclusions, ReminderLeadLean } from '../types/prospectReminder.types.js';

const INITIAL = '¿Seguimos con tu solicitud de crédito? 🙌 Te quedaste en una pregunta, contesta cuando puedas y continuamos.';
const ADVANCED = 'Ya vas avanzado en tu solicitud 🙌. Contesta la última pregunta y seguimos.';
const PHOTOS = 'Te faltan las fotos de tu negocio para seguir con tu solicitud 📸. Cuando puedas, mándalas por aquí.';
const ADDRESS = 'Ya casi terminas 🙌. Solo falta tu comprobante de domicilio para completar tu solicitud.';
const LAST = 'Te escribimos por última vez para recordarte tu solicitud de crédito. Si quieres continuar, contesta aquí y seguimos donde te quedaste 🙌.';

const WAID = '525512345678';
const ANCHOR = new Date('2026-12-10T10:00:00-06:00');
const FIRST_DUE = new Date('2026-12-10T13:00:00-06:00');
const PROSPECT_ID = new Types.ObjectId('64b7f0c2a1b2c3d4e5f60a01');
const BOT_CONVERSATION: ReminderConversationLean = { waId: WAID, stage: 'PROSPECT', attention: null, lastTeamMessageAt: null };
const QUALIFYING_LEAD: ReminderLeadLean = { waId: WAID, stage: 'CALIFICANDO' };
const CANDIDATE: ProspectReminderCandidateLean = {
  _id: PROSPECT_ID, waId: WAID, step: 'PHOTOS', lastInboundAt: ANCHOR, lastInboundPhoneNumberId: 'business-phone-1',
  firstReminderFor: null, firstReminderSentAt: null, lastReminderFor: null
};
const OPEN_EXCLUSIONS: ReminderExclusions = { conversations: [BOT_CONVERSATION], leads: [QUALIFYING_LEAD], blocks: [] };
const ATTENTION = {
  status: 'QUEUED', name: null, reason: null, reasonMessages: 0, requestedAt: ANCHOR, asesorSince: null, lastPanelReplyAt: null, unansweredAt: null
} as const;

describe('el texto: el 1º según el paso, el último igual para todos', () => {
  it.each([
    ...(['HAS_BUSINESS', 'BUSINESS_AGE', 'MAIN_ACTIVITY', 'STATE', 'OTHER_STATE', 'CITY', 'OTHER_CITY', 'PRIVACY', 'LOCATION', 'AMOUNT', 'TERM', 'RESULT'] as const).map(
      (step) => ({ step, text: INITIAL })
    ),
    ...(['BUSINESS_DESCRIPTION', 'OPEN_DAYS', 'FULL_NAME'] as const).map((step) => ({ step, text: ADVANCED })),
    { step: 'PHOTOS', text: PHOTOS },
    { step: 'ADDRESS_PROOF', text: ADDRESS }
  ] as const)('1º en $step', ({ step, text }) => {
    expect(reminderText({ kind: 'FIRST', step })).toBe(text);
  });

  it.each(['HAS_BUSINESS', 'RESULT', 'PHOTOS', 'ADDRESS_PROOF'] as const)('el último en %s → el mismo texto', (step) => {
    expect(reminderText({ kind: 'LAST', step })).toBe(LAST);
  });
});

describe('quién queda fuera', () => {
  it.each([
    { label: 'en Calificando, con el bot → no', conversation: BOT_CONVERSATION, lead: QUALIFYING_LEAD, blocked: false, out: false },
    { label: 'bloqueado → sí', conversation: BOT_CONVERSATION, lead: QUALIFYING_LEAD, blocked: true, out: true },
    { label: 'en "No cumplió condiciones" (Perdido) → sí', conversation: BOT_CONVERSATION, lead: { waId: WAID, stage: 'PERDIDO' } as const, blocked: false, out: true },
    { label: 'en Cita agendada → sí', conversation: BOT_CONVERSATION, lead: { waId: WAID, stage: 'CITA_AGENDADA' } as const, blocked: false, out: true },
    { label: 'sin lead en el embudo → sí', conversation: BOT_CONVERSATION, lead: undefined, blocked: false, out: true },
    { label: 'sin conversación → sí', conversation: undefined, lead: QUALIFYING_LEAD, blocked: false, out: true },
    { label: 'con asesor (stage ASESOR) → sí', conversation: { ...BOT_CONVERSATION, stage: 'ASESOR' }, lead: QUALIFYING_LEAD, blocked: false, out: true },
    { label: 'pidiendo atención (stage ATENCION) → sí', conversation: { ...BOT_CONVERSATION, stage: 'ATENCION' }, lead: QUALIFYING_LEAD, blocked: false, out: true },
    { label: 'en la cola de atención → sí', conversation: { ...BOT_CONVERSATION, attention: ATTENTION }, lead: QUALIFYING_LEAD, blocked: false, out: true },
    {
      label: 'el panel escribió después del cliente → sí',
      conversation: { ...BOT_CONVERSATION, lastTeamMessageAt: new Date('2026-12-10T10:01:00-06:00') }, lead: QUALIFYING_LEAD, blocked: false, out: true
    },
    {
      label: 'el panel escribió antes del cliente → no',
      conversation: { ...BOT_CONVERSATION, lastTeamMessageAt: new Date('2026-12-10T09:59:00-06:00') }, lead: QUALIFYING_LEAD, blocked: false, out: false
    }
  ])('$label', ({ conversation, lead, blocked, out }) => {
    expect(isExcludedFromReminders({ anchor: ANCHOR, conversation, lead, blocked })).toBe(out);
  });
});

describe('a quién y cuál en una pasada (selectReminderTargets)', () => {
  it('le toca el 1º → un objetivo con su número del negocio, el reloj, el tipo y el paso', () => {
    expect(selectReminderTargets({ candidates: [CANDIDATE], exclusions: OPEN_EXCLUSIONS, now: FIRST_DUE })).toStrictEqual([
      { prospectId: PROSPECT_ID, waId: WAID, phoneNumberId: 'business-phone-1', anchor: ANCHOR, kind: 'FIRST', step: 'PHOTOS' }
    ]);
  });

  it.each([
    { label: 'sin reloj (lastInboundAt): sin backfill', candidate: { ...CANDIDATE, lastInboundAt: null } },
    { label: 'sin número del negocio', candidate: { ...CANDIDATE, lastInboundPhoneNumberId: null } },
    { label: 'todavía no es hora (2 h 59 min)', candidate: { ...CANDIDATE, lastInboundAt: new Date('2026-12-10T10:01:00-06:00') } }
  ])('$label → nadie', ({ candidate }) => {
    expect(selectReminderTargets({ candidates: [candidate], exclusions: OPEN_EXCLUSIONS, now: FIRST_DUE })).toStrictEqual([]);
  });

  it('bloqueado guardado con 521 → fuera (los teléfonos se comparan normalizados)', () => {
    const exclusions = { ...OPEN_EXCLUSIONS, blocks: [{ waId: '5215512345678' }] };
    expect(selectReminderTargets({ candidates: [CANDIDATE], exclusions, now: FIRST_DUE })).toStrictEqual([]);
  });

  it('el lead y la conversación guardados con 521 también se encuentran', () => {
    const exclusions: ReminderExclusions = {
      conversations: [{ ...BOT_CONVERSATION, waId: '5215512345678' }], leads: [{ ...QUALIFYING_LEAD, waId: '5215512345678' }], blocks: []
    };
    expect(selectReminderTargets({ candidates: [CANDIDATE], exclusions, now: FIRST_DUE })).toHaveLength(1);
  });
});

describe('retomó después de un recordatorio (medición)', () => {
  const previous = { step: 'PHOTOS', lastInboundAt: ANCHOR, firstReminderFor: null, lastReminderFor: null } as const;
  it.each([
    { label: 'sin recordatorio para ese mensaje → null', previous, at: '2026-12-10T14:00:00-06:00', kind: null },
    { label: 'después del 1º → FIRST', previous: { ...previous, firstReminderFor: ANCHOR }, at: '2026-12-10T14:00:00-06:00', kind: 'FIRST' },
    { label: 'después del último → LAST', previous: { ...previous, firstReminderFor: ANCHOR, lastReminderFor: ANCHOR }, at: '2026-12-11T09:30:00-06:00', kind: 'LAST' },
    { label: 'el recordatorio era de otro mensaje → null', previous: { ...previous, firstReminderFor: new Date('2026-12-09T10:00:00-06:00') }, at: '2026-12-10T14:00:00-06:00', kind: null },
    { label: 'escribió a las 24 h justas (ventana cerrada) → null', previous: { ...previous, firstReminderFor: ANCHOR }, at: '2026-12-11T10:00:00-06:00', kind: null },
    { label: 'no había reloj → null', previous: { ...previous, lastInboundAt: null }, at: '2026-12-10T14:00:00-06:00', kind: null }
  ] as const)('$label', ({ previous: before, at, kind }) => {
    expect(resumedAfterReminder({ previous: before, at: new Date(at) })).toBe(kind);
  });
});
