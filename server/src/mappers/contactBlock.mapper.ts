// Formas del bloqueo de contactos (spec-35): lee el body de "Bloquear" y "Desbloquear" con Zod (§17; lista blanca:
// solo motivo y nota), junta los bloqueos por teléfono (con la llave en el formato interno, para encontrar a la
// persona guardada como 52 o 521), saca de ahí el bloqueo activo y la marca de atención (WD 2026-12-10) y arma lo que
// recibe el panel: los sellos y el historial de la ficha (fechas en ISO, §3). Puro.
import { FunnelError } from "../errors/FunnelErrores.js";
import { contactBlockBodySchema, contactUnblockBodySchema } from "../schemas/contactBlock.schema.js";
import type {
  ContactBlockAttentionDto,
  ContactBlockAttentionDtoInput,
  ContactBlockBody,
  ContactBlockBodyInput,
  ContactBlockChangeDto,
  ContactBlockChangeDtoInput,
  ContactBlockDto,
  ContactBlockDtoInput,
  ContactBlockLookupInput,
  ContactBlocksByWaIdInput,
  ContactBlockSummaryLean,
  ContactUnblockBody
} from "../types/contactBlock.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { normalizeTo } from "../utils/normalize.js";
import { toChangeActorDto } from "./changeActor.mapper.js";

/** Body de "Bloquear"; si no cumple el schema → 400 "Revisa los datos e intenta de nuevo." (sin detalles). */
export function toContactBlockBody(input: ContactBlockBodyInput): ContactBlockBody {
  const parsed = contactBlockBodySchema.safeParse(input.body);
  if (!parsed.success) throw new FunnelError({ funnelCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Body de "Desbloquear"; si no cumple el schema → 400 "Revisa los datos e intenta de nuevo." (sin detalles). */
export function toContactUnblockBody(input: ContactBlockBodyInput): ContactUnblockBody {
  const parsed = contactUnblockBodySchema.safeParse(input.body);
  if (!parsed.success) throw new FunnelError({ funnelCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Los bloqueos leídos (activos, o desbloqueados con marca de atención), por teléfono en el formato interno. */
export function toBlocksByWaId(input: ContactBlocksByWaIdInput): ReadonlyMap<WaId, ContactBlockSummaryLean> {
  return new Map(input.blocks.map((block) => [normalizeTo({ waId: block.waId }), block]));
}

/** El bloqueo leído de ese teléfono (venga como 52 o 521), o `null` si no hay. */
function blockOf(input: ContactBlockLookupInput): ContactBlockSummaryLean | null {
  return input.blocks.get(normalizeTo({ waId: input.waId })) ?? null;
}

/** El bloqueo activo de ese teléfono (venga como 52 o 521), o `null` si no está bloqueado. */
export function activeBlockOf(input: ContactBlockLookupInput): ContactBlockSummaryLean | null {
  const block = blockOf(input);
  return block?.active ? block : null;
}

/**
 * Desde cuándo tiene la marca de atención (WD 2026-12-10), o `null`. Solo la tiene un desbloqueado a mano y se borra
 * al bloquear y al desbloquear, así que se ve mientras sea lo más reciente de su historial.
 */
export function blockAttentionOf(input: ContactBlockLookupInput): Date | null {
  const block = blockOf(input);
  return block && !block.active ? (block.lastAttentionAt ?? null) : null;
}

/** La marca de atención para su sello: desde cuándo (ISO). */
export function toContactBlockAttentionDto(input: ContactBlockAttentionDtoInput): ContactBlockAttentionDto {
  return { at: input.at.toISOString() };
}

/** El bloqueo activo para el sello rojo del panel: motivo, de dónde vino y desde cuándo (ISO). */
export function toContactBlockDto(input: ContactBlockDtoInput): ContactBlockDto {
  const { block } = input;
  return { reason: block.reason, source: block.source, blockedAt: block.blockedAt.toISOString() };
}

/** Un bloqueo, desbloqueo o marca de atención para la ficha; el usuario solo existe si lo hizo el panel. */
export function toContactBlockChangeDto(input: ContactBlockChangeDtoInput): ContactBlockChangeDto {
  const { change } = input;
  return {
    action: change.action,
    reason: change.reason,
    source: change.source ?? null,
    note: change.note ?? null,
    actor: toChangeActorDto({ actor: change.actor }),
    at: change.at.toISOString()
  };
}
