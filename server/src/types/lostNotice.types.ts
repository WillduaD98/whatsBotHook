// Types del aviso al mover a Perdido por "No cumplió condiciones" (spec-44): el resultado que ve el panel (`notice`),
// la entrada del aviso y la de la solicitud que sigue al movimiento. Van aparte de funnel.types (ya pasa de 300
// líneas, deuda anotada). Solo types (§2).
import type { FunnelLeadLean, FunnelLostReason, FunnelStage } from "./funnel.types.js";
import type { OutgoingMessageRecordInput } from "./panelMessage.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Si el aviso salió (`SENT`), no salió (`NOT_SENT`) o no se pidió ("Mover sin avisar", `SKIPPED`). */
export type LostNoticeStatus = "SENT" | "NOT_SENT" | "SKIPPED";

/**
 * Por qué: `WINDOW_CLOSED` (Meta lo aceptó, pero pasaron 24 h desde su último mensaje: puede no entregarse),
 * `META_REJECTED` (Meta lo rechazó al enviar, con su code y título) o `SEND_FAILED` (sin respuesta de Meta).
 */
export type LostNoticeReason = "WINDOW_CLOSED" | "META_REJECTED" | "SEND_FAILED";

/** El aviso como lo ve el panel en la respuesta de "Mover a…": siempre con las 4 llaves (spec-44). */
export type LostNotice = {
  status: LostNoticeStatus;
  reason: LostNoticeReason | null;
  metaCode: number | null;
  metaTitle: string | null;
};

/** Entrada del aviso: a quién se le manda (el teléfono de la persona que se acaba de mover). */
export type LostNoticeSendInput = {
  waId: WaId;
};

/** Entrada de `sendNoticeOrNull`: el mensaje del aviso (a quién y qué texto), que también se guarda en su chat. */
export type LostNoticeAttemptInput = {
  record: OutgoingMessageRecordInput;
};

/**
 * Entrada de `syncProspectWithPanelMove`: la persona como estaba antes del movimiento (teléfono, etapa y motivo), a
 * qué etapa se movió y con qué motivo.
 */
export type FunnelProspectSyncInput = {
  lead: Pick<FunnelLeadLean, "waId" | "stage" | "lostReason">;
  to: FunnelStage;
  lostReason: FunnelLostReason | undefined;
};
