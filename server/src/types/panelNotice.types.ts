// Types del aviso automático que el panel manda por WhatsApp al hacer un cambio: "No cumplió condiciones" (spec-44),
// "Reagendar" (spec-45) y "Cita confirmada" (spec-48). El resultado que ve el panel (`notice`) y las entradas del
// envío. Solo types (§2).
import type { OutgoingMessageRecordInput } from "./panelMessage.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Si el aviso salió (`SENT`), no salió (`NOT_SENT`) o no se pidió ("Mover sin avisar", `SKIPPED`). */
export type PanelNoticeStatus = "SENT" | "NOT_SENT" | "SKIPPED";

/**
 * Por qué: `WINDOW_CLOSED` (Meta lo aceptó, pero pasaron 24 h desde su último mensaje: puede no entregarse),
 * `META_REJECTED` (Meta lo rechazó al enviar, con su code y título) o `SEND_FAILED` (sin respuesta de Meta).
 */
export type PanelNoticeReason = "WINDOW_CLOSED" | "META_REJECTED" | "SEND_FAILED";

/** El aviso como lo ve el panel en la respuesta del cambio: siempre con las 4 llaves (spec-44). */
export type PanelNotice = {
  status: PanelNoticeStatus;
  reason: PanelNoticeReason | null;
  metaCode: number | null;
  metaTitle: string | null;
};

/** Entrada de `sendPanelNotice`: a quién se le manda y el texto del aviso. */
export type PanelNoticeSendInput = {
  waId: WaId;
  text: string;
};

/** Entrada de `sendNoticeOrNull`: el mensaje del aviso (a quién y qué texto), que también se guarda en su chat. */
export type PanelNoticeAttemptInput = {
  record: OutgoingMessageRecordInput;
};
