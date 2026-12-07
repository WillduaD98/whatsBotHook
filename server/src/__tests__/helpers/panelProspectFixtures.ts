// Datos compartidos por los tests de las rutas del panel "Solicitudes por confirmar" (spec-12, proyecto vitest
// "panelProspectos"): la solicitud de las semillas, el "ahora" de los casos, la ventana de 24 h, el texto literal de
// C2 y la confirmación que devuelve la escritura condicional cuando gana.
import type { ProspectLean } from '../../types/prospect.types.js';
import { PANEL_USER } from './panelProspectHarness.js';
import { VISIT_CONFIRMED } from './prospectSeeds.js';
import type { ConfirmedAsInput } from './prospectTest.types.js';

/** Id de la solicitud por confirmar de las semillas (AWAITING_VISIT). */
export const PROSPECT_ID = '64b7f0c2a1b2c3d4e5f63001';
/** Viernes 4 de diciembre de 2026, 12:00 en México. */
export const NOW_FRIDAY_NOON_MX = '2026-12-04T18:00:00.000Z';
/** Su último mensaje fue 23:59:59 antes de NOW_FRIDAY_NOON_MX: todavía hay ventana. */
export const LAST_MESSAGE_ALMOST_24H = new Date('2026-12-03T18:00:01.000Z');
/** C2 para el jueves 10 de diciembre de 2026 (spec-12, texto aprobado). */
export const C2_THURSDAY_10_DEC = '✅ Tu visita está confirmada para el *jueves 10 de diciembre*. Te visitaremos en tu negocio ese día.';

/** La confirmación que devuelve la escritura condicional cuando gana (lo que la app guarda al confirmar). */
export function confirmedAs(input: ConfirmedAsInput): ProspectLean {
  return { ...VISIT_CONFIRMED, visitDate: input.visitDate, confirmedBy: PANEL_USER, confirmedAt: new Date(NOW_FRIDAY_NOON_MX) };
}
