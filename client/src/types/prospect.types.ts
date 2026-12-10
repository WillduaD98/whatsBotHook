// Types de una solicitud en el panel (spec-12; desde spec-36 se ve y se confirma en la ficha del embudo): lo que manda
// el servidor (de sus schemas de Zod), las entradas de lib/prospect.ts, el estado de "Cita confirmada" y las props de
// sus piezas (archivos y formulario). Solo types (§25).
import type { z } from 'zod';
import type {
  businessAgeSchema,
  confirmedProspectSchema,
  openDaysSchema,
  prospectApplicationFieldsSchema,
  prospectFileSchema,
  prospectFlagSchema
} from '../schemas/prospect.schema';
import type { AdminPanelProps, ApiAccessInput, ApiOutcome, ApiRejection } from './api.types';

/** Los campos de una solicitud que muestra la ficha del embudo (spec-31). */
export type ProspectApplicationFieldsDto = z.output<typeof prospectApplicationFieldsSchema>;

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

/** Entrada de `confirmProspectVisit`: la sesión, qué solicitud y el día de la visita (`YYYY-MM-DD`). */
export type ConfirmVisitRequestInput = Pick<ApiAccessInput, 'authToken'> & {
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

/** Entrada de `flagsLabel`: las marcas de la solicitud (de la ficha del embudo, spec-31). */
export type FlagsLabelInput = {
  prospect: Pick<ProspectApplicationFieldsDto, 'flags'>;
};

/** Entrada de `useVisitConfirmation`: la sesión, la solicitud y qué hacer al confirmarse (recargar tablero y ficha). */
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

/** La sesión del panel que piden las piezas de la solicitud (para pedir sus archivos y confirmar). */
export type ProspectSessionProps = Pick<AdminPanelProps, 'authToken' | 'onUnauthorized'>;

/** Props de los archivos de una solicitud (en la ficha del embudo, spec-31): solo sus archivos. */
export type ProspectFilesProps = ProspectSessionProps & {
  prospect: Pick<ProspectApplicationFieldsDto, 'businessPhotos' | 'addressProof'>;
};

/** Props de un archivo (miniatura o enlace al PDF). */
export type ProspectFileProps = ProspectSessionProps & {
  file: ProspectFileDto;
  label: string;
};

/**
 * Props de "Cita confirmada" (en la ventana "Confirmar cita" del embudo, spec-31): la solicitud (su id y su último
 * mensaje, para el tiempo que queda), la sesión, la hora actual y qué hacer al confirmarse.
 */
export type ConfirmVisitFormProps = ProspectSessionProps & {
  prospect: Pick<ProspectApplicationFieldsDto, 'id' | 'lastUserInteractionAt'>;
  now: Date;
  onConfirmed: () => Promise<void>;
};
