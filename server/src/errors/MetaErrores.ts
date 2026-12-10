// Errores de Meta como proveedor (spec-40): Meta respondió con su body de error al mandar un recordatorio de pago. Sale
// 502 (falla del proveedor, no del panel) con el `code` de Meta y su título, que el panel muestra en la ventana. El
// errorHandler central lo convierte en la respuesta. Sin token, teléfono ni cuerpo de la petición.
import type { MetaSendErrorInput, MetaSendFailedCode } from "../types/metaSendError.types.js";
import { DomainError } from "./DomainError.js";

/** Código de dominio con que el panel reconoce el rechazo de Meta. */
const META_SEND_FAILED_CODE: MetaSendFailedCode = "META_SEND_FAILED";

/** Error al mandar: Meta no aceptó el mensaje. Lleva el `code` de Meta y su título para el panel. */
export class MetaSendError extends DomainError {
  /** El `code` del error de Meta (p. ej. 131026). */
  readonly metaCode: number;

  /** El título del error de Meta (su `error_user_title` o, si no vino, su `message`). */
  readonly metaTitle: string;

  constructor(input: MetaSendErrorInput) {
    const { metaCode, metaTitle } = input;
    // Texto aprobado por WD (spec-40, "Error al enviar").
    super({ message: `WhatsApp no aceptó el mensaje · ${metaCode}: ${metaTitle}`, status: 502, code: META_SEND_FAILED_CODE });
    this.metaCode = metaCode;
    this.metaTitle = metaTitle;
  }
}
