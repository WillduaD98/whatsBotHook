// Types de la pantalla "Solicitudes por confirmar" del panel (spec-12): lo que manda el servidor (de sus schemas de
// Zod), las entradas de lib/prospect.ts, el estado de los hooks y las props de las piezas. Solo types (§25).
import type { z } from 'zod';
import type {
  businessAgeSchema,
  confirmedProspectSchema,
  openDaysSchema,
  pendingProspectListSchema,
  pendingProspectSchema,
  prospectFileSchema,
  prospectFlagSchema
} from '../schemas/prospect.schema';
import type { AdminPanelProps, ApiAccessInput, ApiOutcome, ApiRejection } from './api.types';

/** Una solicitud por confirmar. */
export type PendingProspectDto = z.output<typeof pendingProspectSchema>;

/** La lista de solicitudes por confirmar y cuántas hay en total. */
export type PendingProspectListDto = z.output<typeof pendingProspectListSchema>;

/** Entrada de `listTruncatedText`: cuántas se muestran y cuántas hay. */
export type ListTruncatedInput = {
  shown: number;
  total: number;
};

/** Una foto del negocio o el comprobante. */
export type ProspectFileDto = z.output<typeof prospectFileSchema>;

/** Días que abre el negocio. */
export type OpenDays = z.output<typeof openDaysSchema>;

/** Entrada de `openDaysText`: los días que abre el negocio. */
export type OpenDaysInput = {
  openDays: OpenDays;
};

/** Antigüedad del negocio. */
export type BusinessAge = z.output<typeof businessAgeSchema>;

/** Una marca del expediente. */
export type ProspectFlag = z.output<typeof prospectFlagSchema>;

/** Respuesta de "Cita confirmada". */
export type ConfirmedProspectDto = z.output<typeof confirmedProspectSchema>;

/** Resultado de confirmar: hecho, sesión vencida, o rechazado por el servidor con su mensaje (día, 24 h, atendida). */
export type ConfirmVisitOutcome = ApiOutcome<ConfirmedProspectDto> | ApiRejection;

/** Entrada de `fetchPendingProspects`: con qué sesión se pide. */
export type PendingProspectsRequestInput = Pick<ApiAccessInput, 'authToken'>;

/** Entrada de `confirmProspectVisit`: la sesión, qué solicitud y el día de la visita (`YYYY-MM-DD`). */
export type ConfirmVisitRequestInput = PendingProspectsRequestInput & {
  id: string;
  visitDate: string;
};

/** Entrada de las cuentas con la hora: el momento actual como fecha (`new Date()`). */
export type NowDateInput = {
  now: Date;
};

/** Entrada de `remainingWindowMs`: el último mensaje del prospecto (ISO, si se sabe) y el momento actual. */
export type RemainingWindowInput = NowDateInput & {
  lastUserInteractionAt: string | null;
};

/** Entrada de `formatRemaining`: milisegundos que quedan (mayores que cero). */
export type RemainingMsInput = {
  remainingMs: number;
};

/** Entrada de las etiquetas: la solicitud. */
export type PendingProspectInput = {
  prospect: PendingProspectDto;
};

/** Entrada de `flagsLabel`: las marcas de la solicitud (de esta pantalla o de la ficha del embudo, spec-31). */
export type FlagsLabelInput = {
  prospect: Pick<PendingProspectDto, 'flags'>;
};

/** Lo que entrega `usePendingProspects`: la lista, cuántas hay en total, si carga, su error y volver a pedirla. */
export type PendingProspectsState = {
  items: PendingProspectDto[];
  total: number;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

/** Entrada de `useVisitConfirmation`: la sesión, la solicitud y qué hacer al confirmarse (recargar la lista). */
export type VisitConfirmationInput = ApiAccessInput & {
  prospectId: string;
  onConfirmed: () => Promise<void>;
};

/** Lo que entrega `useVisitConfirmation`: el día elegido, mandarlo, si se está mandando y el error del servidor. */
export type VisitConfirmationState = {
  visitDate: string;
  setVisitDate: (visitDate: string) => void;
  confirm: () => Promise<void>;
  sending: boolean;
  error: string | null;
};

/** Props de la tarjeta de una solicitud: la solicitud, la sesión, la hora actual y recargar la lista. */
export type PendingProspectCardProps = Pick<AdminPanelProps, 'authToken' | 'onUnauthorized'> & {
  prospect: PendingProspectDto;
  now: Date;
  onConfirmed: () => Promise<void>;
};

/** Props de los archivos de una solicitud (de esta pantalla o de la ficha del embudo, spec-31): solo sus archivos. */
export type ProspectFilesProps = Pick<PendingProspectCardProps, 'authToken' | 'onUnauthorized'> & {
  prospect: Pick<PendingProspectDto, 'businessPhotos' | 'addressProof'>;
};

/** Props de un archivo (miniatura o enlace al PDF). */
export type ProspectFileProps = Pick<PendingProspectCardProps, 'authToken' | 'onUnauthorized'> & {
  file: ProspectFileDto;
  label: string;
};

/** Props de los datos de la solicitud. */
export type ProspectDetailsProps = Pick<PendingProspectCardProps, 'prospect'>;

/**
 * Props de "Cita confirmada" (de esta pantalla o de la ficha del embudo, spec-31): la solicitud (su id y su último
 * mensaje, para el tiempo que queda), la sesión, la hora actual y qué hacer al confirmarse.
 */
export type ConfirmVisitFormProps = Omit<PendingProspectCardProps, 'prospect'> & {
  prospect: Pick<PendingProspectDto, 'id' | 'lastUserInteractionAt'>;
};

/** Props de la lista de solicitudes. */
export type PendingProspectListProps = Pick<PendingProspectCardProps, 'authToken' | 'onUnauthorized' | 'now'> & {
  list: PendingProspectsState;
};
