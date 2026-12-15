// Envío de las plantillas del piloto a un cliente desde el panel o el barrido de recordatorios (spec-50 E3): junta sus
// datos de BD, arma la plantilla, la manda por Meta y la guarda en el historial del chat (y, si Meta la rechaza desde
// la Cartera, el mensaje "failed" con su error, spec-40). El gancho lleva la imagen del nivel del cliente (spec-55 E2).
import fs from "fs/promises";
import { PilotoError } from "../errors/PilotoErrores.js";
import { toPilotoErrorFromMeta } from "../mappers/metaTemplateError.mapper.js";
import { buildPilotoTemplate, toPilotoClientData } from "../mappers/pilotoTemplate.mapper.js";
import { RENEWAL_HOOK_TEMPLATE } from "../shared/pilotoTemplates.constants.js";
import type { ClienteCreditoLookupInput } from "../types/clienteCredito.types.js";
import type { LevelImage, LoyaltyLevelNumberRefInput } from "../types/loyaltyLevel.types.js";
import type { RecordedTemplateSendInput } from "../types/metaSendError.types.js";
import type { OutgoingMessageRecordInput } from "../types/panelMessage.types.js";
import type { PilotoClientWithCredit, PilotoTemplateWithClientInput, SendPilotoTemplateInput } from "../types/piloto.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { findClienteWithCredit } from "./clienteCredito.service.js";
import { saveOutgoingMessage } from "./context.service.js";
import { findLevelImage } from "./loyaltyLevel.service.js";
import { readGraphErrorBody, recordSendRejection } from "./metaSendRejection.service.js";
import { markTeamMessage } from "./teamActivity.service.js";
import { uploadImageMedia } from "./whatsappMediaUpload.service.js";
import { sendTemplate } from "./whatsappTemplates.service.js";

const log = createLogger("piloto");

/**
 * Nombre (de Credit) + racha, nivel y límite (de ClienteCredito), con el número de su crédito. Si falta alguno, el
 * operador debe cargarlo por CSV.
 */
export async function loadPilotoClient(input: ClienteCreditoLookupInput): Promise<PilotoClientWithCredit> {
  const { cliente, credit } = await findClienteWithCredit(input);
  if (!cliente) throw new PilotoError({ pilotoCode: "CLIENTE_NO_EN_PILOTO" });
  if (!credit) throw new PilotoError({ pilotoCode: "CREDITO_NO_ENCONTRADO" });

  return { client: toPilotoClientData({ credit, cliente }), numeroCredito: credit.numeroCredito };
}

/**
 * La imagen del nivel del cliente, el encabezado de su gancho (spec-55 E2): solo la de su nivel, sin respaldo a otro
 * (WD). Sin ella el gancho no sale → 409 "Falta la imagen del nivel N…".
 */
export async function requireLevelImage(input: LoyaltyLevelNumberRefInput): Promise<LevelImage> {
  const image = await findLevelImage(input);
  if (!image) throw new PilotoError({ pilotoCode: "FALTA_IMAGEN_NIVEL", levelNumber: input.number });
  return image;
}

/**
 * Sube la imagen a Meta para este envío: Meta no documenta reusar un mismo id de media en varios envíos de plantilla,
 * así que se sube en cada uno. Si la subida falla no salió ningún mensaje → `SUBIDA_IMAGEN_FALLO` (502; en el barrido
 * se reintenta el siguiente día hábil, spec-55 E2). El detalle va al log sin datos personales.
 */
async function uploadLevelImage(input: LevelImage): Promise<string> {
  const buffer = await fs.readFile(input.path);
  try {
    const { id } = await uploadImageMedia({ buffer, filename: input.filename, mimeType: input.mimeType });
    return id;
  } catch (error: unknown) {
    log.warn("No se pudo subir la imagen de nivel a Meta", { error: toSafeErrorFields(error) });
    throw new PilotoError({ pilotoCode: "SUBIDA_IMAGEN_FALLO" });
  }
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
  const { client } = await loadPilotoClient({ waId: input.waId });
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
  const image = template.name === RENEWAL_HOOK_TEMPLATE ? await requireLevelImage({ number: client.level }) : null;
  const headerImageId = image ? await uploadLevelImage(image) : undefined;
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
