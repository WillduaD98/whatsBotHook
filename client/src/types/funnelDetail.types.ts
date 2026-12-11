// Types de la vista "Detalles del contacto" del Embudo (spec-14 A5b): "Datos del prospecto" que manda el servidor,
// cómo se pide la ficha (por persona del embudo o por conversación), la pestaña del celular y las props de sus piezas
// (con la sección de su solicitud, spec-31).
// Solo types (§25).
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { z } from 'zod';
import type { funnelProspectAnswersSchema } from '../schemas/funnel.schema';
import type { ApiAccessInput } from './api.types';
import type { ContactBlockState } from './contactBlock.types';
import type { CoverageKind } from './coverage.types';
import type { FunnelPlacedDto } from './funnelPlaced.types';
import type {
  FunnelApplicationDto,
  FunnelAttentionInput,
  FunnelConfirmVisitState,
  FunnelCardDto,
  FunnelCardInput,
  FunnelContactPaneInput,
  FunnelLeadDetailDto,
  FunnelOpenAttendedInput,
  FunnelScreenState
} from './funnel.types';
import type { FunnelCardActions } from './funnelBoardProps.types';
import type { FunnelRescheduleState } from './visitReschedule.types';

/** "Datos del prospecto": lo que contestó de su lugar, su negocio y su crédito (`null` lo que no contestó). */
export type FunnelProspectAnswersDto = z.output<typeof funnelProspectAnswersSchema>;

/** Una pestaña del celular con su texto. */
export type FunnelContactPaneOption = FunnelContactPaneInput & {
  label: string;
};

/** Entrada de las piezas de "Datos del prospecto". */
export type FunnelAnswersInput = {
  answers: FunnelProspectAnswersDto;
};

/**
 * Un dato de "Datos del prospecto": su etiqueta y su texto (`null` → "Sin dato"). Con `href`, el texto es un link que
 * abre en pestaña nueva ("Ver en mapa"); `note` es un aviso corto al lado ("fuera de la ciudad que eligió") (spec-28).
 */
export type FunnelAnswerRow = {
  label: string;
  value: string | null;
  href?: string | undefined;
  note?: string | undefined;
};

/** Entrada de `amountText`: una cantidad en pesos, si la contestó. */
export type FunnelMoneyInput = {
  amount: number | null;
};

/** Entrada de `termText`: el plazo en semanas, si lo contestó. */
export type FunnelTermInput = {
  termWeeks: number | null;
};

/** Entrada de `yesNoText`: una respuesta de sí o no, si la dio. */
export type FunnelYesNoInput = {
  answer: boolean | null;
};

/** Entrada de `radioOptionClass`: si la opción está elegida. */
export type RadioOptionClassInput = {
  checked: boolean;
};

/** Props de la vista: la sesión (para el chat), el estado de la pantalla y el de "Bloquear" / "Desbloquear" (spec-35). */
export type FunnelContactViewProps = ApiAccessInput & {
  screen: FunnelScreenState;
  contactBlock: ContactBlockState;
};

/**
 * Props de la barra superior: la tarjeta (si ya cargó), volver y las acciones "Mover a…", "Atendido" y "Bloquear" /
 * "Desbloquear" (spec-35).
 */
export type FunnelContactBarProps = Pick<FunnelCardActions, 'onOpenMove' | 'onOpenAttended'> & {
  card: FunnelCardDto | null;
  onBack: () => void;
  onOpenBlock: ContactBlockState['open'];
};

/** Props de las pestañas del celular: la elegida y cómo elegir. */
export type FunnelContactTabsProps = FunnelContactPaneInput & {
  onSelect: (input: FunnelContactPaneInput) => void;
};

/** Props de la columna de la ficha: lo cargado, el error y "Atendido" (botón grande al final en el celular). */
export type FunnelContactFichaProps = FunnelContactFichaActions & {
  detail: FunnelLeadDetailDto | null;
  error: string | null;
};

/**
 * Lo que la ficha necesita además de sus datos: "Atendido", la sesión (fotos), abrir "Confirmar cita" (spec-31) y
 * abrir "Reagendar" (spec-45).
 */
export type FunnelContactFichaActions = ApiAccessInput &
  Pick<FunnelCardActions, 'onOpenAttended'> &
  Pick<FunnelConfirmVisitState, 'open'> & {
    openReschedule: FunnelRescheduleState['open'];
  };

/** Props de lo ya cargado de la ficha. */
export type FunnelContactBodyProps = FunnelContactFichaActions & {
  detail: FunnelLeadDetailDto;
};

/**
 * Props de la sección "Solicitud" de la ficha (spec-31): la tarjeta, su solicitud, la sesión, "Confirmar cita" y
 * "Reagendar" (spec-45).
 */
export type FunnelApplicationSectionProps = ApiAccessInput &
  FunnelCardInput &
  Pick<FunnelContactFichaActions, 'open' | 'openReschedule'> & {
    application: FunnelApplicationDto;
  };

/** Props de la columna del chat: la sesión, la ficha (si ya cargó) y cómo volver a la ficha en el celular. */
export type FunnelChatColumnProps = ApiAccessInput & {
  detail: FunnelLeadDetailDto | null;
  onShowFicha: () => void;
};

/** Props del encabezado de la ficha. */
export type FunnelContactHeaderProps = FunnelCardInput & {
  /** Monto autorizado y frecuencia de cuando se colocó (spec-46); `null` si nunca. */
  placed: FunnelPlacedDto | null;
};

/** Props del avatar: el nombre (o número) de la persona. */
export type FunnelAvatarProps = {
  name: string;
};

/** Props del recuadro de atención. */
export type FunnelAttentionBoxProps = FunnelAttentionInput;

/** Props de "Datos del prospecto" y de sus secciones. */
export type FunnelProspectAnswersProps = FunnelAnswersInput;

/** Props de una sección con ícono y título ("Ubicación", "Negocio", "Historial"). */
export type FunnelInfoSectionProps = {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
};

/** Props de una lista de datos (etiqueta y texto). */
export type FunnelAnswerRowsProps = {
  rows: readonly FunnelAnswerRow[];
};

/** Props de la lista tipo recibo del crédito (spec-14 A6a): sus filas "Monto", "Plazo" y "Pago semanal". */
export type FunnelLoanReceiptProps = {
  rows: readonly FunnelAnswerRow[];
};

/** Props de la etiqueta de cobertura. */
export type FunnelCoverageChipProps = {
  kind: CoverageKind | null;
};

/** Props de "Campaña:": la frase de su última campaña. */
export type FunnelCampaignChipProps = {
  keyword: string;
};

/** Props del botón "Mover a…": la tarjeta y cómo abrir el diálogo. */
export type FunnelMoveButtonProps = FunnelCardInput & Pick<FunnelCardActions, 'onOpenMove'>;

/** Props del botón "Atendido": la tarjeta en atención y cómo abrir el diálogo. */
export type FunnelAttendedButtonProps = FunnelOpenAttendedInput & Pick<FunnelCardActions, 'onOpenAttended'>;
