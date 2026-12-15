// Formas del piloto: envío de sus plantillas desde el panel, reconocimiento de sus botones y flujos de pago.
import type { z } from "zod";
import type { metaErrorResponseSchema } from "../schemas/metaErrorResponse.schema.js";
import type { HOOK_IMAGE_FORMATS, PILOTO_PAYMENT_BUTTONS, PILOTO_TEMPLATES } from "../shared/pilotoTemplates.constants.js";
import type { ConversationStage } from "./conversation.types.js";
import type { CreditNumber } from "./creditNumber.types.js";
import type { InvalidDataCode } from "./domainError.types.js";
import type { IncomingMessageContext } from "./incomingMessage.types.js";
import type { ConversationSlots } from "./slots.types.js";
import type { BusinessPhoneNumberId, IncomingContent, TemplateSender, WaId } from "./whatsapp.types.js";

/** Nombre de una plantilla del piloto, tal como está dada de alta en Meta (`PILOTO_TEMPLATES`). */
export type PilotoTemplateName = (typeof PILOTO_TEMPLATES)[number];

/** Botón de pago de la plantilla due_date_action, por su clave (`YA_PAGUE`, `DATOS_PAGO`, `AYUDA`). */
export type PilotoPaymentButton = keyof typeof PILOTO_PAYMENT_BUTTONS;

/** Formato aceptado de la imagen de nivel, el encabezado del gancho (una llave de `HOOK_IMAGE_FORMATS`: JPG o PNG). */
export type HookImageMimeType = keyof typeof HOOK_IMAGE_FORMATS;

/** Código de cada error del piloto (texto y código HTTP en errors/PilotoErrores.ts). */
export type PilotoErrorCode =
  | InvalidDataCode
  | "PLANTILLA_INVALIDA"
  | "CLIENTE_NO_EN_PILOTO"
  | "CREDITO_NO_ENCONTRADO"
  | "MONTO_INVALIDO"
  | "FALTA_FECHA"
  | "FALTA_BENEFICIO"
  | "BENEFICIO_INVALIDO"
  | "RENOVACION_NO_AUTORIZADA"
  | "FALTA_IMAGEN_NIVEL"
  | "SUBIDA_IMAGEN_FALLO"
  | "STATUS_CITA_INVALIDO"
  | "CITA_NO_ENCONTRADA"
  | "CREDITO_SIN_LIQUIDAR"
  | "SIN_PERFIL_PILOTO"
  | "DIA_PASADO"
  | "MISMO_DIA"
  | "CITA_YA_CAMBIO"
  | "CITA_CERRADA"
  | "NUMERO_CREDITO_INVALIDO"
  | "NUMERO_CREDITO_EXISTE"
  | "DESEMBOLSO_FIN_DE_SEMANA"
  | "PLAZO_NO_PERMITIDO"
  | "MONTO_FUERA_DE_LIMITE"
  | "NIVEL_DUPLICADO"
  | "NIVEL_EN_USO"
  | "NIVEL_NO_ENCONTRADO"
  | "META_VARIABLES_NO_COINCIDEN"
  | "META_PLANTILLA_NO_EXISTE"
  | "META_TEXTO_MUY_LARGO"
  | "META_PLANTILLA_PAUSADA"
  | "META_RECHAZO";

/**
 * Entrada de `PilotoError`: qué desenlace de error fue y, si Meta rechazó la plantilla, lo que respondió Meta (código y
 * descripción) para mostrárselo al operador.
 */
export type PilotoErrorInput = {
  pilotoCode: PilotoErrorCode;
  metaDetail?: string | undefined;
  /** El nivel del que se habla (spec-55): llena el `{N}` del texto ("Ya existe el nivel 3.", "Falta la imagen del nivel 3…"). */
  levelNumber?: number | undefined;
};

/** Body de error de Graph ya validado con `metaErrorResponseSchema` (schemas/metaErrorResponse.schema.ts). */
export type MetaErrorResponseBody = z.output<typeof metaErrorResponseSchema>;

/**
 * Entrada de `toPilotoErrorFromMeta`: lo que respondió Meta al rechazar el envío, ya validado (`undefined` si no hubo
 * respuesta).
 */
export type MetaTemplateErrorInput = {
  response: MetaErrorResponseBody | undefined;
};

/** Entrada de `parsePilotoTemplateName`: el nombre de plantilla tal como lo mandó el panel (sin recortar). */
export type PilotoTemplateNameInput = {
  rawName: string;
};

/**
 * Entrada del armado de una plantilla del piloto (`buildPilotoTemplate` y el armado de cada plantilla): los datos del
 * cliente en BD y lo que capturó el operador.
 */
export type PilotoTemplateBuildInput = {
  client: PilotoClientData;
  template: PilotoTemplateInput;
};

/** Monto del pago (ya validado, mayor que 0) y fecha de vencimiento (sin espacios a los lados) de las plantillas de pago. */
export type PilotoAmountAndDueDate = {
  amount: number;
  dueDate: string;
};

/**
 * Lo que captura el operador en el panel (no está en BD): qué plantilla, el monto y la fecha de vencimiento de las
 * plantillas de pago y el beneficio de faltan_dos_dias_pago_racha (textos tal cual; cada plantilla valida los suyos).
 */
export type PilotoTemplateInput = {
  name: PilotoTemplateName;
  amount?: string;
  dueDate?: string;
  benefit?: string;
};

/**
 * Datos del cliente para armar las plantillas del piloto, leídos de BD: el nombre completo de Credit
 * ("PATERNO MATERNO NOMBRE(S)") y la racha, el nivel y el límite de ClienteCredito.
 */
export type PilotoClientData = {
  name: string;
  streak: number;
  level: number;
  limit: number;
};

/** Los datos del piloto de un cliente y el número de su crédito activo (`loadPilotoClient`, spec-55 E2). */
export type PilotoClientWithCredit = {
  client: PilotoClientData;
  numeroCredito: CreditNumber;
};

/**
 * Entrada de `buildStreakExplanation` (y de su cierre): la racha actual del cliente según su perfil del piloto, o
 * `null` si no tiene perfil (el cierre va sin la línea de la racha).
 */
export type StreakExplanationInput = {
  streak: PilotoClientData["streak"] | null;
};

/**
 * Rechazo de Meta ya traducido: qué error del piloto es y el detalle de Meta (`#<código> <descripción>`) para
 * mostrarlo en el panel.
 */
export type PilotoMetaRejection = {
  code: PilotoErrorCode;
  detail: string;
};

/**
 * Plantilla del piloto lista para enviar: parámetros del body en el orden de Meta, el {{1}} del encabezado si lo lleva
 * y el texto que se guarda en el historial para el panel.
 */
export type BuiltPilotoTemplate = {
  bodyParams: string[];
  headerText?: string;
  preview: string;
};

/** La imagen de nivel que subió el panel ya revisada (`toUploadedImage`): sus bytes y su formato JPG/PNG. */
export type UploadedImage = {
  buffer: Buffer;
  mimeType: HookImageMimeType;
};

/** Entrada de `toUploadedImage`: el archivo que dejó multer (o nada, si no vino). */
export type UploadedImageInput = {
  file: Pick<Express.Multer.File, "mimetype" | "buffer"> | undefined;
};

/**
 * Clave candidata a botón de pago del piloto (`YA_PAGUE`, `DATOS_PAGO`, `AYUDA`), envuelta para poder
 * estrecharla con un type guard sobre el objeto.
 */
export type PilotoPaymentButtonKeyInput = {
  key: string;
};

/** Clave ya reconocida como botón de pago del piloto (lo que deja pasar `isPilotoPaymentButtonKey`). */
export type PilotoPaymentButtonKey = {
  key: PilotoPaymentButton;
};

/**
 * Botón de plantilla a reconocer por su texto: tipo de Meta y texto del botón tocado (el título, o el id si no hay
 * título). Base de las demás entradas de reconocimiento de botones.
 */
export type PlantillaBotonInput = Pick<IncomingContent, "type"> & {
  buttonText: string | undefined;
};

/** Mensaje entrante a reconocer como botón de pago del piloto: el botón de plantilla más el id (si es del bot). */
export type PilotoPaymentButtonMessageInput = PlantillaBotonInput & Pick<IncomingContent, "interactiveBtnId">;

/**
 * Entrada de `handlePilotoPaymentButton`: el botón de pago tocado, en qué stage estaba la conversación (para no
 * abrir un segundo comprobante si ya hay uno en revisión) y sus slots actuales.
 */
export type PilotoPaymentButtonInput = {
  waId: WaId;
  button: PilotoPaymentButton;
  stage: ConversationStage;
  slots: ConversationSlots | undefined;
  senderPhoneNumberId?: BusinessPhoneNumberId | undefined;
};

/** Entrada de `receiveLinkedReceipt`: la foto/PDF ya descargada, el stage actual y los slots de la conversación. */
export type LinkedReceiptInput = {
  waId: WaId;
  stage: ConversationStage;
  type: IncomingContent["type"];
  /** Ruta de la foto/PDF ya guardada en el server (aquí siempre existe). */
  mediaUrl: NonNullable<IncomingMessageContext["mediaUrl"]>;
  mimeType: IncomingContent["mimeType"];
  slots: ConversationSlots | undefined;
  senderPhoneNumberId?: BusinessPhoneNumberId | undefined;
};

/** Entrada de `sendPilotoTemplateToClient`: el cliente y lo que capturó el operador en el panel. */
export type SendPilotoTemplateInput = {
  waId: WaId;
  template: PilotoTemplateInput;
};

/**
 * Entrada de `sendPilotoTemplateWithClient`: el cliente, sus datos del piloto ya resueltos y la plantilla con lo suyo.
 * Desde la Cartera lleva el crédito (spec-40); desde el panel del piloto, no.
 */
export type PilotoTemplateWithClientInput = SendPilotoTemplateInput & {
  client: PilotoClientData;
  numeroCredito?: CreditNumber | undefined;
  /** Quién la manda; sin él, una persona del panel (spec-50 E3: el barrido no deja la hora del equipo). */
  sentBy?: TemplateSender | undefined;
};

/**
 * Entrada de `toSendPilotoTemplateInput`: el `waId` de la ruta y el body tal como lo manda el panel (frontera: se
 * valida con Zod, `schemas/pilotoTemplate.schema.ts`).
 */
export type PilotoTemplateRequestInput = {
  waId: unknown;
  body: unknown;
};

/** Entrada de `isAutomaticReceipt`: lo necesario para decidir si una foto/PDF entrante se toma como comprobante. */
export type AutomaticReceiptInput = {
  type: IncomingContent["type"];
  mediaUrl: IncomingMessageContext["mediaUrl"];
  stage: ConversationStage;
  /** Stage `CLIENTE:comprobante_pendiente` (se pasa para que el mapper no dependa del flujo de cliente). */
  pendingReceiptStage: ConversationStage;
};
