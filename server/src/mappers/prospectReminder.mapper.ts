// Piezas puras de los recordatorios a prospectos atorados (spec-53): el texto que toca, quién queda fuera (bloqueado,
// fuera de "Calificando", con asesor o atención humana, o el panel le escribió después del cliente), a quién y cuál se
// le manda en una pasada, y si un cliente retomó después de un recordatorio. Sin BD ni red.
import { ASESOR_STAGE } from "../shared/asesor.constants.js";
import { ATTENTION_STAGE } from "../shared/attention.constants.js";
import { FUNNEL_QUALIFYING_STAGE } from "../shared/funnel.constants.js";
import { WHATSAPP_FREE_TEXT_WINDOW_MS } from "../shared/limits.constants.js";
import { FIRST_REMINDER_TEXT_BY_STEP, LAST_REMINDER_TEXT } from "../shared/prospectReminderMessages.constants.js";
import type {
  ProspectReminderKind,
  ProspectReminderTarget,
  ReminderCandidateInput,
  ReminderCandidateTargetInput,
  ReminderConversationCheckInput,
  ReminderExclusionInput,
  ReminderExclusionLookups,
  ReminderLookupsInput,
  ReminderTargetsInput,
  ReminderTextInput,
  ResumedAfterReminderInput
} from "../types/prospectReminder.types.js";
import { normalizeTo } from "../utils/normalize.js";
import { isMarkFor, nextReminder } from "./prospectReminderSchedule.mapper.js";

/** El texto del recordatorio: el primero según el paso en que se quedó; el último, igual para todos. */
export function reminderText(input: ReminderTextInput): string {
  return input.kind === "FIRST" ? FIRST_REMINDER_TEXT_BY_STEP[input.step] : LAST_REMINDER_TEXT;
}

/**
 * La conversación es humana (P2: un recordatorio no se mete ahí): está con un asesor o pidiendo atención humana, o
 * alguien del panel le escribió después del último mensaje del cliente.
 */
function isHumanConversation(input: ReminderConversationCheckInput): boolean {
  const { anchor, conversation } = input;
  if (conversation.attention || conversation.stage === ASESOR_STAGE || conversation.stage === ATTENTION_STAGE) return true;
  const teamWroteAt = conversation.lastTeamMessageAt?.getTime() ?? null;
  return teamWroteAt !== null && teamWroteAt > anchor.getTime();
}

/**
 * El candidato queda fuera: está bloqueado, no está en "Calificando", no se encontró su conversación o la
 * conversación es humana (`isHumanConversation`).
 */
export function isExcludedFromReminders(input: ReminderExclusionInput): boolean {
  const { anchor, conversation, lead, blocked } = input;
  if (blocked || !conversation || lead?.stage !== FUNNEL_QUALIFYING_STAGE) return true;
  return isHumanConversation({ anchor, conversation });
}

/** Lo leído en lote, por teléfono normalizado (los bloqueos pueden estar guardados con 52 o con 521). */
function toExclusionLookups(input: ReminderLookupsInput): ReminderExclusionLookups {
  const { conversations, leads, blocks } = input.exclusions;
  return {
    conversations: new Map(conversations.map((row) => [normalizeTo({ waId: row.waId }), row] as const)),
    leads: new Map(leads.map((row) => [normalizeTo({ waId: row.waId }), row] as const)),
    blocked: new Set(blocks.map((row) => normalizeTo({ waId: row.waId })))
  };
}

/** El recordatorio que toca a un candidato por su reloj, o `null` (sin reloj o sin número del negocio no sale nada). */
function toReminderTarget(input: ReminderCandidateInput): ProspectReminderTarget | null {
  const { candidate, now } = input;
  const anchor = candidate.lastInboundAt;
  const phoneNumberId = candidate.lastInboundPhoneNumberId;
  if (!anchor || !phoneNumberId) return null;
  const kind = nextReminder({ anchor, now, marks: candidate });
  if (!kind) return null;
  return { prospectId: candidate._id, waId: candidate.waId, phoneNumberId, anchor, kind, step: candidate.step };
}

/** El recordatorio de un candidato si le toca y no queda fuera; si no, ninguno. */
function targetsFor(input: ReminderCandidateTargetInput): ProspectReminderTarget[] {
  const { candidate, lookups } = input;
  const target = toReminderTarget(input);
  if (!target) return [];
  const waId = normalizeTo({ waId: candidate.waId });
  const excluded = isExcludedFromReminders({
    anchor: target.anchor,
    conversation: lookups.conversations.get(waId),
    lead: lookups.leads.get(waId),
    blocked: lookups.blocked.has(waId)
  });
  return excluded ? [] : [target];
}

/** Los recordatorios de una pasada: a lo más uno por candidato, ya sin los que quedan fuera. */
export function selectReminderTargets(input: ReminderTargetsInput): ProspectReminderTarget[] {
  const lookups = toExclusionLookups(input);
  return input.candidates.flatMap((candidate) => targetsFor({ candidate, now: input.now, lookups }));
}

/**
 * El cliente retomó después de un recordatorio: escribió antes de que se cerraran las 24 h de su mensaje anterior y
 * para ese mensaje ya había salido un recordatorio. Devuelve el último que había salido, o `null`.
 */
export function resumedAfterReminder(input: ResumedAfterReminderInput): ProspectReminderKind | null {
  const { previous, at } = input;
  const anchor = previous.lastInboundAt;
  if (!anchor || at.getTime() >= anchor.getTime() + WHATSAPP_FREE_TEXT_WINDOW_MS) return null;
  if (isMarkFor({ mark: previous.lastReminderFor, anchor })) return "LAST";
  return isMarkFor({ mark: previous.firstReminderFor, anchor }) ? "FIRST" : null;
}
