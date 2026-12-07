// Types de la comparación de secretos en tiempo constante (utils/secretCompare.ts). La usan la firma del webhook
// (middleware) y la verificación del GET de Meta (mapper), por eso viven en `shared/` (§2). Solo types.

/** Entrada de `timingSafeEqualText`: el valor recibido y el esperado (p. ej. un token o una firma). */
export type SecretCompareInput = {
  received: string;
  expected: string;
};
