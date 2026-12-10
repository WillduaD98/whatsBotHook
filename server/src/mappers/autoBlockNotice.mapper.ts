// Formas del aviso del tablero de los morosos detectados solos (spec-35): cada moroso con lo que hizo la detección
// (lo bloqueó, o solo lo marcó para atención porque ya lo habían desbloqueado a mano, WD 2026-12-10) y la misma
// tarjeta del tablero (con su persona del embudo si la tiene; un cliente no), y la respuesta al panel. Puro.
import { CONTACT_BLOCK_ATTENTION_ACTION, CONTACT_BLOCK_BLOCK_ACTION } from "../shared/contactBlock.constants.js";
import type {
  AutoBlockNoticeAction,
  AutoBlockNoticeDto,
  AutoBlockNoticeDtoInput,
  AutoBlockNoticeItem,
  AutoBlockNoticeItemsInput
} from "../types/autoBlockNotice.types.js";
import type { ContactBlockDtoInput } from "../types/contactBlock.types.js";
import { normalizeTo } from "../utils/normalize.js";
import { toFunnelCard, toFunnelCardDto } from "./funnelDto.mapper.js";

/** Lo que hizo la detección: un bloqueo activo es suyo; uno inactivo en el aviso es una marca de atención. */
function noticeActionOf(input: ContactBlockDtoInput): AutoBlockNoticeAction {
  return input.block.active ? CONTACT_BLOCK_BLOCK_ACTION : CONTACT_BLOCK_ATTENTION_ACTION;
}

/** Un elemento por moroso detectado, en el orden leído, con su persona del embudo (venga como 52 o 521). */
export function toAutoBlockNoticeItems(input: AutoBlockNoticeItemsInput): AutoBlockNoticeItem[] {
  const { blocks, leads, support } = input;
  const leadsByWaId = new Map(leads.map((lead) => [normalizeTo({ waId: lead.waId }), lead]));
  return blocks.map((block) => {
    const lead = leadsByWaId.get(normalizeTo({ waId: block.waId })) ?? null;
    return { action: noticeActionOf({ block }), card: toFunnelCard({ lead, waId: lead?.waId ?? block.waId, support }) };
  });
}

/** El aviso como lo recibe el panel: el total y cada moroso con su acción y su tarjeta (sin la lista de mensajes de atención). */
export function toAutoBlockNoticeDto(input: AutoBlockNoticeDtoInput): AutoBlockNoticeDto {
  const { notice, now } = input;
  return {
    total: notice.total,
    items: notice.items.map((item) => ({ action: item.action, card: toFunnelCardDto({ card: item.card, now, withPendingMessages: false }) }))
  };
}
