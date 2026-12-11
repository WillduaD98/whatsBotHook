// Envío de las plantillas del piloto a un cliente desde el panel o el barrido de recordatorios (spec-50 E3): junta sus
// datos de BD, arma la plantilla, la manda por Meta y la guarda en el historial del chat (y, si Meta la rechaza desde
// la Cartera, el mensaje "failed" con su error, spec-40).
import fs from "fs/promises";
import { PilotoError } from "../errors/PilotoErrores.js";
import { toPilotoErrorFromMeta } from "../mappers/metaTemplateError.mapper.js";
import { buildPilotoTemplate } from "../mappers/pilotoTemplate.mapper.js";
import type { ClienteCreditoLookupInput } from "../types/clienteCredito.types.js";
import type { RecordedTemplateSendInput } from "../types/metaSendError.types.js";
import type { OutgoingMessageRecordInput } from "../types/panelMessage.types.js";
import type {
  HookImage,
  PilotoClientData,
  PilotoTemplateWithClientInput,
  SendPilotoTemplateInput
} from "../types/piloto.types.js";
import { createLogger } from "../utils/logger.js";
import { findClienteWithCredit } from "./clienteCredito.service.js";
import { saveOutgoingMessage } from "./context.service.js";
import { findHookImage } from "./ganchoImagen.service.js";
import { readGraphErrorBody, recordSendRejection } from "./metaSendRejection.service.js";
import { markTeamMessage } from "./teamActivity.service.js";
import { uploadImageMedia } from "./whatsappMediaUpload.service.js";
import { sendTemplate } from "./whatsappTemplates.service.js";

const log = createLogger("piloto");

/** Nombre (de Credit) + racha, nivel y límite (de ClienteCredito). Si falta alguno, el operador debe cargarlo por CSV. */
async function loadClientData(input: ClienteCreditoLookupInput): Promise<PilotoClientData> {
  const { cliente, credit } = await findClienteWithCredit(input);
  if (!cliente) throw new PilotoError({ pilotoCode: "CLIENTE_NO_EN_PILOTO" });
  if (!credit) throw new PilotoError({ pilotoCode: "CREDITO_NO_ENCONTRADO" });

  return { name: credit.nombre, streak: cliente.racha, level: cliente.nivel, limit: cliente.limite };
}

/** La imagen que subió el operador en el panel; sin ella no se puede mandar el gancho. */
async function requireHookImage(): Promise<HookImage> {
  const image = await findHookImage();
  if (!image) throw new PilotoError({ pilotoCode: "FALTA_IMAGEN_GANCHO" });
  return image;
}

/** Meta pide un mediaId propio en cada envío (la imagen de muestra de la aprobación no se reutiliza). */
async function uploadHookImage(input: HookImage): Promise<string> {
  const buffer = await fs.readFile(input.path);
  const { id } = await uploadImageMedia({ buffer, filename: input.filename, mimeType: input.mimeType });
  return id;
}

/**
 * Si Meta rechaza la plantilla, el operador ve el motivo en el panel (PilotoError) y queda en el log (el logger
 * redacta teléfonos). Desde la Cartera (con `numeroCredito`, spec-40) además queda en el chat el mensaje "failed" con
 * el error de Meta; el PilotoError no cambia. Sin respuesta de Meta, o con un body que no se reconoce, el error sube
 * tal cual (500) y no se guarda nada.
 */
async function sendToMeta(input: RecordedTemplateSendInput) {
  try {
    return await sendTemplate({ to: input.record.waId, template: input.template });
  } catch (err) {
    const response = readGraphErrorBody({ error: err });
    const metaRejection = response ? toPilotoErrorFromMeta({ response }) : null;
    if (!response || !metaRejection) throw err;
    log.warn("Meta rechazó la plantilla del piloto", {
      template: input.template.name,
      code: metaRejection.code,
      detail: metaRejection.detail
    });
    if (input.record.numeroCredito) await recordSendRejection({ record: input.record, response });
    throw new PilotoError({ pilotoCode: metaRejection.code, metaDetail: metaRejection.detail });
  }
}

/**
 * Manda una plantilla del piloto a un cliente y la guarda en su chat (panel del piloto): lee sus datos de BD y la manda
 * con `sendPilotoTemplateWithClient`.
 */
export async function sendPilotoTemplateToClient(input: SendPilotoTemplateInput) {
  const client = await loadClientData({ waId: input.waId });
  return sendPilotoTemplateWithClient({ ...input, client });
}

/**
 * Manda una plantilla del piloto con los datos del cliente ya resueltos (la usan el panel del piloto y el
 * "Recordatorio" de la Cartera, spec-27) y la guarda en su chat; desde la Cartera, con su crédito (spec-40). Valida y
 * arma antes de subir la imagen o enviar, para no gastar envíos con datos incompletos. Si la manda una persona, deja la
 * hora del último mensaje del equipo (spec-34; el barrido automático no, spec-50 Q2).
 */
export async function sendPilotoTemplateWithClient(input: PilotoTemplateWithClientInput) {
  const { waId, client, template } = input;
  const { bodyParams, headerText, preview } = buildPilotoTemplate({ client, template });
  const image = template.name === "prox_credito_gancho" ? await requireHookImage() : null;
  const headerImageId = image ? await uploadHookImage(image) : undefined;
  const record = {
    waId,
    text: preview,
    type: "template",
    ...(image && { mediaUrl: image.url, mimeType: image.mimeType }),
    metadata: { template: template.name, variables: bodyParams },
    numeroCredito: input.numeroCredito
  } satisfies OutgoingMessageRecordInput;

  const messageId = await sendToMeta({
    record,
    template: {
      name: template.name,
      bodyParams,
      ...(headerImageId && { headerImageId }),
      ...(headerText && { headerText })
    }
  });

  const [saved] = await Promise.all([
    saveOutgoingMessage({ ...record, ...(messageId && { messageId }) }),
    input.sentBy === "SWEEP" ? Promise.resolve() : markTeamMessage({ waId, now: new Date() })
  ]);
  return saved;
}
