// Types de los tests de los flows de asesor y menú principal (spec-08 paso 1a.1). Solo types (CLAUDE.md §2).
import type { AsesorFlowInput } from '../../types/asesor.types.js';

/**
 * Lo que cambia por caso en la entrada de `handleAsesorFlow`. Lo que no se da sale de un mensaje de texto cualquiera
 * sin botón.
 */
export type AsesorFlowCaseInput = Partial<AsesorFlowInput>;
