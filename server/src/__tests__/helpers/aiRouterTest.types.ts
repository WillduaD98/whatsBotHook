// Types de los tests del router de IA (spec-23). Solo types (CLAUDE.md §2).
import type { AiRouterConfig } from '../../types/aiRouter.types.js';

/** La configuración de la IA que ve el service en cada caso (`null` = sin llave, apagada). */
export type AiRouterEnvFixture = {
  aiRouter: AiRouterConfig | null;
};
