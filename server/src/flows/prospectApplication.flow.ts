// Parte 2 del flujo de prospectos (spec-12), después de "Seguir" en T10: qué vende (N1), días que abre (N2), las 3
// fotos del negocio todas juntas (F1), nombre completo (D1) y comprobante de domicilio obligatorio (D2). Al recibir el
// comprobante la solicitud queda POR_CONFIRMAR y se manda C1 (o C1-finde en día no hábil). La visita la confirma el
// panel y C2 lo manda flows/prospectVisitConfirmation.flow.ts. Sin PII en logs.
import { buildPhotosMissingText, buildSubmittedText, nextBusinessDayTextIfClosed } from "../mappers/prospectApplicationMessages.mapper.js";
import { isFileMessageType } from "../mappers/messageType.mapper.js";
import { openDaysFromReply } from "../mappers/prospectMessages.mapper.js";
import { acceptedFileKind, isDisqualifyingOpenDays, toProspectFreeText } from "../mappers/prospect.mapper.js";
import { moveFunnelStageByBotSafely } from "../services/funnel.service.js";
import { addProspectPhoto, advanceProspect, isPhotoInOtherApplication, markRepeatedPhoto } from "../services/prospect.service.js";
import { readProspectMedia } from "../services/prospectMedia.service.js";
import {
  MAX_PROSPECT_BUSINESS_DESCRIPTION_LENGTH,
  MAX_PROSPECT_FULL_NAME_LENGTH,
  PROSPECT_PHOTO_COUNT
} from "../shared/limits.constants.js";
import { FUNNEL_BOT_ACTOR, FUNNEL_SUBMITTED_STAGE } from "../shared/funnel.constants.js";
import { ADDRESS_PROOF_KINDS, BUSINESS_PHOTO_KINDS, PROSPECT_AWAITING_CONFIRMATION } from "../shared/prospect.constants.js";
import {
  ADDRESS_PROOF_RETRY_TEXT,
  FEW_OPEN_DAYS_TEXT,
  PHOTO_NOT_IMAGE_TEXT,
  PHOTO_REPEATED_TEXT
} from "../shared/prospectApplicationMessages.constants.js";
import type { FlowStepResult } from "../types/flow.types.js";
import type { ProspectFlowInput, ProspectStepHandler } from "../types/prospect.types.js";
import type { ProspectFileReplyInput, ProspectPhotoReplyInput } from "../types/prospectApplication.types.js";
import { sha256Hex } from "../utils/fileHash.js";
import { detectFileKind } from "../utils/fileSignature.js";
import { createLogger } from "../utils/logger.js";
import { sendTextAndLog } from "./_shared.js";
import {
  askProspectQuestionAgain,
  endProspect,
  moveProspect,
  PROSPECT_HANDLED,
  repeatProspectQuestion
} from "./prospectQuestions.flow.js";

const log = createLogger("prospect-application");

/** N1: guarda qué vende (recortado al tope) → N2. Sin texto, se le vuelve a preguntar. */
export const businessDescriptionStep: ProspectStepHandler = async ({ flow, reply }) => {
  const text = reply.type === "text" ? toProspectFreeText({ text: reply.text, maxLength: MAX_PROSPECT_BUSINESS_DESCRIPTION_LENGTH }) : "";
  if (!text) return askProspectQuestionAgain({ flow });
  return moveProspect({ flow, to: "OPEN_DAYS", set: { businessDescription: text } });
};

/**
 * N2: guarda los días que abre → F1. Si abre pocos días (solo fines de semana o ninguna de la lista), termina como los
 * otros descartes (`endProspect`): Perdido con "Abre pocos días" y el cierre aprobado (spec-20). Otra cosa (o una fila
 * "Otros días" de una lista vieja) repite la lista.
 */
export const openDaysStep: ProspectStepHandler = async ({ flow, reply }) => {
  const openDays = openDaysFromReply({ buttonId: reply.buttonId });
  if (openDays === null) return repeatProspectQuestion({ flow });
  if (isDisqualifyingOpenDays({ openDays })) {
    return endProspect({ flow, outcome: "ABRE_POCOS_DIAS", set: { openDays }, text: FEW_OPEN_DAYS_TEXT });
  }
  return moveProspect({ flow, to: "PHOTOS", set: { openDays } });
};

/** Aviso inmediato de una foto que no contó (repetida o archivo que no es imagen, spec-20). */
async function replyToPhoto(input: ProspectPhotoReplyInput): Promise<FlowStepResult> {
  await sendTextAndLog({ waId: input.flow.waId, text: input.text, opts: input.flow.opts });
  return PROSPECT_HANDLED;
}

/** F-faltan: cuántas fotos distintas lleva de las 3. */
async function sendPhotosMissing(input: ProspectFlowInput): Promise<FlowStepResult> {
  const { flow } = input;
  const text = buildPhotosMissingText({ received: flow.prospect.businessPhotos.length });
  await sendTextAndLog({ waId: flow.waId, text, opts: flow.opts });
  return PROSPECT_HANDLED;
}

/**
 * Una foto del negocio: se guarda con su huella en una escritura condicional (tope 3, sin repetir huella). No se
 * responde a cada foto que cuenta (el barrido avisa cuántas faltan 1 minuto después, spec-20); con la 3ª pasa a D1.
 * - no la pudimos leer (falla nuestra) → F-faltan con el conteo real, para que la vuelva a mandar, y un warn sin PII;
 * - no es imagen → "No pude abrir ese archivo…"; repetida → "Esa foto ya la habías mandado…";
 * - una de más (ya tenía 3) u otro mensaje ganó → silencio.
 * Si la misma imagen está en otra solicitud, se marca FOTO_REPETIDA (no se rechaza).
 */
async function receiveBusinessPhoto(input: ProspectFileReplyInput): Promise<FlowStepResult> {
  const { flow, mediaUrl } = input;
  const buffer = await readProspectMedia({ mediaUrl });
  if (!buffer) return photoNotRead({ flow });
  const kind = acceptedFileKind({ kind: detectFileKind({ buffer }), accepted: BUSINESS_PHOTO_KINDS });
  if (!kind) return replyToPhoto({ flow, text: PHOTO_NOT_IMAGE_TEXT });
  const hash = sha256Hex({ buffer });
  const added = await addProspectPhoto({ waId: flow.waId, photo: { mediaUrl, hash, kind } });
  if (added.kind === "REPEATED") return replyToPhoto({ flow, text: PHOTO_REPEATED_TEXT });
  if (added.kind === "IGNORED") return PROSPECT_HANDLED;
  if (await isPhotoInOtherApplication({ waId: flow.waId, hash })) await markRepeatedPhoto({ waId: flow.waId });
  if (added.prospect.businessPhotos.length < PROSPECT_PHOTO_COUNT) return PROSPECT_HANDLED;
  return moveProspect({ flow: { ...flow, prospect: added.prospect }, to: "FULL_NAME" });
}

/** Una imagen que no pudimos leer (sin archivo o ilegible, falla nuestra): F-faltan para que la vuelva a mandar. */
async function photoNotRead(input: ProspectFlowInput): Promise<FlowStepResult> {
  log.warn("No se pudo leer la foto del negocio del prospecto; se le pide de nuevo");
  return sendPhotosMissing(input);
}

/**
 * F1: una imagen cuenta como foto (sin archivo → F-faltan, como una que no pudimos leer); un documento no es foto →
 * "No pude abrir ese archivo; mándalo como foto." (spec-20); texto u otra cosa → F-faltan con el conteo real.
 */
export const photosStep: ProspectStepHandler = async ({ flow, reply }) => {
  if (reply.type === "image") return reply.mediaUrl ? receiveBusinessPhoto({ flow, mediaUrl: reply.mediaUrl }) : photoNotRead({ flow });
  if (reply.type === "document") return replyToPhoto({ flow, text: PHOTO_NOT_IMAGE_TEXT });
  return sendPhotosMissing({ flow });
};

/**
 * D1: guarda el nombre completo (recortado al tope) → D2. Una foto que llega aquí es una de más de F1: se ignora en
 * silencio (queda en el historial). Cualquier otra cosa sin texto, se le vuelve a preguntar.
 */
export const fullNameStep: ProspectStepHandler = async ({ flow, reply }) => {
  if (reply.type === "image") return PROSPECT_HANDLED;
  const text = reply.type === "text" ? toProspectFreeText({ text: reply.text, maxLength: MAX_PROSPECT_FULL_NAME_LENGTH }) : "";
  if (!text) return askProspectQuestionAgain({ flow });
  return moveProspect({ flow, to: "ADDRESS_PROOF", set: { fullName: text } });
};

/** D2-otra-cosa: sin comprobante no avanza. */
async function askAddressProofAgain(input: ProspectFlowInput): Promise<FlowStepResult> {
  await sendTextAndLog({ waId: input.flow.waId, text: ADDRESS_PROOF_RETRY_TEXT, opts: input.flow.opts });
  return PROSPECT_HANDLED;
}

/**
 * Comprobante de domicilio (imagen o PDF por su firma): la solicitud queda POR_CONFIRMAR con la fecha en que se mandó,
 * en el embudo pasa a SOLICITUD_COMPLETA (spec-14) y se manda C1 (C1-finde en día no hábil). Un archivo que no es imagen ni PDF → D2-otra-cosa. Si otro mensaje ganó,
 * no se manda nada.
 */
async function receiveAddressProof(input: ProspectFileReplyInput): Promise<FlowStepResult> {
  const { flow, mediaUrl } = input;
  const buffer = await readProspectMedia({ mediaUrl });
  const kind = buffer ? acceptedFileKind({ kind: detectFileKind({ buffer }), accepted: ADDRESS_PROOF_KINDS }) : null;
  if (!kind) return askAddressProofAgain({ flow });
  const now = new Date();
  const submitted = await advanceProspect({
    waId: flow.waId,
    from: "ADDRESS_PROOF",
    to: "AWAITING_VISIT",
    set: { addressProof: { mediaUrl, kind }, outcome: PROSPECT_AWAITING_CONFIRMATION, submittedAt: now }
  });
  if (!submitted) return PROSPECT_HANDLED;
  await moveFunnelStageByBotSafely({ waId: flow.waId, to: FUNNEL_SUBMITTED_STAGE, actor: FUNNEL_BOT_ACTOR });
  const text = buildSubmittedText({ fullName: submitted.fullName ?? "", nextBusinessDayText: nextBusinessDayTextIfClosed({ now }) });
  await sendTextAndLog({ waId: flow.waId, text, opts: flow.opts });
  return PROSPECT_HANDLED;
}

/** D2: una imagen o un documento se revisa como comprobante; cualquier otra cosa → D2-otra-cosa. */
export const addressProofStep: ProspectStepHandler = async ({ flow, reply }) => {
  const isFile = isFileMessageType({ type: reply.type });
  if (isFile && reply.mediaUrl) return receiveAddressProof({ flow, mediaUrl: reply.mediaUrl });
  return askAddressProofAgain({ flow });
};
