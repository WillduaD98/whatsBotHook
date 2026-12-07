// Formas del flujo de renovación del piloto: cálculo de la cuota, estado en la conversación, cita persistida y cómo la
// ve el panel (DTO de cita, spec-08). Solo types (§2). Lo que se guarda en BD (llaves de la cita, de
// `slots.renovacion` y de ClienteCredito) y lo que lee el panel (llaves del DTO) conserva sus nombres de siempre; las
// formas internas van en inglés.
import type { InferSchemaType, Types } from "mongoose";
import type { z } from "zod";
import type { RenewalAppointmentSchema } from "../models/RenovacionCita.js";
import type { appointmentStatusQuerySchema } from "../schemas/renovacionCita.schema.js";
import type { renewalSlotsLeanSchema } from "../schemas/renewalSlots.schema.js";
import type { PlazoSemanas } from "../shared/clienteCredito.constants.js";
import type { ConversationStage } from "../shared/conversation.types.js";
import type { CreditNumber } from "../shared/credit.types.js";
import type { CalendarDay } from "../shared/date.types.js";
import type { RENEWAL_APPOINTMENT_STATUS, RENEWAL_STAGES } from "../shared/renovacion.constants.js";
import type { ConversationSlots } from "../shared/slots.types.js";
import type { BusinessPhoneNumberId, SendOptions, WaId } from "../shared/whatsapp.types.js";
import type { ClienteCreditoLean } from "./clienteCredito.types.js";
import type { CreditLean } from "./credit.types.js";
import type { ButtonId, IncomingContent } from "./incomingMessage.types.js";
import type { PlantillaBotonInput } from "./piloto.types.js";

/** Estado de una cita de renovación (un valor de `RENEWAL_APPOINTMENT_STATUS`, tal como se guarda en BD). */
export type RenewalAppointmentStatus = (typeof RENEWAL_APPOINTMENT_STATUS)[keyof typeof RENEWAL_APPOINTMENT_STATUS];

/** Un paso del flujo de renovación (un stage `RENOVACION:*` de `RENEWAL_STAGES`). */
export type RenewalStage = (typeof RENEWAL_STAGES)[keyof typeof RENEWAL_STAGES];

/** Entrada de `calculateWeeklyPayment`: monto pedido, plazo elegido y tasa semanal del cliente. */
export type WeeklyPaymentInput = {
  amount: number;
  termWeeks: PlazoSemanas;
  weeklyRate: number;
};

/** Cómo entró el cliente: tocando el botón del gancho (ya vio racha/nivel/límite) o escribiendo "renovar". */
export type RenewalEntry = "TEMPLATE" | "TEXT";

/** Mensaje entrante a revisar como entrada a renovación: el botón de plantilla tocado más el texto escrito. */
export type RenewalEntryInput = PlantillaBotonInput & Pick<IncomingContent, "text">;

/**
 * Lo que el flujo recuerda entre mensajes, ya leído de `slots.renovacion`. La cuota NO se guarda: se recalcula con la
 * tasa en BD.
 */
export type RenewalSlots = {
  amount?: number;
  termWeeks?: PlazoSemanas;
};

/** `slots.renovacion` tal como se guarda en BD (llaves `monto` y `plazoSemanas`), validado con `renewalSlotsLeanSchema`. */
export type RenewalSlotsLean = z.output<typeof renewalSlotsLeanSchema>;

/** Entrada de `readRenewalSlots`: todos los slots de la conversación (o ninguno). */
export type RenewalSlotsReadInput = {
  slots: ConversationSlots | undefined;
};

/** Entrada de `toRenewalSlotsLean`: monto y plazo a guardar en `slots.renovacion`. */
export type RenewalSlotsWriteInput = {
  slots: RenewalSlots;
};

/** Solo lo que el flujo necesita del perfil del cliente para validar y calcular (campos de BD de ClienteCredito). */
export type RenewalClientProfile = Pick<
  ClienteCreditoLean,
  "numeroCredito" | "limite" | "plazos" | "tasaSemanal" | "racha" | "nivel"
>;

/** Entrada de `clientTerms`: los plazos autorizados del perfil. */
export type ClientTermsInput = {
  client: Pick<RenewalClientProfile, "plazos">;
};

/** Entrada de `isRenewalAuthorized`: el límite y los plazos del perfil. */
export type RenewalAuthorizationInput = {
  client: Pick<RenewalClientProfile, "limite" | "plazos">;
};

/** Entrada de `validateAmount`: el monto tal como lo escribió el cliente y su límite. */
export type AmountValidationInput = {
  rawAmount: string;
  limit: number;
};

/** Resultado de validar el monto que escribió el cliente (§9a). */
export type AmountValidationOutcome =
  | { ok: true; amount: number }
  | { ok: false; reason: "NOT_A_NUMBER" | "ABOVE_LIMIT" };

/** Entrada de `termFromOption`: el id de la opción tocada en la lista (si la hay) y los plazos del perfil. */
export type TermOptionInput = {
  optionId: ButtonId | undefined;
  client: Pick<RenewalClientProfile, "plazos">;
};

/** Monto y plazo ya revalidados contra el perfil, con su cuota estimada: lo único que se puede agendar. */
export type RenewalRequest = {
  amount: number;
  termWeeks: PlazoSemanas;
  weeklyPayment: number;
};

/** Entrada de `buildRenewalRequest`: lo guardado en la conversación y el perfil actual del cliente. */
export type RenewalRequestBuildInput = {
  slots: RenewalSlots;
  client: RenewalClientProfile;
};

/** Cita a guardar (entrada de `saveRenewalAppointment`): la solicitud, de quién es, su tasa, el día y el estado. */
export type RenewalAppointmentInput = RenewalRequest & {
  waId: WaId;
  creditNumber: CreditNumber;
  weeklyRate: number;
  appointmentDate: CalendarDay | null;
  status: RenewalAppointmentStatus;
};

/** Cita tal como sale de BD con `.lean()`. */
export type RenewalAppointmentLean = InferSchemaType<typeof RenewalAppointmentSchema> & { _id: Types.ObjectId };

/** Campos de la cita como se escriben en BD (llaves de siempre), sin `_id` ni fechas de alta/cambio. */
export type RenewalAppointmentDocument = Pick<
  RenewalAppointmentLean,
  "waId" | "numeroCredito" | "monto" | "plazoSemanas" | "tasaSemanal" | "cuotaSemanal" | "fechaCita" | "status"
>;

/** Entrada de `toRenewalAppointmentDocument`: la cita a guardar. */
export type RenewalAppointmentDocumentInput = {
  appointment: RenewalAppointmentInput;
};

/** Entrada de `handleRenewalFlow`: lo que la escalera le pasa al flujo en cada mensaje mientras el stage es `RENOVACION:*`. */
export type RenewalFlowInput = {
  waId: WaId;
  stage: ConversationStage;
  type: IncomingContent["type"];
  text: IncomingContent["text"];
  interactiveBtnId?: ButtonId | undefined;
  slots: ConversationSlots | undefined;
  senderPhoneNumberId?: BusinessPhoneNumberId | undefined;
};

/** Entrada de `enterRenewal`: quién entra, por dónde (plantilla o texto) y los slots actuales de la conversación. */
export type EnterRenewalInput = {
  waId: WaId;
  entry: RenewalEntry;
  slots: ConversationSlots | undefined;
  senderPhoneNumberId?: BusinessPhoneNumberId | undefined;
};

/** Lo que cada paso del flujo necesita del mensaje actual y de la conversación. */
export type RenewalContext = {
  waId: WaId;
  client: RenewalClientProfile;
  slots: RenewalSlots;
  /** Todos los slots de la conversación, para no pisar los que no son de renovación. */
  baseSlots: ConversationSlots;
  text: IncomingContent["text"];
  interactiveBtnId: ButtonId | undefined;
  opts: SendOptions;
};

/** Entrada de `goToStep`: el contexto, el stage al que se pasa y lo que se guarda en `slots.renovacion`. */
export type RenewalStepChangeInput = {
  context: RenewalContext;
  stage: RenewalStage;
  slots: RenewalSlots;
};

/** Un paso del flujo de renovación: atiende el mensaje con el contexto ya armado. */
export type RenewalStepHandler = (context: RenewalContext) => Promise<void>;

/** Entrada de la búsqueda del paso: el stage tal como está guardado en la conversación (texto libre). */
export type RenewalStageLookupInput = Pick<RenewalFlowInput, "stage">;

/** Entrada de `exitFlow`: a quién se le limpia `slots.renovacion` y sus slots actuales. */
export type RenewalExitInput = Pick<RenewalContext, "waId" | "baseSlots">;

/** Entrada de `closeWithoutRenewal`: como `RenewalExitInput`, más con qué número se le avisa. */
export type RenewalNotAuthorizedInput = Pick<RenewalContext, "waId" | "baseSlots" | "opts">;

/** Entrada de `askToSchedule`: el contexto y la solicitud ya revalidada cuya cuota se muestra. */
export type RenewalScheduleQuestionInput = {
  context: RenewalContext;
  request: RenewalRequest;
};

/** Entrada de `saveAppointmentAndExit`: el contexto, la solicitud ya revalidada y con qué estado se guarda la cita. */
export type RenewalAppointmentSaveInput = {
  context: RenewalContext;
  request: RenewalRequest;
  status: RenewalAppointmentStatus;
};

/** Entrada de `listTerms`: los plazos a enumerar ("4, 8 y 12 semanas"). */
export type RenewalTermsTextInput = {
  terms: PlazoSemanas[];
};

/** Entrada de `buildOfferText`: el perfil del cliente y su nombre (de Credit), si se conoce. */
export type RenewalOfferTextInput = {
  client: RenewalClientProfile;
  clientName: string | undefined;
};

/** Entrada de `buildAskAmountText` y `buildAmountAboveLimitText`: el límite del cliente. */
export type RenewalLimitTextInput = {
  limit: number;
};

/** Entrada de `buildTermList`: el perfil del cliente y el monto ya validado. */
export type RenewalTermListInput = {
  client: RenewalClientProfile;
  amount: number;
};

/** Entrada de los textos que muestran una solicitud (resumen, cuota y cita agendada). */
export type RenewalRequestTextInput = {
  request: RenewalRequest;
};

/** Solo lo que la lista de citas necesita de Credit para mostrar el nombre del cliente. */
export type CreditNameLean = Pick<CreditLean, "numeroCredito" | "nombre">;

/**
 * Cita tal como la ve el panel (spec-08, campos aprobados por WD): `id` en texto y `createdAt` ISO, sin `_id`, `__v`,
 * `updatedAt` ni `tasaSemanal`. `nombre` (si su crédito ya no está en Créditos) y `fechaCita` (mientras no tenga
 * fecha) no salen si no hay. Las llaves son el contrato con el panel y no cambian.
 */
export type RenewalAppointmentDto = {
  id: string;
  waId: WaId;
  numeroCredito: CreditNumber;
  nombre?: string;
  monto: number;
  plazoSemanas: number;
  cuotaSemanal: number;
  fechaCita?: string;
  status: RenewalAppointmentStatus;
  createdAt: string;
};

/** Entrada de `toRenewalAppointmentDto`: la cita guardada y el nombre de su cliente (si su crédito sigue en Créditos). */
export type RenewalAppointmentDtoInput = {
  appointment: RenewalAppointmentLean;
  clientName: string | undefined;
};

/** Entrada de `toRenewalAppointmentDtos`: las citas y los créditos de donde sale el nombre de cada cliente. */
export type RenewalAppointmentDtosInput = {
  appointments: RenewalAppointmentLean[];
  credits: CreditNameLean[];
};

/** Filtro `?status=` de la lista de citas ya validado con Zod: un estado, `""` o ausente (= todas). */
export type AppointmentStatusQuery = z.output<typeof appointmentStatusQuerySchema>;

/** Entrada de `toAppointmentStatusFilter`: el `status` crudo del query. */
export type AppointmentStatusQueryInput = {
  value: unknown;
};

/** Entrada de `findRenewalAppointmentsForPanel`: el estado por el que se filtra, o `undefined` para todas. */
export type RenewalAppointmentListInput = {
  status: RenewalAppointmentStatus | undefined;
};
