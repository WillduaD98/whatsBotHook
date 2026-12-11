// Types de "Reagendar" en la ficha del embudo (spec-45): qué se abre, la entrada del hook, su estado (con el texto del
// aviso) y las props de su ventana. Van aparte de funnel.types.ts (legado de más de 300 líneas). Solo types (§25).
import type { ApiAccessInput } from './api.types';
import type { FunnelApplicationDto, FunnelCardInput } from './funnel.types';
import type { PanelNoticeState } from './panelNotice.types';

/** Entrada de abrir "Reagendar" desde la ficha: la tarjeta y su solicitud, ya cargada. */
export type FunnelRescheduleOpenInput = FunnelCardInput & {
  application: FunnelApplicationDto;
};

/** Entrada de `useFunnelReschedule`: la sesión y qué hacer cuando el servidor ya cambió el día. */
export type FunnelRescheduleHookInput = ApiAccessInput & {
  onRescheduled: () => void;
};

/**
 * Estado de "Reagendar": lo abierto, el día elegido, si se está mandando, el texto del servidor si lo rechaza, el
 * texto del aviso (hasta que se cierra o se abre otro) y abrir, cerrar y mandar.
 */
export type FunnelRescheduleState = PanelNoticeState & {
  pending: FunnelRescheduleOpenInput | null;
  visitDate: string;
  setVisitDate: (visitDate: string) => void;
  saving: boolean;
  error: string | null;
  open: (input: FunnelRescheduleOpenInput) => void;
  close: () => void;
  submit: () => Promise<void>;
};

/** Props de la ventana "Reagendar": su estado. */
export type FunnelRescheduleDialogProps = {
  reschedule: FunnelRescheduleState;
};
