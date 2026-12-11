// Errores de la Cartera (spec-18 B1): culpa de quien llama, con su texto y su código HTTP. El errorHandler central los
// convierte en la respuesta. Sin datos de la persona en el mensaje.
import type { DomainErrorStatus } from "../types/domainError.types.js";
import type { PortfolioErrorCode, PortfolioErrorInput } from "../types/portfolio.types.js";
import { DomainError, INVALID_DATA_CODE, INVALID_DATA_MESSAGE, INVALID_DATA_STATUS } from "./DomainError.js";

/** Texto de cada error. Datos inválidos es el genérico de DomainError; los demás, pendientes de que WD los vea. */
const PORTFOLIO_ERROR_MESSAGES: Readonly<Record<PortfolioErrorCode, string>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_MESSAGE,
  CARTERA_NO_ENCONTRADA: "Este crédito no tiene fecha de pago cargada. Súbela en el CSV de créditos.",
  PAGO_YA_CAMBIO: "Alguien más ya cambió este pago. Recarga la cartera.",
  SIN_TELEFONO: "Este crédito no tiene teléfono en el CSV; no se puede mandar el recordatorio.",
  RECORDATORIO_AUN_NO: "Aún no toca: se puede mandar desde 2 días antes",
  SIN_DATOS_PILOTO: "No se puede mandar: a este cliente le falta nivel y límite. Cárgalos en el CSV de Créditos",
  SIN_MONTO_POR_COBRAR: "Este pago ya no tiene monto por cobrar; revisa la Cartera",
  CREDITO_NO_ENCONTRADO: "Este crédito ya no está activo. Recarga la cartera.",
  TELEFONO_INVALIDO: "Escribe el teléfono con 52 + 10 dígitos.",
  TELEFONO_EN_USO: "Ese teléfono ya está ligado a otro crédito activo.",
  CREDITO_LIQUIDADO: "Este crédito ya está liquidado.",
  DIA_PASADO: "Solo puedes cambiar días de hoy en adelante.",
  DIA_INHABIL: "Hoy no es día hábil: no se mandan recordatorios.",
  RECORDATORIO_YA_ENVIADO: "Este recordatorio ya se mandó hoy.",
  RECORDATORIO_SALIENDO: "Este recordatorio se está mandando en este momento."
};

/**
 * Código HTTP de cada error: forma inválida o un teléfono que no es 52 + 10 dígitos
 * (spec-41) o un día inhábil de antes de hoy (spec-50, texto aprobado por WD) → 400; sin cartera o sin crédito
 * activo → 404; el pago cambió, sin teléfono, aún no toca, faltan datos del piloto, no hay monto por cobrar
 * (spec-27), el teléfono ya es de otro crédito (spec-41), el crédito ya está liquidado (spec-42) o hoy no es día
 * hábil (spec-50 E2, texto aprobado por WD) o ese recordatorio ya salió hoy o se está mandando (spec-50 E3 R1, textos
 * aprobados por WD) → 409.
 */
const PORTFOLIO_ERROR_STATUS: Readonly<Record<PortfolioErrorCode, DomainErrorStatus>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_STATUS,
  CARTERA_NO_ENCONTRADA: 404,
  PAGO_YA_CAMBIO: 409,
  SIN_TELEFONO: 409,
  RECORDATORIO_AUN_NO: 409,
  SIN_DATOS_PILOTO: 409,
  SIN_MONTO_POR_COBRAR: 409,
  CREDITO_NO_ENCONTRADO: 404,
  TELEFONO_INVALIDO: 400,
  TELEFONO_EN_USO: 409,
  CREDITO_LIQUIDADO: 409,
  DIA_PASADO: 400,
  DIA_INHABIL: 409,
  RECORDATORIO_YA_ENVIADO: 409,
  RECORDATORIO_SALIENDO: 409
};

/** Error de la Cartera: mensaje seguro y su código de dominio. */
export class PortfolioError extends DomainError {
  /** Qué desenlace de error fue; también viaja como `code`. */
  readonly portfolioCode: PortfolioErrorCode;

  constructor(input: PortfolioErrorInput) {
    const { portfolioCode } = input;
    super({ message: PORTFOLIO_ERROR_MESSAGES[portfolioCode], status: PORTFOLIO_ERROR_STATUS[portfolioCode], code: portfolioCode });
    this.portfolioCode = portfolioCode;
  }
}
