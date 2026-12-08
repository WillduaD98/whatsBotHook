// Intenciones que el bot reconoce en un texto libre (spec-14 A4a): la lista única de donde sale el type `Intent`.
// La vieja intención de "humano" ya no existe: "atención personalizada" la detecta solo `isAttentionRequest`, en el
// grupo de atención de la escalera (un solo detector, §6).

/** Todas las intenciones posibles; `UNKNOWN` cuando ninguna regla coincide. */
export const INTENTS = [
  "REQUISITOS",
  "QUIERO_CREDITO",
  "PAGOS",
  "EXPLICACION",
  "HORARIOS",
  "SUCURSAL",
  "SALUDO",
  "FAQ_MENU",
  "GRACIAS",
  "MONTOS_PLAZOS",
  "SOLICITUD",
  "CONFIANZA",
  "UNKNOWN"
] as const;
