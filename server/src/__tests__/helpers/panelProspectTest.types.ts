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

/** spec-45: la cita agendada del caso (su solicitud, si la tarjeta está en "Cita agendada") y su último mensaje. */
export type ScheduledVisitGivenInput = {
  prospect: ProspectLean;
  leadScheduled: boolean;
  lastUserInteractionAt: Date | null;
};

/** spec-45: lo que devuelve la escritura condicional de "Reagendar" cuando gana: la solicitud con ese día. */
export type RescheduleWinsInput = {
  visitDate: string;
};

/** spec-45: POST /api/prospects/:id/reschedule; sin `authorization` va el token válido, `null` = sin header. */
export type RescheduleRequestInput = {
  body: PanelJsonBody;
  authorization?: string | null;
};
