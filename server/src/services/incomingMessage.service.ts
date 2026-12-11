// Procesa un mensaje entrante de WhatsApp ya encolado (spec-02 Fase 2). Se lee como índice: clic del anuncio →
// entender el mensaje → asegurar la conversación → decidir si sus medios se guardan (spec-43) y bajar la media →
// entrada al embudo (spec-14) y guardar el mensaje → tope de mensajes por número (spec-49) → origen de campaña →
// ubicación del prospecto (spec-28: ya guardada en el historial) → probar los grupos de la escalera en orden. Antes
// (y, si aún no tenía prospecto, después) mueve el reloj de los recordatorios del prospecto (spec-53).
// Lo llama webhookWorker; no conoce req/res. Si un colaborador lanza, la excepción sube al worker (reintenta).
import { handleProspectLocation } from "../flows/prospect.flow.js";
import { readCtwaClid } from "../mappers/adReferral.mapper.js";
import {
  buildIncomingMessageRecord,
  mediaDownloadFor,
  parseInboundMessage,
  readInboundSentAt,
  readIncomingContent,
  toConversationSnapshot,
  toGeoPoint
} from "../mappers/incomingMessage.mapper.js";
import { readTextSignals } from "../mappers/incomingText.mapper.js";
import { mediaStorageAllowed } from "../mappers/closedProspect.mapper.js";
import type { CampaignTouchAttemptInput } from "../types/campaign.types.js";
import type { MediaStorageReadInput } from "../types/closedProspect.types.js";
import type {
  IncomingMessageContext,
  IncomingStep,
  ProcessIncomingMessageInput,
  ProspectLocationAttemptInput,
  SaveIncomingSafelyInput
} from "../types/incomingMessage.types.js";
import { createLogger } from "../utils/logger.js";
import { consumeBotInbound } from "../utils/rateLimiter.js";
import { recordAdReferralSafely } from "./adReferral.service.js";
import { resetUnknownCount } from "./attention.service.js";
import { handleInboundLimitReached } from "./botInboundLimit.service.js";
import { getActiveCampaignKeywords } from "./campaignKeyword.service.js";
import { recordCampaignTouch } from "./campaignTouch.service.js";
import { isKnownClient } from "./clienteCredito.service.js";
import { saveIncomingMessage, upsertConversation } from "./context.service.js";
import { registerFunnelEntrySafely } from "./funnel.service.js";
import { downloadIncomingMedia } from "./incomingMedia.service.js";
import { findProspectClosure } from "./prospect.service.js";
import { recordProspectInboundSafely } from "./prospectReminder.service.js";
import { activeFlowsStep } from "./incomingSteps/activeFlows.step.js";
import { attentionStep } from "./incomingSteps/attention.step.js";
import { closedProspectStep } from "./incomingSteps/closedProspect.step.js";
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
  closedProspectStep, // E11b: prospecto cerrado por el bot (spec-43)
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
 * Si el adjunto o la ubicación del mensaje se guardan (spec-43, §18): se decide ANTES de descargar. Un cliente
 * siempre (su comprobante no se pierde); si no, según su prospecto. Sin nada que guardar no se lee nada.
 */
async function readMediaStorageAllowed(input: MediaStorageReadInput): Promise<boolean> {
  const { waId, conversation, carriesMedia } = input;
  if (!carriesMedia || (await isKnownClient({ waId, conversation }))) return true;
  return mediaStorageAllowed({ prospect: await findProspectClosure({ waId }) });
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
 * se asegura la conversación, se baja la media solo si se puede guardar (spec-43: no de un prospecto cerrado por el
 * bot ni de uno sin el aviso aceptado; entonces el mensaje queda solo con su tipo, sin archivo ni coordenadas; ni si
 * el número ya llegó a su tope diario de archivos, spec-48: entonces queda la marca para el panel y el bot se detiene
 * ahí, sin pasar a la escalera, con o sin aviso ese día), quien
 * no es cliente entra al embudo como NUEVO (spec-14) y se guarda el mensaje (P6–P7); una ubicación queda como "📍
 * Ubicación compartida" con sus coordenadas (spec-28). Tope del bot (spec-49): cada mensaje cuenta una vez al
 * empezar; pasado el de 20 por minuto por número, no se baja su archivo, se guarda igual (se ve en el panel) y el bot
 * se detiene ahí, sin campaña, ubicación, escalera ni IA, con el aviso solo en el primero de la ventana. Después, la
 * ubicación del prospecto la atiende su flujo y, si no, la escalera decide la respuesta (E1–E35). Todo mensaje, la
 * ubicación incluida, sigue el mismo orden (WD, spec-28: "si, apruebo").
 */
async function answerIncomingMessage(params: ProcessIncomingMessageInput): Promise<void> {
  const { waId, messageId, inboundPhoneNumberId } = params;
  const message = parseInboundMessage({ value: params.msg });
  await recordAdReferralSafely({ waId, ctwaClid: readCtwaClid({ value: params.msg }), messageId });

  const content = readIncomingContent(message);
  const inbound = consumeBotInbound({ waId });
  const conversation = await upsertConversation({ waId });
  const snapshot = toConversationSnapshot({ conversation });
  const download = mediaDownloadFor({ message, type: content.type });
  const carriesMedia = download !== null || message.location !== undefined;
  const keepMedia = inbound.allowed && (await readMediaStorageAllowed({ waId, conversation: snapshot, carriesMedia }));
  const location = keepMedia && message.location ? toGeoPoint(message.location) : undefined;
  const senderPhoneNumberId = inboundPhoneNumberId;
  const media = await downloadIncomingMedia({ waId, senderPhoneNumberId, download: keepMedia ? download : null });
  const { mediaUrl } = media;
  await registerFunnelEntrySafely({ waId, clienteVerificado: snapshot.clienteVerificado, messageId });
  const savedContent = keepMedia ? content : { ...content, mimeType: undefined };
  const record = buildIncomingMessageRecord({ waId, messageId, content: savedContent, ...media, location });
  await saveIncomingSafely({ record, messageId });
  if (!inbound.allowed) return handleInboundLimitReached({ waId, senderPhoneNumberId, firstDenied: inbound.firstDenied });
  if (media.mediaRejected) return;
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
    conversation: snapshot,
    signals
  });
}

/**
 * Procesa un mensaje entrante (ver `answerIncomingMessage`). Antes de contestar mueve el reloj de los recordatorios
 * del prospecto (spec-53: todo mensaje entrante cuenta, también el que pasó el tope), así un recordatorio ya calculado
 * no sale si el cliente escribió. El reloj es la hora del mensaje según Meta (si no viene, la de proceso). Si todavía
 * no tenía prospecto (esta palabra de campaña lo crea), se mueve después de contestar; si no avanzó porque ya era más
 * nuevo, el segundo intento tampoco cambia nada.
 */
export async function processIncomingMessage(params: ProcessIncomingMessageInput): Promise<void> {
  const at = readInboundSentAt({ value: params.msg, fallback: new Date() });
  const inbound = { waId: params.waId, phoneNumberId: params.inboundPhoneNumberId, at };
  const recorded = await recordProspectInboundSafely(inbound);
  await answerIncomingMessage(params);
  if (!recorded) await recordProspectInboundSafely(inbound);
}
