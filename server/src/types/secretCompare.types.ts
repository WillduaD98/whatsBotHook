// Types de la comparación de secretos en tiempo constante (utils/secretCompare.ts), que usan la firma del webhook
// (middleware) y la verificación del GET de Meta (mapper). Solo types (§2).

/** Entrada de `timingSafeEqualText`: el valor recibido y el esperado (p. ej. un token o una firma). */
export type SecretCompareInput = {
  received: string;
  expected: string;
};
