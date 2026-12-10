// Schemas de Zod de lo que manda el panel al bloquear o desbloquear un contacto (spec-35, §17). `z.object` descarta
// cualquier otra clave (lista blanca, §23 API3): solo entran el motivo y la nota. Quién lo hace sale del token.
import { z } from "zod";
import { CONTACT_BLOCK_REASONS } from "../shared/contactBlock.constants.js";
import { CONTACT_BLOCK_NOTE_MAX_LENGTH } from "../shared/limits.constants.js";

/** Nota interna opcional, sin espacios a los lados y con tope; vacía cuenta como sin nota. */
const contactBlockNoteSchema = z.string().trim().max(CONTACT_BLOCK_NOTE_MAX_LENGTH).optional();

/** Body de "Bloquear": el motivo (cliente moroso o sospecha de fraude) y la nota interna opcional. */
export const contactBlockBodySchema = z.object({
  reason: z.enum(CONTACT_BLOCK_REASONS),
  note: contactBlockNoteSchema
});

/** Body de "Desbloquear": solo la nota interna opcional (por qué se desbloquea). */
export const contactUnblockBodySchema = z.object({
  note: contactBlockNoteSchema
});
