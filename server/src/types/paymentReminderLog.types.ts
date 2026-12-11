// Types de la bitácora de recordatorios de pago (spec-50 E3): sus turnos, estados y motivos, la fila guardada, qué
// turnos tocan en cada ventana, qué hace el barrido con cada pago y lo que ve el panel en "Recordatorios no enviados".
// Solo types (§2).
import type { Types } from "mongoose";
import type {
  PAYMENT_REMINDER_LOG_STATUSES,
  PAYMENT_REMINDER_NOT_SENT_REASONS,
  PAYMENT_REMINDER_SOURCES,
  PAYMENT_REMINDER_TURNS,
  PAYMENT_REMINDER_WINDOWS,
  PILOTO_PROFILE_MISSING_FIELD
} from "../shared/paymentReminderLog.constants.js";
import type { CreditNumber } from "./credit.types.js";
import type { CreditPaymentLean } from "./creditPayment.types.js";
import type { CalendarDay } from "./date.types.js";
import type { DueReminderOutcome, PreparedDueReminder } from "./dueReminder.types.js";
import type { PaymentReminderField, PaymentReminderKind } from "./paymentReminder.types.js";
import type { PilotoTemplateName } from "./piloto.types.js";
import type { PortfolioErrorCode, PortfolioReminderPlan } from "./portfolio.types.js";
import type { TemplateSender, WaId } from "./whatsapp.types.js";

/** Turno de un pago: cuál de los recordatorios del día es (ver `PAYMENT_REMINDER_TURNS`). */
export type PaymentReminderTurn = (typeof PAYMENT_REMINDER_TURNS)[number];

/** Estado de una fila de la bitácora (ver `PAYMENT_REMINDER_LOG_STATUSES`). */
export type PaymentReminderLogStatus = (typeof PAYMENT_REMINDER_LOG_STATUSES)[number];

/** Por qué un recordatorio no salió (ver `PAYMENT_REMINDER_NOT_SENT_REASONS`). */
export type PaymentReminderNotSentReason = (typeof PAYMENT_REMINDER_NOT_SENT_REASONS)[number];

/** Quién mandó el recordatorio: el barrido o el botón manual. */
export type PaymentReminderSource = (typeof PAYMENT_REMINDER_SOURCES)[number];

/** Ventana de envío del día: la mañana o la tarde. */
export type PaymentReminderWindow = (typeof PAYMENT_REMINDER_WINDOWS)[number];

/** Un dato que falta para mandar: uno del aviso genérico (CLABE, referencia…) o el perfil del piloto ("racha"). */
export type ReminderMissingField = PaymentReminderField | typeof PILOTO_PROFILE_MISSING_FIELD;

/** Dónde va el momento respecto de una ventana: todavía no abre, está abierta o ya cerró. */
export type ReminderWindowPhase = "ANTES" | "ABIERTA" | "CERRADA";

/** La plantilla de un recordatorio: el nombre de la del piloto o el tipo del aviso genérico. Sus nombres no chocan. */
export type ReminderTemplateKey = PilotoTemplateName | PaymentReminderKind;

/** Clave única de una fila (spec-50, sección 2): el crédito, el pago, el turno y el día en que tocaba. */
export type PaymentReminderLogKey = {
  numeroCredito: CreditNumber;
  dueDay: CalendarDay;
  turn: PaymentReminderTurn;
  day: CalendarDay;
};

/** Una fila de la bitácora tal como se lee de Mongo. Sin datos personales: ni nombre ni teléfono. */
export type PaymentReminderLogLean = PaymentReminderLogKey & {
  _id: Types.ObjectId;
  status: PaymentReminderLogStatus;
  reason: PaymentReminderNotSentReason | null;
  missingFields: ReminderMissingField[];
  metaReason: string | null;
  source: PaymentReminderSource;
  claimedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Lo único que el botón manual lee de la fila de un turno antes del tope (`readReminderStatus`, E3 R1): su estado. */
export type PaymentReminderLogStatusLean = Pick<PaymentReminderLogLean, "status">;

/** Lo que el barrido lee de cada fila para saber si ese turno ya se atendió. */
export type PaymentReminderLogRow = Pick<PaymentReminderLogLean, "numeroCredito" | "dueDay" | "turn" | "day" | "status">;

/** Un pago al que le toca un turno ahora: la clave de su fila y el pago leído (para saber si ya está cubierto). */
export type ReminderTarget = {
  key: PaymentReminderLogKey;
  payment: CreditPaymentLean;
};

/** Entrada de `openTargets` y `targetsWithoutRow`: los pagos a los que les toca y las filas de hoy de esa ventana. */
export type ReminderRowsMatchInput = {
  targets: readonly ReminderTarget[];
  rows: readonly PaymentReminderLogRow[];
};

/** Entrada de lo que el barrido hace con un pago: el pago con su turno y el momento actual. */
export type SweepTargetInput = {
  target: ReminderTarget;
  now: Date;
};

/** Entrada del envío de un pago ya listo: el pago con su turno, el momento y lo preparado. */
export type SweepReadyTargetInput = SweepTargetInput & {
  prepared: PreparedDueReminder;
};

/** Cuántos pagos de una pasada quedaron enviados, pendientes, omitidos o no enviados (para el log). */
export type SweepCounts = {
  sent: number;
  pending: number;
  omitted: number;
  failed: number;
};

/** Entrada de `sweepCountsOf`: en qué quedó cada pago de la pasada. */
export type SweepResultsInput = {
  results: readonly SweepTargetResult[];
};

/** Entrada de una ventana del barrido: hoy, la ventana y el momento actual. */
export type SweepWindowInput = {
  today: CalendarDay;
  window: PaymentReminderWindow;
  now: Date;
};

/** En qué quedó un pago en una pasada (solo para los conteos del log, sin datos del cliente). */
export type SweepTargetResult = "SENT" | "PENDING" | "OMITTED" | "FAILED" | "SKIPPED";

/** Las ventanas de hoy que ya se cerraron en esta instancia (el cierre corre una vez por ventana y día). */
export type ClosedReminderWindows = {
  day: CalendarDay;
  windows: PaymentReminderWindow[];
};

/** Entrada de `turnOfTemplate`: la plantilla y la ventana (la del día del pago cambia de turno en la tarde). */
export type ReminderTemplateTurnInput = {
  templateKey: ReminderTemplateKey;
  window: PaymentReminderWindow;
};

/** Entrada de `turnOfPlan`: el plan de hoy de un pago y la ventana. */
export type ReminderPlanTurnInput = {
  plan: PortfolioReminderPlan;
  window: PaymentReminderWindow;
};

/** Entrada de `turnOfPrepared`: el recordatorio ya preparado y la ventana. */
export type PreparedReminderTurnInput = {
  prepared: PreparedDueReminder;
  window: PaymentReminderWindow;
};

/** Entrada de las piezas que preguntan por un turno (su ventana, si es de atraso). */
export type ReminderTurnInput = {
  turn: PaymentReminderTurn;
};

/** Minutos del día (hora de México) en que abre (incluido) y cierra (excluido) una ventana. */
export type ReminderWindowMinutes = {
  start: number;
  end: number;
};

/** Entrada de `windowPhaseAt`: la ventana y el minuto del día (hora de México). */
export type ReminderWindowPhaseInput = {
  window: PaymentReminderWindow;
  minuteOfDay: number;
};

/** Entrada de `windowAt` y de las piezas que solo necesitan el minuto del día (hora de México). */
export type MinuteOfDayValueInput = {
  minuteOfDay: number;
};

/** Entrada de `selectReminderTargets`: los pagos sin liquidar leídos, hoy y la ventana que se atiende. */
export type PaymentReminderTargetsInput = {
  payments: readonly CreditPaymentLean[];
  today: CalendarDay;
  window: PaymentReminderWindow;
};

/** Entrada de `turnsOfWindow`: la ventana. */
export type PaymentReminderWindowInput = {
  window: PaymentReminderWindow;
};

/**
 * Qué se puede hacer con un pago después de prepararlo: nada (liquidado, ya pagado, aún no toca…: no va al reporte),
 * todavía no se puede (sin teléfono o faltan datos: se reintenta en la ventana) o está listo para mandar. Lleva el
 * teléfono del cliente cuando se conoce, para revisar antes que nada si está bloqueado (E3 R1, M1).
 */
export type SweepReadiness =
  | { kind: "SKIP" }
  | { kind: "NOT_READY"; reason: "SIN_TELEFONO" | "FALTAN_DATOS"; missingFields: ReminderMissingField[]; waId: WaId | null }
  | { kind: "READY"; prepared: PreparedDueReminder; waId: WaId };

/** Entrada de `sweepReadinessOf`: lo que dio la preparación y el pago (para saber si ya está cubierto). */
export type SweepReadinessInput = {
  outcome: DueReminderOutcome;
  payment: CreditPaymentLean;
};

/** Por qué no salió un envío que ya empezó con Meta: rechazo de Meta (con su motivo) o no se sabe si llegó. */
export type ReminderSendFailure = {
  reason: "META_RECHAZO" | "ENVIO_INCIERTO";
  metaReason: string | null;
};

/** Entrada de `sendFailureOf`: el error que salió al mandar. */
export type ReminderSendFailureInput = {
  error: unknown;
};

/** Entrada de `writeUnlessTaken`: la escritura con `upsert` (o el alta) sobre la clave única de la fila. */
export type UniqueRowWriteInput = {
  write: () => Promise<unknown>;
};

/** Entrada de las escrituras de una fila que solo necesitan su clave. */
export type ReminderLogKeyInput = {
  key: PaymentReminderLogKey;
};

/**
 * Entrada de `markReminderPending` y `recordReminderNotSent`: la fila, por qué no sale y los datos que faltan (vacío
 * si no es por datos).
 */
export type ReminderNotSentWriteInput = ReminderLogKeyInput & {
  reason: PaymentReminderNotSentReason;
  missingFields: readonly ReminderMissingField[];
};

/** Entrada de `claimReminder`: la fila y el momento del reclamo. */
export type PaymentReminderClaimInput = ReminderLogKeyInput & {
  now: Date;
};

/** Entrada de `finishReminder`: la fila reclamada y en qué quedó. */
export type ReminderFinishInput = ReminderLogKeyInput & {
  status: Extract<PaymentReminderLogStatus, "ENVIADO" | "NO_ENVIADO" | "OMITIDO">;
  reason: PaymentReminderNotSentReason | null;
  metaReason: string | null;
};

/** Entrada de `closeReminderWindow`: el día y los turnos de la ventana que cerró. */
export type ReminderWindowCloseInput = {
  day: CalendarDay;
  turns: readonly PaymentReminderTurn[];
};

/** Entrada de `readReminderRows`: el día y los turnos de la ventana. */
export type ReminderRowsInput = ReminderWindowCloseInput;

/** Entrada de `expireStaleSending`: el momento actual. */
export type ReminderStaleInput = {
  now: Date;
};

/** Entrada de `hasProofToday`: el crédito, el teléfono de su cliente y el momento del envío. */
export type ProofTodayInput = {
  numeroCredito: CreditNumber;
  waId: WaId;
  now: Date;
};

/**
 * Qué hace el botón manual con el turno según su fila (WD, E3 R1 "Reenvío manual"): reclamarlo, reenviarlo sin fila
 * (el día del pago ya enviado) o 409 sin mandar ni gastar el tope.
 */
export type ManualReminderAction =
  | { kind: "CLAIM" }
  | { kind: "RESEND" }
  | { kind: "BLOCKED"; code: Extract<PortfolioErrorCode, "RECORDATORIO_YA_ENVIADO" | "RECORDATORIO_SALIENDO"> };

/** Entrada de `manualReminderActionOf`: el turno y el estado de su fila de hoy (`null` = no hay fila). */
export type ManualReminderActionInput = {
  turn: PaymentReminderTurn;
  status: PaymentReminderLogStatus | null;
};

/** Entrada de `manualReminderKey`: el crédito, el recordatorio que va a mandar una persona, su pago y el momento. */
export type ManualReminderKeyInput = {
  numeroCredito: CreditNumber;
  prepared: PreparedDueReminder;
  dueDay: CalendarDay;
  now: Date;
};

/**
 * Entrada de `sendClaimedReminder`: la fila ya reclamada (`ENVIANDO`), lo preparado y quién lo manda (el barrido o una
 * persona con el botón manual).
 */
export type ClaimedReminderSendInput = ReminderLogKeyInput & {
  prepared: PreparedDueReminder;
  sentBy: TemplateSender;
};

/** Cómo quedó un envío ya reclamado: salió, o falló con el error original y cómo quedó su fila. */
export type ClaimedReminderSendOutcome = { kind: "SENT" } | { kind: "FAILED"; error: unknown; failure: ReminderSendFailure };

/** El documento del arranque de los recordatorios automáticos (spec-50 E3 R1): desde qué día manda el barrido. */
export type PaymentReminderSettingsLean = {
  key: string;
  activeFrom: CalendarDay;
};

/** Entrada de la lista de "Recordatorios no enviados": el día que pidió el panel. */
export type NotSentRemindersInput = {
  day: CalendarDay;
};

/** Entrada de `toNotSentDay`: la consulta del panel y hoy (sin día, el de hoy). */
export type NotSentQueryInput = {
  query: unknown;
  today: CalendarDay;
};

/** Un recordatorio no enviado para el panel: crédito, turno, motivo, datos que faltan y el motivo de Meta. */
export type PaymentReminderNotSentDto = {
  numeroCredito: CreditNumber;
  turn: PaymentReminderTurn;
  reason: PaymentReminderNotSentReason;
  missingFields: ReminderMissingField[];
  metaReason: string | null;
  at: string;
};

/** La lista de "Recordatorios no enviados" de un día. */
export type PaymentReminderNotSentListDto = {
  day: CalendarDay;
  items: PaymentReminderNotSentDto[];
};

/** Entrada de `toNotSentListDto`: el día y sus filas no enviadas. */
export type NotSentListDtoInput = {
  day: CalendarDay;
  rows: readonly PaymentReminderLogLean[];
};
