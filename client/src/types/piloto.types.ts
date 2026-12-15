// Types del piloto en el panel: las plantillas que el asesor manda desde el chat (ventana "🔥 Piloto") y la pantalla
// 🔥 Piloto (citas de renovación; los niveles viven en loyaltyLevel.types.ts). Solo types (§25); sus listas viven en
// client/src/lib/.
import type { z } from 'zod';
import type { CITA_STATUS_OPTIONS, RENOVACION_CITA_STATUS } from '../lib/citaStatus';
import type { PILOTO_TEMPLATES } from '../lib/pilotoTemplates';
import type { RENEWAL_TERM_WEEKS } from '../lib/renewalCapture';
import type {
  renewalQuoteSchema,
  renovacionCitaDtoSchema,
  renovacionCitaListSchema,
  renovacionCitaWithNoticeSchema
} from '../schemas/piloto.schema';
import type { ApiAccessInput } from './api.types';
import type { AddChatMessage } from './chat.types';
import type { CreditNumber } from './credit.types';
import type { PanelNoticeState } from './panelNotice.types';
import type { CalendarDayInput } from './portfolio.types';
import type { IsoDateInput } from './text.types';

/** Una cita de renovación como la manda el servidor (DTO de cita, spec-08). */
export type RenovacionCitaDto = z.output<typeof renovacionCitaDtoSchema>;

/** Respuesta de la lista de citas: las citas y su total. */
export type RenovacionCitaListDto = z.output<typeof renovacionCitaListSchema>;

/** Estado de una cita de renovación (uno de `RENOVACION_CITA_STATUS`, mismos que el servidor). */
export type RenovacionCitaStatus = (typeof RENOVACION_CITA_STATUS)[number];

/** Entrada de `changeStatus`: qué cita y a qué estado pasa (spec-55 E3a). */
export type CitaStatusChangeInput = {
  id: string;
  status: RenovacionCitaStatus;
};

/** Entrada de `changeCitaStatus`: la sesión, la cita y su estado nuevo. */
export type CitaStatusChangeRequestInput = Pick<ApiAccessInput, 'authToken'> & CitaStatusChangeInput;

/** Entrada de `citaStatusConfirmText`: el estado que tiene la cita y el que se eligió. */
export type CitaStatusConfirmInput = {
  from: RenovacionCitaStatus;
  to: RenovacionCitaStatus;
};

/** Entrada de `useCitaStatusChange`: la sesión y qué hacer con la cita que regresó el servidor. */
export type CitaStatusChangeHookInput = ApiAccessInput & {
  onSaved: (cita: RenovacionCitaDto) => void;
};

/** Lo que entrega `useCitaStatusChange`: cambiar el estado, si está guardando y el error del último cambio. */
export type CitaStatusChangeState = {
  changeStatus: (input: CitaStatusChangeInput) => Promise<void>;
  saving: boolean;
  error: string | null;
};

/** Filtro de citas: un estado de cita, o "" para todas. */
export type CitaStatusFilter = (typeof CITA_STATUS_OPTIONS)[number]['value'];

/** Entrada de `fetchCitas` y `setStatus`: el estado por el que se filtra. */
export type CitaStatusFilterInput = {
  status: CitaStatusFilter;
};

/** Entrada de `isCitaOpen`: el estado de la cita. */
export type CitaStatusInput = Pick<RenovacionCitaDto, 'status'>;

/** Respuesta de "Reagendar" una cita (spec-55 E3c): la cita como quedó y cómo le fue al aviso al cliente. */
export type CitaWithNoticeDto = z.output<typeof renovacionCitaWithNoticeSchema>;

/** Entrada de `rescheduleCita`: la sesión, la cita y su día nuevo (`YYYY-MM-DD`). */
export type CitaRescheduleRequestInput = Pick<ApiAccessInput, 'authToken'> &
  CalendarDayInput & {
    id: string;
  };

/** Entrada de abrir "Reagendar": la cita de la fila. */
export type CitaInput = {
  cita: RenovacionCitaDto;
};

/**
 * Estado de "Reagendar" una cita (spec-55 E3c): la cita abierta, el día elegido, si se está mandando, el texto del
 * servidor si lo rechaza, el texto del aviso (hasta que se cierra o se abre otro) y abrir, cerrar y mandar.
 */
export type CitaRescheduleState = PanelNoticeState & {
  pending: RenovacionCitaDto | null;
  day: string;
  setDay: (day: string) => void;
  saving: boolean;
  error: string | null;
  open: (input: CitaInput) => void;
  close: () => void;
  submit: () => Promise<void>;
};

/** Props de la ventana "Reagendar" de una cita: su estado. */
export type CitaRescheduleDialogProps = {
  reschedule: CitaRescheduleState;
};

/** Entrada de `toCitaStatusFilter`: el valor elegido en el selector. */
export type CitaStatusValueInput = {
  value: string;
};

/** Entrada de `formatPesos`: el monto. */
export type MontoInput = {
  monto: number;
};

/** Entrada de `fetchCitas`: la sesión y el estado por el que se filtra. */
export type CitasRequestInput = Pick<ApiAccessInput, 'authToken'> & CitaStatusFilterInput;

/**
 * Lo que entrega `useCitasRenovacion`: el filtro, las citas, si cargan, su error (o el del último cambio de estado),
 * el cambio de estado de una cita (spec-55 E3a), "Reagendar" (spec-55 E3c) y "Capturar crédito nuevo" (spec-55 E3b-3).
 */
export type CitasState = Pick<CitaStatusChangeState, 'changeStatus' | 'saving'> & {
  reschedule: CitaRescheduleState;
  capture: RenewalCaptureState;
  status: CitaStatusFilter;
  setStatus: (input: CitaStatusFilterInput) => void;
  citas: RenovacionCitaDto[];
  loading: boolean;
  error: string | null;
};

/** Props de la sección de citas. */
export type CitasSectionProps = {
  state: CitasState;
};

/** Props de una fila de la tabla de citas y de su selector "Estado". */
export type CitaRowProps = CitasSectionProps & {
  cita: RenovacionCitaDto;
};

/** Una plantilla del piloto con su botón, su ayuda y los datos que pide. */
export type PilotoTemplateOption = (typeof PILOTO_TEMPLATES)[number];

/** Nombre en Meta de una plantilla del piloto. */
export type PilotoTemplateId = PilotoTemplateOption['id'];

/** Un dato que pide alguna plantilla del piloto. */
export type PilotoTemplateField = 'monto' | 'fecha' | 'beneficio';

/** Lo capturado en la ventana del piloto (texto tal cual se escribió). */
export type PilotoTemplateValues = Record<PilotoTemplateField, string>;

/** Props de la ventana del piloto. */
export type PilotoTemplateModalProps = ApiAccessInput & {
  waId: string;
  onClose: () => void;
  onSent: AddChatMessage;
};

/** Entrada de `missingPilotoFieldsMessage`: la plantilla elegida y lo capturado. */
export type PilotoTemplateCheckInput = {
  template: PilotoTemplateOption;
  values: PilotoTemplateValues;
};

/** Entrada de `sendPilotoTemplate`: la sesión, a quién, qué plantilla y sus datos sin espacios a los lados. */
export type PilotoTemplateRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  waId: string;
  plantilla: PilotoTemplateId;
  values: PilotoTemplateValues;
};

/** Lo que entrega `usePilotoTemplate`: la plantilla elegida, lo capturado, el envío y su error. */
export type PilotoTemplateState = {
  template: PilotoTemplateOption;
  selectTemplate: (input: Pick<PilotoTemplateOption, 'id'>) => void;
  values: PilotoTemplateValues;
  updateValues: (input: Partial<PilotoTemplateValues>) => void;
  sending: boolean;
  error: string | null;
  send: () => void;
};

/** Props de las partes de la ventana del piloto. */
export type PilotoTemplatePartProps = {
  state: PilotoTemplateState;
};

/** Entrada de `formatFechaCita`: el día (`YYYY-MM-DD`, puede faltar) y si lleva año (sí, si no se dice). */
export type FechaCitaInput = Partial<IsoDateInput> & {
  withYear?: boolean;
};

/** Qué hace el selector "Estado" con lo elegido: nada, abrir "Capturar crédito nuevo", pedir confirmar o guardar. */
export type CitaStatusChoiceAction = 'none' | 'capture' | 'confirm' | 'save';

/** Entrada de `citaStatusChoiceAction`: la cita y el estado elegido en su selector. */
export type CitaStatusChoiceInput = CitaInput & {
  chosen: RenovacionCitaStatus;
};

/** Plazo del crédito nuevo al renovar (uno de `RENEWAL_TERM_WEEKS`, mismos que el servidor). */
export type RenewalTermWeeks = (typeof RENEWAL_TERM_WEEKS)[number];

/** Entrada de `toRenewalTermWeeks`: las semanas del plazo (de la cita o del selector). */
export type RenewalTermWeeksInput = {
  weeks: number;
};

/** Respuesta de la cotización (spec-55 E3b-3): la cuota semanal y el día del primer pago (`YYYY-MM-DD`). */
export type RenewalQuoteDto = z.output<typeof renewalQuoteSchema>;

/** Entrada de `renewalQuoteLines`: la cotización del servidor. */
export type RenewalQuoteDtoInput = {
  quote: RenewalQuoteDto;
};

/** Las dos líneas calculadas del formulario, ya con su texto. */
export type RenewalQuoteLines = {
  weeklyPayment: string;
  firstPayment: string;
};

/** Lo escrito en "Capturar crédito nuevo", tal cual (el monto como texto hasta revisarlo). */
export type RenewalCaptureForm = {
  creditNumber: CreditNumber;
  creditNumberConfirmation: CreditNumber;
  disbursementDay: string;
  amount: string;
  termWeeks: RenewalTermWeeks;
};

/** Entrada de las revisiones del formulario: lo escrito. */
export type RenewalCaptureFormInput = {
  form: RenewalCaptureForm;
};

/** Entrada de `initialRenewalForm`: la cita y el día de hoy en México (`YYYY-MM-DD`), que va como desembolso. */
export type RenewalFormStartInput = CitaInput & {
  today: string;
};

/** Monto, plazo y desembolso ya revisados: lo que se cotiza. */
export type RenewalTerms = {
  amount: number;
  termWeeks: RenewalTermWeeks;
  disbursementDay: string;
};

/** Lo que se manda al guardar: los términos y el NumeroCredito nuevo. */
export type RenewalCapture = RenewalTerms & {
  creditNumber: CreditNumber;
};

/** Entrada de `fetchRenewalQuote`: la sesión, la cita y los términos. */
export type RenewalQuoteRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  id: string;
  terms: RenewalTerms;
};

/** Entrada de `captureCitaRenewal`: la sesión, la cita y lo capturado. */
export type RenewalCaptureRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  id: string;
  capture: RenewalCapture;
};

/** Entrada de `useRenewalQuote`: la sesión, la cita abierta y sus términos (`null` = no hay qué cotizar). */
export type RenewalQuoteHookInput = ApiAccessInput & {
  id: string | null;
  terms: RenewalTerms | null;
};

/** Lo que entrega `useRenewalQuote`: la última cotización de los términos de ahora y el error de la última petición. */
export type RenewalQuoteState = {
  quote: RenewalQuoteDto | null;
  error: string | null;
};

/** La cita abierta en "Capturar crédito nuevo" y lo escrito. */
export type RenewalCaptureDraft = CitaInput & RenewalCaptureFormInput;

/**
 * Estado de "Capturar crédito nuevo" (spec-55 E3b-3): la cita abierta, lo escrito y cómo cambiarlo, el aviso de que
 * los dos NumeroCredito no coinciden, si ya se puede guardar, la cotización, el guardado y su error, y abrir, cerrar y
 * guardar.
 */
export type RenewalCaptureState = {
  draft: RenewalCaptureDraft | null;
  setForm: (change: Partial<RenewalCaptureForm>) => void;
  mismatch: string | null;
  canSubmit: boolean;
  quote: RenewalQuoteState;
  saving: boolean;
  error: string | null;
  open: (input: CitaInput) => void;
  close: () => void;
  submit: () => Promise<void>;
};

/** Props del diálogo "Capturar crédito nuevo": su estado. */
export type RenewalCaptureDialogProps = {
  capture: RenewalCaptureState;
};

/** Props de los campos del formulario: lo escrito y cómo cambiarlo. */
export type RenewalCaptureFieldsProps = RenewalCaptureFormInput & Pick<RenewalCaptureState, 'setForm'>;

/** Props de las líneas calculadas: la cotización. */
export type RenewalQuoteLinesProps = {
  quote: RenewalQuoteState;
};
