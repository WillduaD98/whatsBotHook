// Types del aviso del tablero de los morosos detectados solos (spec-35): lo leído (los contactos que la detección
// bloqueó, o solo marcó para atención porque ya los habían desbloqueado a mano, en los últimos días, y cuántos son) y
// lo que recibe el panel. Las tarjetas son las mismas del tablero (§6). Solo types (§2).
import type { CONTACT_BLOCK_UNBLOCK_ACTION } from "../shared/contactBlock.constants.js";
import type { ContactBlockAction, ContactBlockSummaryLean } from "./contactBlock.types.js";
import type { FunnelLeadLean } from "./funnel.types.js";
import type { FunnelCard, FunnelCardDto, FunnelCardSupport } from "./funnelBoard.types.js";
import type { FunnelCountRow } from "./funnelCount.types.js";

/** Fila única del aggregate del aviso: el total (vacío si no hay nadie) y los primeros bloqueos hasta el tope. */
export type AutoBlockNoticeRow = {
  total: FunnelCountRow[];
  blocks: ContactBlockSummaryLean[];
};

/** Qué hizo la detección con un moroso del aviso: lo bloqueó o, como ya lo habían desbloqueado a mano, solo lo marcó. */
export type AutoBlockNoticeAction = Exclude<ContactBlockAction, typeof CONTACT_BLOCK_UNBLOCK_ACTION>;

/** Un moroso del aviso: lo que hizo la detección y su tarjeta. */
export type AutoBlockNoticeItem = {
  action: AutoBlockNoticeAction;
  card: FunnelCard;
};

/** El aviso ya leído: los morosos detectados (hasta el tope), los más recientes primero, y el total. */
export type AutoBlockNotice = {
  total: number;
  items: AutoBlockNoticeItem[];
};

/** Entrada de `toAutoBlockNoticeItems`: los bloqueos leídos, sus personas del embudo (los clientes no tienen) y sus datos de apoyo. */
export type AutoBlockNoticeItemsInput = {
  blocks: readonly ContactBlockSummaryLean[];
  leads: readonly FunnelLeadLean[];
  support: FunnelCardSupport;
};

/** Entrada de `toAutoBlockNoticeDto`: el aviso leído y el momento de la consulta. */
export type AutoBlockNoticeDtoInput = {
  notice: AutoBlockNotice;
  now: Date;
};

/** Un moroso del aviso como lo recibe el panel: `ATTENTION` es "no bloqueado" (WD 2026-12-10). */
export type AutoBlockNoticeItemDto = {
  action: AutoBlockNoticeAction;
  card: FunnelCardDto;
};

/** Respuesta de `GET /api/funnel-blocks/auto-notice`: cuántos morosos detectó el sistema y sus tarjetas. */
export type AutoBlockNoticeDto = {
  total: number;
  items: AutoBlockNoticeItemDto[];
};
