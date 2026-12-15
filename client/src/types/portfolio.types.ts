// Types de la pantalla "Cartera" (spec-18 B1): lo que manda el servidor (salen de los schemas con `z.output`), las
// llamadas, el estado de la lista y de sus diálogos ("Pago físico", "Actualizar monto", "Recordatorio", "Con acuerdo")
// y las props de sus piezas. Solo types (§25); los valores viven en lib/portfolio.ts.
import type { z } from 'zod';
import type { PILOTO_REMINDER_BENEFITS, PILOTO_REMINDER_TEMPLATES } from '../lib/portfolioReminder';
import type {
  portfolioPageSchema,
  portfolioRowSchema,
  portfolioTabSchema,
  reminderDeliveryStatusSchema
} from '../schemas/portfolio.schema';
import type { AdminPanelProps, ApiAccessInput, ApiOutcome, ApiRejection } from './api.types';
import type { DialogSubmitDoneInput, DialogSubmitOutcome } from './dialog.types';
import type { PaymentProofsDialogState } from './paymentProof.types';

/** Pestaña de la Cartera. */
export type PortfolioTab = z.output<typeof portfolioTabSchema>;

/** Un renglón de la Cartera como lo manda el servidor. */
export type PortfolioRowDto = z.output<typeof portfolioRowSchema>;

/** Estatus de entrega de un recordatorio (sent, delivered, read o failed; spec-40). */
export type ReminderDeliveryStatus = z.output<typeof reminderDeliveryStatusSchema>;

/** Uno de los 2 beneficios fijos de la plantilla del piloto de 2 días antes (spec-27). */
export type PilotoReminderBenefit = (typeof PILOTO_REMINDER_BENEFITS)[number];

/** Plantilla del piloto que manda "Recordatorio" de 2 días antes al día de pago (spec-27). */
export type PilotoReminderTemplate = (typeof PILOTO_REMINDER_TEMPLATES)[number];

/** Entrada de la elección del beneficio guardado del crédito (spec-50 E2). */
export type PilotoReminderBenefitInput = {
  benefit: PilotoReminderBenefit;
};

/** Entrada de "Con acuerdo" (spec-50 E2): activarlo o quitarlo. */
export type ReminderAgreementConfirmInput = {
  on: boolean;
};

/** Respuesta de `GET /api/portfolio`. */
export type PortfolioPageDto = z.output<typeof portfolioPageSchema>;

/** Nombre claro de una plantilla del recordatorio: solo ("aviso de atraso") y dentro de una frase ("el aviso de atraso"). */
export type ReminderKindName = {
  label: string;
  inSentence: string;
};

/** Una pestaña con su nombre visible. */
export type PortfolioTabOption = {
  tab: PortfolioTab;
  label: string;
};

/** Entrada de `fetchPortfolio`: la pestaña, la página, la búsqueda y la sesión. */
export type PortfolioPageRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  tab: PortfolioTab;
  page: number;
  q: string;
  /** Solo los clientes con comprobantes por revisar (spec-37). */
  withProofs: boolean;
};

/** Entrada común de las acciones de un renglón: el crédito, el pago que se ve en pantalla y la sesión. */
export type PortfolioActionRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  numeroCredito: string;
  dueDay: string;
};

/** Entrada de "Recordatorio": el pago que se ve (el beneficio de la de 2 días antes lo pone el servidor, spec-50). */
export type PortfolioReminderRequestInput = PortfolioActionRequestInput;

/** Entrada del envío de una acción de un renglón: la acción, su ruta (`amount`…), su método y su cuerpo. */
export type PortfolioRowActionInput = Pick<PortfolioActionRequestInput, 'authToken' | 'numeroCredito'> & {
  path: 'physical-payment' | 'amount' | 'phone' | 'agreement' | 'reminder-benefit';
  method: 'POST' | 'PATCH' | 'PUT';
  body: Readonly<Record<string, string | number | boolean>>;
};

/** Entrada de "Con acuerdo" al servidor: el crédito, activarlo o quitarlo y la sesión. */
export type ReminderAgreementRequestInput = Pick<PortfolioActionRequestInput, 'authToken' | 'numeroCredito'> &
  ReminderAgreementConfirmInput;

/** Entrada del beneficio al servidor: el crédito, el beneficio y la sesión. */
export type ReminderBenefitRequestInput = Pick<PortfolioActionRequestInput, 'authToken' | 'numeroCredito'> &
  PilotoReminderBenefitInput;

/** Entrada de "Teléfono" (spec-41): el crédito y el teléfono tal como se escribió (lo normaliza el servidor). */
export type CreditPhoneRequestInput = Pick<PortfolioActionRequestInput, 'authToken' | 'numeroCredito'> & {
  phone: string;
};

/** Entrada de "Pago físico": la acción, el día en que pagó y cuánto. */
export type PhysicalPaymentRequestInput = PortfolioActionRequestInput & {
  paidOn: string;
  amount: number;
};

/** Entrada de "Actualizar monto": la acción y el monto nuevo. */
export type AmountUpdateRequestInput = PortfolioActionRequestInput & {
  amount: number;
};

/** Respuesta de "Pago físico" y "Actualizar monto": el renglón como quedó, sesión vencida o el texto del rechazo. */
export type PortfolioRowOutcome = DialogSubmitOutcome<PortfolioRowDto>;

/**
 * Respuesta de "Recordatorio": enviado, sesión vencida o el texto del rechazo. `reloadList` = el rechazo no fue de
 * validación (400): pudo quedar guardado como "No entregado" (502 de WhatsApp o 409 del piloto, spec-40) y la
 * Cartera se recarga para mostrarlo.
 */
export type PortfolioReminderOutcome = ApiOutcome<null> | (ApiRejection & { reloadList: boolean });

/**
 * Entrada del envío de "Recordatorio" desde su diálogo: lo del envío y qué hacer si se rechazó y la Cartera puede
 * haber cambiado (recargar).
 */
export type PortfolioReminderSendInput = PortfolioReminderRequestInput & {
  onRejectedAfterSend: () => void;
};

/** Entrada de los textos de un renglón. */
export type PortfolioRowInput = {
  row: PortfolioRowDto;
};

/** Entrada de `shortWeekDay`: un día `YYYY-MM-DD`. */
export type CalendarDayInput = {
  day: string;
};

/** Entrada de los textos de "Pago físico": el renglón y el monto escrito. */
export type PhysicalPaymentPreviewInput = PortfolioRowInput & {
  amount: number;
};

/** Entrada del texto de un monto escrito en un diálogo. */
export type AmountTextInput = {
  text: string;
};

/** Diálogo abierto de la Cartera: cuál y de qué renglón. */
export type PortfolioDialogKind = 'physical' | 'amount' | 'reminder' | 'phone' | 'agreement';

/** El diálogo abierto y su renglón. */
export type PortfolioOpenDialog = PortfolioRowInput & {
  kind: PortfolioDialogKind;
};

/** Entrada de `open`: qué diálogo y de qué renglón. */
export type PortfolioOpenDialogInput = PortfolioOpenDialog;

/** Entrada de la búsqueda: el texto escrito. */
export type PortfolioQueryInput = {
  query: string;
};

/** Entrada del cambio de pestaña. */
export type PortfolioTabSelectInput = {
  tab: PortfolioTab;
};

/** Entrada del cambio de página. */
export type PortfolioPageSelectInput = {
  page: number;
};

/**
 * Estado de la lista: pestaña, búsqueda (lo escrito y lo buscado), el filtro de comprobantes por revisar (spec-37),
 * página, respuesta y cómo cambiarlas.
 */
export type PortfolioListState = {
  tab: PortfolioTab;
  selectTab: (input: PortfolioTabSelectInput) => void;
  query: string;
  setQuery: (input: PortfolioQueryInput) => void;
  search: () => void;
  withProofs: boolean;
  toggleWithProofs: () => void;
  selectPage: (input: PortfolioPageSelectInput) => void;
  data: PortfolioPageDto | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

/** Entrada de "Pago físico" desde su diálogo. */
export type PhysicalPaymentConfirmInput = {
  paidOn: string;
  amount: number;
};

/** Entrada de "Actualizar monto" desde su diálogo. */
export type AmountUpdateConfirmInput = {
  amount: number;
};

/** Entrada de "Teléfono" desde su diálogo: el teléfono tal como se escribió (spec-41). */
export type PhoneUpdateConfirmInput = {
  phone: string;
};

/** Entrada de `usePortfolioActions`: la sesión y qué hacer cuando una acción se guardó (recargar la lista). */
export type PortfolioActionsHookInput = ApiAccessInput & {
  onSaved: () => void;
};

/** Estado de los diálogos: el abierto, el envío, el error y las acciones. */
export type PortfolioActionsState = {
  dialog: PortfolioOpenDialog | null;
  saving: boolean;
  error: string | null;
  open: (input: PortfolioOpenDialogInput) => void;
  close: () => void;
  confirmPhysical: (input: PhysicalPaymentConfirmInput) => Promise<void>;
  confirmAmount: (input: AmountUpdateConfirmInput) => Promise<void>;
  confirmReminder: () => Promise<void>;
  confirmPhone: (input: PhoneUpdateConfirmInput) => Promise<void>;
  /** "Con acuerdo" (spec-50 E2): se guarda al cambiarlo y el diálogo sigue abierto con el renglón ya cambiado. */
  confirmAgreement: (input: ReminderAgreementConfirmInput) => Promise<void>;
  /** El beneficio guardado de la plantilla de 2 días antes (spec-50 E2): igual que "Con acuerdo". */
  confirmBenefit: (input: PilotoReminderBenefitInput) => Promise<void>;
};

/** Entrada de cómo termina un diálogo de la Cartera: cómo cambiar el diálogo abierto y qué hacer al guardar. */
export type PortfolioDialogClosersInput = {
  setDialog: (dialog: PortfolioOpenDialog | null) => void;
  onSaved: () => void;
};

/**
 * Cómo termina un diálogo: cerrarlo sin guardar, cerrarlo tras guardar o dejar "Con acuerdo" abierto con el renglón que
 * respondió el servidor (spec-50 E2).
 */
export type PortfolioDialogClosers = {
  close: () => void;
  done: () => void;
  keepOpen: (input: DialogSubmitDoneInput<PortfolioRowDto>) => void;
};

/** Props de la elección del beneficio guardado: el que está guardado, si se está guardando y qué hacer al elegir. */
export type PortfolioBenefitChoiceProps = {
  value: PilotoReminderBenefit;
  disabled: boolean;
  onChoose: (input: PilotoReminderBenefitInput) => void;
};

/** Props del encabezado: la búsqueda, volver a los chats y los dos contadores de comprobantes por revisar (spec-37). */
export type PortfolioHeaderProps = {
  list: PortfolioListState;
  proofs: PaymentProofsDialogState;
  /** Abre la ventana "Días inhábiles" (spec-50 E1). */
  onOpenCalendar: () => void;
  /** Abre la ventana "Recordatorios no enviados" (spec-50 E3). */
  onOpenNotSent: () => void;
  onBack: () => void;
};

/** Props de los contadores de comprobantes por revisar: la lista (filtro y conteos) y la ventana de comprobantes. */
export type PortfolioProofCountersProps = {
  list: PortfolioListState;
  proofs: PaymentProofsDialogState;
};

/** Props de las pestañas. */
export type PortfolioTabsProps = {
  list: PortfolioListState;
};

/** Props de la lista (tabla en escritorio, tarjetas en celular) y del paginador. */
export type PortfolioListProps = {
  rows: PortfolioRowDto[];
  actions: PortfolioActionsState;
  proofs: PaymentProofsDialogState;
};

/** Props de un renglón (fila o tarjeta) y de sus botones (con "Comprobantes", spec-37). */
export type PortfolioRowProps = PortfolioRowInput & {
  actions: PortfolioActionsState;
  proofs: PaymentProofsDialogState;
};

/** Props de una celda de texto del renglón. */
export type PortfolioCellProps = PortfolioRowInput;

/** Props de la línea del último recordatorio (spec-40): el renglón y las clases de acomodo de donde se pone. */
export type PortfolioLastReminderProps = PortfolioRowInput & {
  className: string;
};

/** Props del paginador. */
export type PortfolioPagerProps = {
  list: PortfolioListState;
};

/** Props de un diálogo de la Cartera. */
export type PortfolioDialogProps = {
  actions: PortfolioActionsState;
};

/** Props del contenido de un diálogo ya abierto y del botón "Recordatorio": su renglón y las acciones. */
export type PortfolioDialogBodyProps = PortfolioRowInput & {
  actions: PortfolioActionsState;
};

/**
 * Props de un campo de un diálogo (Cartera y "Capturar crédito nuevo", spec-55 E3b-3): su etiqueta, su tipo, su valor
 * y cómo cambiarlo.
 */
export type PortfolioFieldProps = {
  label: string;
  type: 'date' | 'number' | 'tel' | 'text';
  value: string;
  onChange: (input: AmountTextInput) => void;
};
