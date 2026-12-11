// Preparación compartida de los tests que pasan por `requireAuth` (spec-49): el middleware lee la fecha "sesiones válidas
// desde" de PanelSessionPolicy. Sin Mongo en los tests, la BD falsa de helpers/panelSessionPolicyStore.ts; cada caso
// arranca sin "Cerrar todas las sesiones" (ningún token válido se rechaza por fecha). Va en los proyectos con rutas del
// panel y en "unit" (los harnesses de rutas de panel, cartera y comprobantes corren ahí). Solo afecta a quien importa
// el modelo.
import { beforeEach, vi } from 'vitest';
import { resetPanelSessionPolicies } from '../helpers/panelSessionPolicyStore.js';

vi.mock('../../models/PanelSessionPolicy.js', async () => (await import('../helpers/panelSessionPolicyStore.js')).fakePanelSessionPolicyModule);

beforeEach(() => {
  resetPanelSessionPolicies();
});
