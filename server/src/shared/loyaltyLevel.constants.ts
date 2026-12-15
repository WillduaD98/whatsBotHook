// Valores del catálogo de niveles del cliente (spec-55 E1): el nivel más bajo que existe (regla de negocio, no un
// límite) y los niveles con los que arranca un catálogo vacío (aprobados por WD). Sin types (spec-15): sus types viven
// en types/loyaltyLevel.types.ts.

/** El nivel más bajo: todo cliente empieza en 1 y cada renovación sube uno (sin tope de negocio). */
export const MIN_LOYALTY_LEVEL = 1;

/**
 * Niveles que se siembran al arrancar solo si el catálogo está vacío (WD, spec-55 E1). Todos se pueden editar o borrar
 * en el panel y empiezan sin imagen. La recompensa es una nota para el equipo; vacía = sin recompensa.
 */
export const LOYALTY_LEVEL_SEED = [
  { number: 1, name: "Arranque", reward: "" },
  { number: 2, name: "Constante", reward: "desbloquea plazos" },
  { number: 3, name: "Confianza", reward: "aumento pequeño de monto" },
  { number: 4, name: "Socio", reward: "" }
] as const;

/** Carpeta de las imágenes de los niveles dentro de uploads/ (junto a la del gancho; se sirve como la del gancho). */
export const LOYALTY_LEVEL_IMAGE_SUBDIR = "piloto/niveles";
