// Types de los tests de las rutas del panel "Solicitudes por confirmar" (spec-12, proyecto vitest "panelProspectos").
// Solo types (§2); se derivan de los módulos y types reales sin repetir su forma.
import type * as ContextService from '../../services/context.service.js';
import type * as WhatsappService from '../../services/whatsappMessage.service.js';
import type { ProspectLean } from '../../types/prospect.types.js';
import type { PanelJsonBody } from './panelRoutes.types.js';

/** Módulo real de services/whatsappMessage.service.ts (el setup reemplaza solo `sendText`). */
export type WhatsappServiceModule = typeof WhatsappService;

/** Módulo real de services/context.service.ts (el setup reemplaza solo `saveOutgoingMessage`). */
export type ContextServiceModule = typeof ContextService;

/** Entrada de `confirmRequest`: el id de la solicitud en la ruta y el body que manda el panel. */
export type ConfirmRequestInput = {
  id: string;
  body: PanelJsonBody;
};

/** Entrada de `givenConfirmable`: la solicitud que encuentra la BD y la hora de su último mensaje (`null` = ninguno). */
export type GivenConfirmableInput = {
  prospect: ProspectLean;
  lastUserInteractionAt: Date | null;
};
