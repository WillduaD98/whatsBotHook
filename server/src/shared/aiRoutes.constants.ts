// Listas cerradas de destinos de la IA de "no te entendí" (spec-23, aprobadas por WD el 2026-12-08). Solo valores:
// de aquí derivan los types de types/aiRouter.types.ts; las guías y el mapa a intenciones están en
// shared/aiRouter.constants.ts.

/** Los 12 destinos que la IA puede elegir; `NO_SE` = el "no te entendí" de siempre. */
export const AI_ROUTES = [
  "QUIERO_CREDITO",
  "REQUISITOS",
  "MONTOS_PLAZOS",
  "COMO_FUNCIONA",
  "CONFIANZA",
  "HORARIOS",
  "SUCURSAL",
  "DATOS_PAGO",
  "YA_PAGUE",
  "ATENCION",
  "SALUDO",
  "NO_SE"
] as const;

/** Destinos que solo contestan con el texto informativo de una intención que ya existe. */
export const AI_INFO_ROUTES = ["REQUISITOS", "MONTOS_PLAZOS", "COMO_FUNCIONA", "CONFIANZA", "HORARIOS", "SUCURSAL"] as const;
