// Types de los números que identifican a un crédito y a su cliente (spec-56 E1c, H1): una hoja que no importa nada,
// para que cualquier archivo de types los use sin armar ciclos. Solo types (§2).

/**
 * Número de crédito del cliente (el `numeroCredito` del CSV de Créditos y de ClienteCredito), ya en solo dígitos: con
 * él se ligan el perfil del piloto, los datos de pago, la cartera, los comprobantes y las citas de renovación.
 */
export type CreditNumber = string;

/** Número de cliente (spec-56), ya en solo dígitos (`normalizeCreditNumber`, la misma regla que el de crédito). */
export type ClientNumber = string;
