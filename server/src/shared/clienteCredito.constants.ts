// Valores permitidos del perfil de crédito del cliente (piloto de renovación). Única fuente: el enum de plazos del
// schema ClienteCredito se toma de aquí, su type (`PlazoSemanas`) se deriva en types/clienteCredito.types.ts y su
// revisión (`isPlazoSemanas`) vive en mappers/clienteCredito.mapper.ts (spec-15: ningún type en shared/). El nivel ya no
// es una lista fija: es el catálogo de niveles (spec-55 E1, `isLoyaltyLevelNumber`).

/** Plazos (en semanas) que se le pueden autorizar a un cliente; cada cliente tiene un subconjunto de estos. */
export const PLAZOS_SEMANAS = [4, 8, 12, 16] as const;

/** Tasa real del método flat: 2.5% semanal = 10% por cada 4 semanas. */
export const TASA_SEMANAL_DEFAULT = 0.025;
