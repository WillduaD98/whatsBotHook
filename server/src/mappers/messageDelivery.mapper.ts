// Transformaciones puras del error de entrega de un mensaje (spec-40): de lo que dio Meta (el webhook "failed" o el
// rechazo de Graph al enviar un recordatorio) a lo que se guarda en `Message.deliveryError`, y de ahí a lo que ve el
// panel. Sin BD ni envío.
import { MESSAGE_DELIVERY_ERROR_TEXT_MAX_LENGTH } from "../shared/limits.constants.js";
import type { MetaSendRejection, MetaSendRejectionInput } from "../types/metaSendError.types.js";
import type {
  DeliveryErrorDtoInput,
  MessageDeliveryError,
  MessageDeliveryErrorDto,
  MessageDeliveryErrorInput
} from "../types/panelMessage.types.js";
import type { TextInput } from "../types/text.types.js";
import { truncateText } from "../utils/normalize.js";

/** El texto de Meta recortado a su tope (con "…"). */
function boundedMetaText(input: TextInput): string {
  return truncateText({ text: input.text, maxLength: MESSAGE_DELIVERY_ERROR_TEXT_MAX_LENGTH });
}

/**
 * El error de entrega como se guarda: el código tal cual y el título y el detalle recortados a su tope. Un detalle
 * vacío o que no vino queda `null`.
 */
export function toMessageDeliveryError(input: MessageDeliveryErrorInput): MessageDeliveryError {
  return {
    code: input.code,
    title: boundedMetaText({ text: input.title }),
    details: input.details ? boundedMetaText({ text: input.details }) : null
  };
}

/**
 * El rechazo de Meta al enviar, leído del body de Graph: su error de entrega (el título es `error_user_title` o, si
 * no vino, `message`; spec-40, decisión del Arquitecto) y su subcódigo. `null` si el body no trae `error.code`: sin
 * código no es un rechazo que se pueda mostrar y sube como falla nuestra (500).
 */
export function toMetaSendRejection(input: MetaSendRejectionInput): MetaSendRejection | null {
  const error = input.response.error;
  if (error?.code === undefined) return null;
  return {
    deliveryError: toMessageDeliveryError({
      code: error.code,
      title: error.error_user_title ?? error.message ?? "",
      details: error.error_data?.details
    }),
    subcode: error.error_subcode ?? null
  };
}

/**
 * El error de entrega como lo ve el panel: el code y el título de Meta, sin el detalle (spec-40). `null` si el mensaje
 * no falló. Lo usan la tarjeta de la Cartera y la burbuja del chat (spec-44).
 */
export function toDeliveryErrorDto(input: DeliveryErrorDtoInput): MessageDeliveryErrorDto | null {
  const { deliveryError } = input;
  return deliveryError ? { code: deliveryError.code, title: deliveryError.title } : null;
}
