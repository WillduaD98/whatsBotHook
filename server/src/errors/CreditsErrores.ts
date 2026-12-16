// Errores de la carga de créditos por CSV (spec-56 E1b): el archivo no tiene la forma exigida, hay otra carga en curso
// o las confirmaciones de "mismo cliente" vienen mal (spec-60); cada uno con su texto y su código HTTP.
// El errorHandler central los convierte en la respuesta. Sin datos de la persona en el mensaje.
import { CLIENT_NUMBER_LABEL } from "../shared/credit.constants.js";
import type { CreditsErrorCode, CreditsErrorInput } from "../types/credit.types.js";
import type { DomainErrorStatus } from "../types/domainError.types.js";
import { DomainError, INVALID_DATA_MESSAGE } from "./DomainError.js";

/**
 * Texto que ve el operador por cada error. El del formato anterior es el aprobado por WD (spec-56, "Textos de E1a
 * APROBADOS"): no dice "ya se cargó", porque la carga con el formato nuevo pudo quedar a medias. El de la carga en curso
 * es el aprobado por WD (spec-56, "WD aprueba (2026-12-15)"). El de datos inválidos es el genérico ya aprobado.
 */
const CREDITS_ERROR_MESSAGES: Readonly<Record<CreditsErrorCode, string>> = {
  FORMATO_ANTERIOR:
    `Este archivo usa el formato anterior. Para cargar créditos ahora hace falta el formato nuevo, con la columna ${CLIENT_NUMBER_LABEL}.`,
  CARGA_EN_CURSO: "Hay una carga de créditos en curso. Espera unos minutos e intenta de nuevo.",
  DATOS_INVALIDOS: INVALID_DATA_MESSAGE
};

/**
 * Código HTTP de cada error: el archivo o las confirmaciones no tienen la forma que ya se exige → 400; otra carga tiene
 * la marca (o la pasada en curso de los barridos no terminó a tiempo) → 409, se reintenta.
 */
const CREDITS_ERROR_STATUS: Readonly<Record<CreditsErrorCode, DomainErrorStatus>> = {
  FORMATO_ANTERIOR: 400,
  CARGA_EN_CURSO: 409,
  DATOS_INVALIDOS: 400
};

/** Error de la carga de créditos con mensaje seguro y su código de dominio. */
export class CreditsError extends DomainError {
  /** Qué desenlace de error fue; también viaja como `code`. */
  readonly creditsCode: CreditsErrorCode;

  constructor(input: CreditsErrorInput) {
    const { creditsCode } = input;
    super({ message: CREDITS_ERROR_MESSAGES[creditsCode], status: CREDITS_ERROR_STATUS[creditsCode], code: creditsCode });
    this.creditsCode = creditsCode;
  }
}
