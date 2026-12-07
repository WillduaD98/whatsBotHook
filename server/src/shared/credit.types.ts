// Conceptos del crédito que comparten varios dominios (créditos, cliente, piloto, renovación, comprobantes). Solo types.

/**
 * Número de crédito del cliente (el `numeroCredito` del CSV de Créditos y de ClienteCredito): con él se ligan el
 * perfil del piloto, los datos de pago, los comprobantes y las citas de renovación. Hoy lo usa renovacion.types;
 * clienteCredito, cliente, credit y paymentProof.types lo repiten como `string` y se pasan a este type en su tarea
 * propia (deuda escrita en spec-12).
 */
export type CreditNumber = string;
