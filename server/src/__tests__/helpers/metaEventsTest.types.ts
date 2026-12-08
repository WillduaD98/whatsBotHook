// Types de los tests de los eventos del Embudo a Meta (spec-17 C1). Solo types (CLAUDE.md §2).
import type { MetaEventsConfig } from '../../types/env.types.js';

/** La configuración de los eventos a Meta que ve el código bajo prueba en cada caso (`null` = apagado). */
export type MetaEventsEnvFixture = {
  metaEvents: MetaEventsConfig | null;
  GRAPH_VERSION: string;
};
