// Parte 2 del flujo de prospectos (spec-12), después de "Seguir" en T10: qué vende (N1), días que abre (N2), las 3
// fotos del negocio todas juntas (F1), nombre completo (D1) y comprobante de domicilio obligatorio (D2). Al recibir el
// comprobante la solicitud queda POR_CONFIRMAR y se manda C1 (o C1-finde en día no hábil). La visita la confirma el
// panel y C2 lo manda flows/prospectVisitConfirmation.flow.ts. Sin PII en logs.
import { buildPhotosMissingText, buildSubmittedText, nextBusinessDayTextIfClosed } from "../mappers/prospectApplicationMessages.mapper.js";
import { isFileMessageType } from "../mappers/messageType.mapper.js";
import { openDaysFromReply } from "../mappers/prospectMessages.mapper.js";
import { acceptedFileKind, toProspectFreeText } from "../mappers/prospect.mapper.js";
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
import { ADDRESS_PROOF_RETRY_TEXT } from "../shared/prospectApplicationMessages.constants.js";
import type { FlowStepResult } from "../types/incomingMessage.types.js";
import type { ProspectFlowInput, ProspectStepHandler } from "../types/prospect.types.js";
import type { ProspectFileReplyInput } from "../types/prospectApplication.types.js";
import { sha256Hex } from "../utils/fileHash.js";
import { detectFileKind } from "../utils/fileSignature.js";
import { sendTextAndLog } from "./_shared.js";
import { askProspectQuestionAgain, moveProspect, PROSPECT_HANDLED, repeatProspectQuestion } from "./prospectQuestions.flow.js";

/** N1: guarda qué vende (recortado al tope) → N2. Sin texto, se le vuelve a preguntar. */
export const businessDescriptionStep: ProspectStepHandler = async ({ flow, reply }) => {
  const text = reply.type === "text" ? toProspectFreeText({ text: reply.text, maxLength: MAX_PROSPECT_BUSINESS_DESCRIPTION_LENGTH }) : "";
  if (!text) return askProspectQuestionAgain({ flow });
  return moveProspect({ flow, to: "OPEN_DAYS", set: { businessDescription: text } });
};

/** N2: guarda los días que abre → F1. Otra cosa repite la lista. */
export const openDaysStep: ProspectStepHandler = async ({ flow, reply }) => {
  const openDays = openDaysFromReply({ buttonId: reply.buttonId });
  if (openDays === null) return repeatProspectQuestion({ flow });
  return moveProspect({ flow, to: "PHOTOS", set: { openDays } });
};

/** F-faltan: cuántas fotos distintas lleva de las 3. */
async function sendPhotosMissing(input: ProspectFlowInput): Promise<FlowStepResult> {
  const { flow } = input;
  const text = buildPhotosMissingText({ received: flow.prospect.businessPhotos.length });
  await sendTextAndLog({ waId: flow.waId, text, opts: flow.opts });
  return PROSPECT_HANDLED;
}

/**
 * Una foto del negocio: se guarda con su huella en una escritura condicional (tope 3, sin repetir huella). No se
 * responde a cada foto; con la 3ª pasa a D1. Una foto repetida, una de más o un archivo que no es imagen se ignoran
 * en silencio. Si la misma imagen está en otra solicitud, se marca FOTO_REPETIDA (no se rechaza).
 */
async function receiveBusinessPhoto(input: ProspectFileReplyInput): Promise<FlowStepResult> {
  const { flow, mediaUrl } = input;
  const buffer = await readProspectMedia({ mediaUrl });
  const kind = buffer ? acceptedFileKind({ kind: detectFileKind({ buffer }), accepted: BUSINESS_PHOTO_KINDS }) : null;
  if (!buffer || !kind) return PROSPECT_HANDLED;
  const hash = sha256Hex({ buffer });
  const updated = await addProspectPhoto({ waId: flow.waId, photo: { mediaUrl, hash, kind } });
  if (!updated) return PROSPECT_HANDLED;
  if (await isPhotoInOtherApplication({ waId: flow.waId, hash })) await markRepeatedPhoto({ waId: flow.waId });
  if (updated.businessPhotos.length < PROSPECT_PHOTO_COUNT) return PROSPECT_HANDLED;
  return moveProspect({ flow: { ...flow, prospect: updated }, to: "FULL_NAME" });
}

/** F1: una imagen cuenta como foto; texto u otra cosa antes de completar → F-faltan con el conteo real. */
export const photosStep: ProspectStepHandler = async ({ flow, reply }) => {
  if (reply.type === "image" && reply.mediaUrl) return receiveBusinessPhoto({ flow, mediaUrl: reply.mediaUrl });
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
