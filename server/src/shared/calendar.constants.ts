// Valores fijos del calendario único (spec-50, decisión 12 de WD): los cambios que WD hace a mano sobre los días
// inhábiles y de dónde sale cada día de la lista. Solo valores: los types viven en types/calendar.types.ts.

/** Cambio a mano sobre un día: `AGREGAR` lo vuelve inhábil; `QUITAR` vuelve hábil un festivo oficial o bancario. */
export const NON_WORKING_DAY_OVERRIDE_KINDS = ["AGREGAR", "QUITAR"] as const;

/** De dónde sale un día inhábil de la lista: festivo de ley (LFT art. 74), bancario o agregado a mano. */
export const NON_WORKING_DAY_SOURCES = ["LEY", "BANCARIO", "AGREGADO"] as const;
