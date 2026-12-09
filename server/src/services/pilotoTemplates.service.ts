// Envío de las plantillas del piloto a un cliente desde el panel: junta sus datos de BD, arma la
// plantilla, la manda por Meta y la guarda en el historial del chat.
import axios from "axios";
import fs from "fs/promises";
import { PilotoError } from "../errors/PilotoErrores.js";
import { toPilotoErrorFromMeta } from "../mappers/metaTemplateError.mapper.js";
import { buildPilotoTemplate } from "../mappers/pilotoTemplate.mapper.js";
import { metaErrorResponseSchema } from "../schemas/metaErrorResponse.schema.js";
import type { ClienteCreditoLookupInput } from "../types/clienteCredito.types.js";
import type { UnknownValueInput } from "../types/unknownReaders.types.js";
import type {
  HookImage,
  MetaTemplateSendInput,
  PilotoClientData,
  PilotoMetaRejection,
  PilotoTemplateWithClientInput,
  SendPilotoTemplateInput
} from "../types/piloto.types.js";
import { createLogger } from "../utils/logger.js";
import { toSchemaIssueFields } from "../utils/schemaIssues.js";
import { findClienteWithCredit } from "./clienteCredito.service.js";
import { saveOutgoingMessage } from "./context.service.js";
import { findHookImage } from "./ganchoImagen.service.js";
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
 * El rechazo de Meta dentro del error del envío, o `null` si no lo hay: no es un error de axios, no hubo respuesta
 * (red, timeout) o el body no tiene la forma de un error de Graph. El body se valida con Zod (§17); si no cumple, se
 * deja rastro en el log solo con el código y la ruta de cada problema (sin el body: puede traer datos del cliente).
 */
function readMetaRejection(input: UnknownValueInput): PilotoMetaRejection | null {
  if (!axios.isAxiosError<unknown>(input.value)) return null;
  const body = input.value.response?.data;
  if (body === undefined) return null;
  const parsed = metaErrorResponseSchema.safeParse(body);
  if (!parsed.success) {
    log.warn("Meta respondió un error con forma desconocida", { issues: toSchemaIssueFields({ error: parsed.error }) });
    return null;
  }
  return toPilotoErrorFromMeta({ response: parsed.data });
}

/**
 * Si Meta rechaza la plantilla, el operador ve el motivo en el panel (PilotoError) y queda en el log (el logger
 * redacta teléfonos); sin respuesta de Meta, o con un body que no se reconoce, el error sube tal cual (500).
 */
async function sendToMeta(input: MetaTemplateSendInput) {
  try {
    return await sendTemplate({ to: input.waId, template: input.template });
  } catch (err) {
    const metaRejection = readMetaRejection({ value: err });
    if (!metaRejection) throw err;
    log.warn("Meta rechazó la plantilla del piloto", {
      template: input.template.name,
      code: metaRejection.code,
      detail: metaRejection.detail
    });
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
 * "Recordatorio" de la Cartera, spec-27) y la guarda en su chat. Valida y arma antes de subir la imagen o enviar,
 * para no gastar envíos con datos incompletos. Deja la hora del último mensaje del equipo (spec-34).
 */
export async function sendPilotoTemplateWithClient(input: PilotoTemplateWithClientInput) {
  const { waId, client, template } = input;
  const { bodyParams, headerText, preview } = buildPilotoTemplate({ client, template });
  const image = template.name === "prox_credito_gancho" ? await requireHookImage() : null;
  const headerImageId = image ? await uploadHookImage(image) : undefined;

  const messageId = await sendToMeta({
    waId,
    template: {
      name: template.name,
      bodyParams,
      ...(headerImageId && { headerImageId }),
      ...(headerText && { headerText })
    }
  });

  const [saved] = await Promise.all([
    saveOutgoingMessage({
      waId,
      text: preview,
      type: "template",
      ...(messageId && { messageId }),
      ...(image && { mediaUrl: image.url, mimeType: image.mimeType }),
      metadata: { template: template.name, variables: bodyParams }
    }),
    markTeamMessage({ waId, now: new Date() })
  ]);
  return saved;
}
