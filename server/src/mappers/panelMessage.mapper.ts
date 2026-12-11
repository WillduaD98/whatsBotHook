// Lectura de lo que pide el panel en el chat: la página del historial (spec-49) y los POST de mensajes (texto libre y
// video de ejemplo del comprobante): qué se manda y a quién, o el 400. Lo que entra se valida con Zod (`schemas/`);
// aquí quedan nuestras reglas y mensajes 400.
import { ChatPageQueryInvalidError } from "../errors/ChatErrores.js";
import { routeWaIdSchema } from "../schemas/common.schema.js";
import { chatPageQuerySchema, panelTextBodySchema } from "../schemas/panelMessage.schema.js";
import type {
  ChatPageInput,
  ChatPageRequestInput,
  PanelTextBodyInput,
  PanelTextRequestOutcome,
  PaymentProofExampleBodyInput,
  PaymentProofExampleRequestOutcome
} from "../types/panelMessage.types.js";
import { normalizeTo } from "../utils/normalize.js";

/**
 * Texto libre del panel: `waId` y `text` obligatorios (400 "waId and text are required"; también si llegan como
 * objeto/lista o el body no es objeto). El `waId` se normaliza como en el resto del bot (rareza r4, WD spec-08).
 */
export function toPanelTextRequest(input: PanelTextBodyInput): PanelTextRequestOutcome {
  const parsed = panelTextBodySchema.safeParse(input.body);
  if (!parsed.success) return { ok: false, message: "waId and text are required" };
  return { ok: true, request: { waId: normalizeTo({ waId: parsed.data.waId }), text: parsed.data.text } };
}

/**
 * Página del chat (spec-49): el `waId` de la ruta tal como llega (como antes) y la consulta validada con Zod. Consulta
 * mal formada → `ChatPageQueryInvalidError` (400).
 */
export function toChatPageInput(input: ChatPageRequestInput): ChatPageInput {
  const parsed = chatPageQuerySchema.safeParse(input.query);
  if (!parsed.success) throw new ChatPageQueryInvalidError();
  return { waId: input.waId ?? "", before: parsed.data.before ?? null, limit: parsed.data.limit };
}

/** Video de ejemplo del comprobante: `waId` de la ruta (sin espacios) y el video obligatorios. */
export function toPaymentProofExampleRequest(input: PaymentProofExampleBodyInput): PaymentProofExampleRequestOutcome {
  const waId = routeWaIdSchema.safeParse(input.waId);
  if (!waId.success) return { ok: false, message: "waId is required" };
  if (!input.file) return { ok: false, message: "headerVideo is required" };
  return { ok: true, request: { waId: waId.data, file: input.file } };
}
