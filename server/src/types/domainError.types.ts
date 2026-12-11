// Types de la base de errores de dominio (errors/DomainError.ts), que usan todos los dominios con errores propios
// (cobertura, media, piloto, panel de prospectos, embudo). Solo types (§2).

/**
 * Códigos HTTP que puede tener un error de dominio. 4xx: culpa de quien llama. Único 5xx: 502, cuando un proveedor
 * (Meta) falló y ya se dejó todo como estaba, para decirle al panel algo útil (spec-12, aprobado por WD 2026-12-05:
 * "Opcion A"). 429: se llegó a un tope de intentos (spec-48). Las demás fallas nuestras no son de dominio: salen 500
 * genérico.
 */
export type DomainErrorStatus = 400 | 403 | 404 | 409 | 429 | 502;

/**
 * Código de "datos inválidos" (el body o la petición no tienen la forma esperada), común a los errores de cobertura,
 * del panel de prospectos y del piloto. Su valor vive en `INVALID_DATA_CODE` (errors/DomainError.ts).
 */
export type InvalidDataCode = "DATOS_INVALIDOS";

/** Entrada de `DomainError`: el mensaje seguro que ve quien llama, su código HTTP y el código de dominio. */
export type DomainErrorInput = {
  message: string;
  status: DomainErrorStatus;
  code: string;
};
