// Procesa un mensaje entrante de WhatsApp ya encolado (spec-02 Fase 2). Se lee como índice: clic del anuncio →
// entender el mensaje → bajar la media → guardar conversación, entrada al embudo (spec-14) y mensaje → origen de
// campaña → ubicación del prospecto (spec-28: ya guardada en el historial) → probar los grupos de la escalera en orden.
// Lo llama webhookWorker; no conoce req/res. Si un colaborador lanza, la excepción sube al worker (reintenta).
import { handleProspectLocation } from "../flows/prospect.flow.js";
import { readCtwaClid } from "../mappers/adReferral.mapper.js";
import {
  buildIncomingMessageRecord,
  mediaDownloadFor,
  parseInboundMessage,
  readIncomingContent,
  toConversationSnapshot,
  toGeoPoint
} from "../mappers/incomingMessage.mapper.js";
import { readTextSignals } from "../mappers/incomingText.mapper.js";
import type { CampaignTouchAttemptInput } from "../types/campaign.types.js";
import type {
  IncomingMessageContext,
  IncomingStep,
  ProcessIncomingMessageInput,
  ProspectLocationAttemptInput,
  SaveIncomingSafelyInput
} from "../types/incomingMessage.types.js";
import { createLogger } from "../utils/logger.js";
import { recordAdReferralSafely } from "./adReferral.service.js";
import { resetUnknownCount } from "./attention.service.js";
import { getActiveCampaignKeywords } from "./campaignKeyword.service.js";
import { recordCampaignTouch } from "./campaignTouch.service.js";
import { saveIncomingMessage, upsertConversation } from "./context.service.js";
import { registerFunnelEntrySafely } from "./funnel.service.js";
import { downloadIncomingMedia } from "./incomingMedia.service.js";
import { activeFlowsStep } from "./incomingSteps/activeFlows.step.js";
import { attentionStep } from "./incomingSteps/attention.step.js";
import { intentsStep } from "./incomingSteps/intents.step.js";
import { keywordsStep } from "./incomingSteps/keywords.step.js";
import { menuShortcutsStep } from "./incomingSteps/menuShortcuts.step.js";
import { navigationStep } from "./incomingSteps/navigation.step.js";
import { specialButtonsStep } from "./incomingSteps/specialButtons.step.js";

const log = createLogger("incoming-message");

/**
 * La escalera (spec-02 inventario §3), en su orden exacto: el primer grupo que atiende termina. El grupo de
 * suscripción (E19–E22) se eliminó (spec-08): esos textos siguen la escalera como cualquier otro.
 */
const INCOMING_STEPS: readonly IncomingStep[] = [
  specialButtonsStep, // E1–E6
  attentionStep, // E7: atención personalizada (spec-14 A4a)
  navigationStep, // E8–E11
  activeFlowsStep, // E12–E14
  keywordsStep, // E15–E18
  menuShortcutsStep, // E23–E28
  intentsStep // E29–E35
];

/** Guarda el mensaje entrante (P7). Si falla (p. ej. messageId duplicado) se loguea solo el messageId y se sigue. */
async function saveIncomingSafely(input: SaveIncomingSafelyInput): Promise<void> {
  const { record, messageId } = input;
  try {
    await saveIncomingMessage(record);
  } catch {
    log.warn("No se guardó el mensaje entrante (posible messageId duplicado); se sigue procesando", { messageId });
  }
}

/**
 * Registra el origen de campaña (spec-03) si el mensaje es una palabra de campaña. Medir no puede tumbar la atención:
 * si falla se loguea solo el messageId y la palabra (sin teléfono ni texto) y se sigue.
 */
async function recordCampaignTouchSafely(input: CampaignTouchAttemptInput): Promise<void> {
  const { waId, keyword, messageId } = input;
  if (keyword === null) return;
  try {
    await recordCampaignTouch({ waId, keyword });
  } catch {
    log.warn("No se registró el origen de campaña; se sigue procesando", { messageId, keyword });
  }
}

/**
 * Recorre los grupos en orden: el primero que atiende termina la escalera. Un mensaje atendido que no fue "no te
 * entendí" reinicia el contador de "no entendí" seguidos (spec-14 A4a).
 */
async function runIncomingSteps(context: IncomingMessageContext): Promise<void> {
  for (const step of INCOMING_STEPS) {
    const outcome = await step(context);
    if (outcome.kind === "NEXT") continue;
    if (outcome.kind === "HANDLED") await resetUnknownCount({ waId: context.waId });
    return;
  }
}

/**
 * La ubicación del prospecto en el paso de ubicación va a su flujo (P0, spec-11); devuelve `true` si la atendió.
 * Cualquier otra ubicación (o mensaje) sigue a la escalera (spec-12).
 */
async function handledAsProspectLocation(input: ProspectLocationAttemptInput): Promise<boolean> {
  const { waId, message, location, inboundPhoneNumberId } = input;
  if (message.type !== "location" || !location) return false;
  return handleProspectLocation({ waId, opts: { senderPhoneNumberId: inboundPhoneNumberId }, location });
}

/**
 * Procesa un mensaje entrante. Si vino de un anuncio, guarda su `ctwa_clid` (spec-14). El mensaje se entiende (P1–P5),
 * se baja la media, se asegura la conversación, quien no es cliente entra al embudo como NUEVO (spec-14) y se guarda el
 * mensaje (P6–P7); una ubicación queda como "📍 Ubicación compartida" con sus coordenadas (spec-28). Después, la
 * ubicación del prospecto la atiende su flujo y, si no, la escalera decide la respuesta (E1–E35). Todo mensaje, la
 * ubicación incluida, sigue el mismo orden (WD, spec-28: "si, apruebo").
 */
export async function processIncomingMessage(params: ProcessIncomingMessageInput): Promise<void> {
  const { waId, messageId, inboundPhoneNumberId } = params;
  const message = parseInboundMessage({ value: params.msg });
  await recordAdReferralSafely({ waId, ctwaClid: readCtwaClid({ value: params.msg }), messageId });

  const content = readIncomingContent(message);
  const location = message.location ? toGeoPoint(message.location) : undefined;
  const mediaUrl = await downloadIncomingMedia({ waId, download: mediaDownloadFor({ message, type: content.type }) });
  const conversation = await upsertConversation({ waId });
  await registerFunnelEntrySafely({ waId, clienteVerificado: conversation?.clienteVerificado === true, messageId });
  await saveIncomingSafely({ record: buildIncomingMessageRecord({ waId, messageId, content, mediaUrl, location }), messageId });
  const campaignCatalog = await getActiveCampaignKeywords();
  const signals = readTextSignals({ content, campaignCatalog });
  await recordCampaignTouchSafely({ waId, keyword: signals.campaignKeyword, messageId });

  if (await handledAsProspectLocation({ waId, message, location, inboundPhoneNumberId })) return;
  await runIncomingSteps({
    waId,
    phoneNumberId: inboundPhoneNumberId,
    message,
    content,
    mediaUrl,
    conversation: toConversationSnapshot({ conversation }),
    signals
  });
}
