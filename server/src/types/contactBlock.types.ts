// Types del bloqueo de contactos (spec-35): motivos, origen y acciones; lo guardado (lean) del bloqueo y de su
// historial; el body ya validado; las entradas del store (con la marca de atención), de la cascada al bloquear, del
// bot y del panel; y lo que recibe el panel. Solo types (§2); los valores viven en shared/contactBlock.constants.ts.
import type { InferSchemaType, Types } from "mongoose";
import type { z } from "zod";
import type { ContactBlockSchema } from "../models/ContactBlock.js";
import type { ContactBlockChangeSchema } from "../models/ContactBlockChange.js";
import type { contactBlockBodySchema, contactUnblockBodySchema } from "../schemas/contactBlock.schema.js";
import type { CONTACT_BLOCK_ACTIONS, CONTACT_BLOCK_REASONS, CONTACT_BLOCK_SOURCES } from "../shared/contactBlock.constants.js";
import type { ChangeActorDto, LiveActor } from "./changeActor.types.js";
import type { ClaimableSinceInput } from "./claim.types.js";
import type { SendOptions, WaId } from "./whatsapp.types.js";

/** Motivo de bloqueo: cliente moroso o sospecha de fraude. */
export type ContactBlockReason = (typeof CONTACT_BLOCK_REASONS)[number];

/** De dónde vino el bloqueo: el panel o la detección automática de morosos. */
export type ContactBlockSource = (typeof CONTACT_BLOCK_SOURCES)[number];

/** Acción del historial del bloqueo: bloquear, desbloquear o la marca de atención. */
export type ContactBlockAction = (typeof CONTACT_BLOCK_ACTIONS)[number];

/** El bloqueo de un contacto tal como lo devuelve `.lean()`. */
export type ContactBlockLean = InferSchemaType<typeof ContactBlockSchema> & { _id: Types.ObjectId };

/** Un bloqueo o desbloqueo del historial tal como lo devuelve `.lean()`. */
export type ContactBlockChangeLean = InferSchemaType<typeof ContactBlockChangeSchema> & { _id: Types.ObjectId };

/**
 * Lo que la tarjeta, la ficha, el chat y el aviso leen del bloqueo: de quién, si está activo, el motivo, de dónde vino,
 * desde cuándo y su última marca de atención (solo la tiene un desbloqueado a mano).
 */
export type ContactBlockSummaryLean = Pick<ContactBlockLean, "waId" | "active" | "reason" | "source" | "blockedAt" | "lastAttentionAt">;

/** Body de "Bloquear", ya validado. */
export type ContactBlockBody = z.output<typeof contactBlockBodySchema>;

/** Body de "Desbloquear", ya validado. */
export type ContactUnblockBody = z.output<typeof contactUnblockBodySchema>;

/** Entrada de `toContactBlockBody` y `toContactUnblockBody`: el body crudo. */
export type ContactBlockBodyInput = {
  body: unknown;
};

/** Entrada de las búsquedas del bloqueo por un teléfono (`isContactBlocked`, el historial, los morosos). */
export type ContactBlockWaIdInput = {
  waId: WaId;
};

/** Entrada de las búsquedas del bloqueo por varios teléfonos (las tarjetas y la lista de chats). */
export type ContactBlockWaIdsInput = {
  waIds: readonly WaId[];
};

/**
 * Entrada de `activateContactBlock`: a quién, el motivo, de dónde vino, la nota (`null` sin nota), quién lo hace (del
 * token o el bot) y cuándo.
 */
export type ContactBlockActivateInput = {
  waId: WaId;
  reason: ContactBlockReason;
  source: ContactBlockSource;
  note: string | null;
  actor: LiveActor;
  at: Date;
};

/**
 * Entrada de `markContactBlockAttention`: a quién, el motivo (cliente moroso), de dónde vino (la detección), quién (el
 * bot) y cuándo; la nota siempre es `null`.
 */
export type ContactBlockAttentionInput = Omit<ContactBlockActivateInput, "note">;

/**
 * Entrada de `claimableSince`: qué fecha del bloqueo pone el tope de 24 h y el momento actual (el intervalo lo pone
 * el service; el filtro es el compartido de utils/claimWindow).
 */
export type ContactBlockClaimFilterInput = Omit<
  ClaimableSinceInput<keyof Pick<ContactBlockLean, "lastNeutralReplyAt" | "lastAttentionAt">>,
  "intervalMs"
>;

/** Entrada de `deactivateContactBlock`: a quién, la nota (`null` sin nota), quién lo desbloquea (del token) y cuándo. */
export type ContactBlockDeactivateInput = {
  waId: WaId;
  note: string | null;
  actor: LiveActor;
  at: Date;
};

/** Entrada de `applyContactBlock` (la cascada al bloquear): a quién, con qué motivo, quién y cuándo. */
export type ContactBlockCascadeInput = {
  waId: WaId;
  reason: ContactBlockReason;
  actor: LiveActor;
  at: Date;
};

/** Entrada de `claimNeutralReply`: a quién y el momento (cuenta para el tope de 24 h). */
export type NeutralReplyClaimInput = {
  waId: WaId;
  now: Date;
};

/**
 * Entrada de `readRecentAutoBlocks` y de su pipeline: desde cuándo cuentan los morosos detectados (bloqueados o
 * marcados para atención) para el aviso del tablero.
 */
export type RecentAutoBlocksInput = {
  since: Date;
};

/**
 * Los morosos detectados recientes: los primeros (hasta el tope), los más recientes primero, y cuántos son en total.
 * Uno activo es un bloqueo de la detección; uno inactivo, una marca de atención.
 */
export type RecentAutoBlocks = {
  blocks: ContactBlockSummaryLean[];
  total: number;
};

/** Entrada de las respuestas del bot a un bloqueado: a quién y por qué número de WhatsApp se le contesta. */
export type ContactBlockReplyInput = {
  waId: WaId;
  opts: SendOptions;
};

/** A quién se bloquea desde la ficha: la persona del embudo (por su id) o la conversación de quien no está en él. */
export type ContactTarget = { kind: "LEAD"; id: string } | { kind: "CONVERSATION"; conversationId: string };

/** Entrada de las búsquedas por el contacto que abrió la ficha. */
export type ContactTargetInput = {
  target: ContactTarget;
};

/** Entrada de "Bloquear" del panel: el contacto, el body ya validado y quién lo hace (del token, §23). */
export type PanelContactBlockInput = ContactTargetInput &
  ContactBlockBody & {
    username: string;
  };

/** Entrada de "Desbloquear" del panel: el contacto, el body ya validado y quién lo hace (del token, §23). */
export type PanelContactUnblockInput = ContactTargetInput &
  ContactUnblockBody & {
    username: string;
  };

/** Entrada de `toBlocksByWaId`: los bloqueos leídos (activos, o desbloqueados con marca de atención). */
export type ContactBlocksByWaIdInput = {
  blocks: readonly ContactBlockSummaryLean[];
};

/** Entrada de `activeBlockOf` y `blockAttentionOf`: los bloqueos por teléfono y el teléfono buscado (cualquier formato). */
export type ContactBlockLookupInput = {
  blocks: ReadonlyMap<WaId, ContactBlockSummaryLean>;
  waId: WaId;
};

/** Entrada de `toContactBlockDto`: el bloqueo activo. */
export type ContactBlockDtoInput = {
  block: ContactBlockSummaryLean;
};

/** Entrada de `toContactBlockChangeDto`: un bloqueo o desbloqueo del historial. */
export type ContactBlockChangeDtoInput = {
  change: ContactBlockChangeLean;
};

/** El bloqueo activo como lo recibe el panel para su sello rojo (fecha en ISO). */
export type ContactBlockDto = {
  reason: ContactBlockReason;
  source: ContactBlockSource;
  blockedAt: string;
};

/** Entrada de `toContactBlockAttentionDto`: desde cuándo tiene la marca de atención. */
export type ContactBlockAttentionDtoInput = {
  at: Date;
};

/** La marca de atención para su sello (spec-35, WD 2026-12-10): desde cuándo (ISO). */
export type ContactBlockAttentionDto = {
  at: string;
};

/** Un bloqueo, desbloqueo o marca de atención como lo recibe la ficha (detrás de login): con la nota interna y quién lo hizo. */
export type ContactBlockChangeDto = {
  action: ContactBlockAction;
  reason: ContactBlockReason;
  source: ContactBlockSource | null;
  note: string | null;
  actor: ChangeActorDto;
  at: string;
};
