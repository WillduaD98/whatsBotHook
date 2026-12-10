// Schemas de Zod del bloqueo de contactos que manda el servidor al panel (spec-35): el sello del bloqueo activo (en la
// tarjeta, la ficha y el chat), la marca de atención (tarjeta y ficha), lo que hizo la detección en el aviso y cada
// bloqueo, desbloqueo o marca del historial de la ficha. Sus types salen con `z.output` en types/contactBlock.types.ts.
// Las listas son las del servidor (shared/contactBlock.constants.ts).
import { z } from 'zod';
import { changeActorSchema } from './changeActor.schema';

/** Motivos de bloqueo, en el orden del diálogo: cliente moroso o sospecha de fraude. */
export const contactBlockReasonSchema = z.enum(['CLIENTE_MOROSO', 'SOSPECHA_FRAUDE']);

/** De dónde vino el bloqueo: el botón del panel o la detección automática de morosos. */
export const contactBlockSourceSchema = z.enum(['PANEL', 'AUTO']);

/** El bloqueo activo para el sello rojo: motivo, de dónde vino y desde cuándo (ISO). */
export const contactBlockDtoSchema = z.object({
  reason: contactBlockReasonSchema,
  source: contactBlockSourceSchema,
  blockedAt: z.string()
});

/**
 * La marca de atención (WD 2026-12-10): un moroso que el equipo desbloqueó a mano volvió a pedir crédito; no se
 * bloqueó, pero el equipo debe revisarlo. Desde cuándo (ISO).
 */
export const contactBlockAttentionSchema = z.object({
  at: z.string()
});

/** Lo que hizo la detección de morosos con un contacto: lo bloqueó o solo lo marcó para atención ("no bloqueado"). */
export const autoBlockNoticeActionSchema = z.enum(['BLOCK', 'ATTENTION']);

/**
 * Un bloqueo, desbloqueo o marca de atención del historial de la ficha: la acción, el motivo (el que se puso, el que
 * se quitó o "Cliente moroso" en la atención), de dónde vino (al bloquear y en la atención), la nota interna, quién
 * (el usuario solo si fue el equipo) y cuándo (ISO).
 */
export const contactBlockChangeSchema = z.object({
  action: z.enum([...autoBlockNoticeActionSchema.options, 'UNBLOCK']),
  reason: contactBlockReasonSchema,
  source: contactBlockSourceSchema.nullable(),
  note: z.string().nullable(),
  actor: changeActorSchema,
  at: z.string()
});
