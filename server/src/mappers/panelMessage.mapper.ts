// Lectura de los POST de mensajes del panel (texto libre y video de ejemplo del comprobante): qué se manda y a quién,
// o el 400. Lo que entra se valida con Zod (`schemas/`); aquí quedan nuestras reglas y mensajes 400.
import { routeWaIdSchema } from "../schemas/common.schema.js";
import { panelTextBodySchema } from "../schemas/panelMessage.schema.js";
import type {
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

/** Video de ejemplo del comprobante: `waId` de la ruta (sin espacios) y el video obligatorios. */
export function toPaymentProofExampleRequest(input: PaymentProofExampleBodyInput): PaymentProofExampleRequestOutcome {
  const waId = routeWaIdSchema.safeParse(input.waId);
  if (!waId.success) return { ok: false, message: "waId is required" };
  if (!input.file) return { ok: false, message: "headerVideo is required" };
  return { ok: true, request: { waId: waId.data, file: input.file } };
}
