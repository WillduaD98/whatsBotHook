// Valores permitidos del perfil de crédito del cliente (piloto de renovación). Única fuente: los enum del schema
// ClienteCredito se toman de aquí, sus types (`PlazoSemanas`, `NivelConfianza`) se derivan en
// types/clienteCredito.types.ts y sus revisiones (`isPlazoSemanas`, `isNivelConfianza`) viven en
// mappers/clienteCredito.mapper.ts (spec-15: ningún type en shared/).

/** Plazos (en semanas) que se le pueden autorizar a un cliente; cada cliente tiene un subconjunto de estos. */
export const PLAZOS_SEMANAS = [4, 8, 12, 16] as const;

/** Niveles de confianza: 1 Arranque → 2 Constante → 3 Confianza → 4 Socio (el 3 es la meta que se promete). */
export const NIVELES_CONFIANZA = [1, 2, 3, 4] as const;

/** Tasa real del método flat: 2.5% semanal = 10% por cada 4 semanas. */
export const TASA_SEMANAL_DEFAULT = 0.025;
