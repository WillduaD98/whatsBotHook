// Types del diálogo reutilizable de las pantallas nuevas (spec-14: `<dialog>` nativo con `showModal()`, accesible), de
// sus botones Cancelar / confirmar y del envío al servidor desde un diálogo. Solo types (§25).
import type { ReactNode } from 'react';
import type { ApiOutcome, ApiRejection } from './api.types';

/** Props del diálogo: si está abierto, su título (lo lee el lector de pantalla), cómo se cierra y su contenido. */
export type DialogProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/**
 * Props de los botones de un diálogo: Cancelar y el de confirmar, con su texto y el que lleva mientras se manda, si se
 * está mandando y si todavía no se puede confirmar.
 */
export type DialogActionsProps = {
  confirmLabel: string;
  savingLabel: string;
  saving: boolean;
  disabled: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
};

/**
 * Props de la ventana "Reagendar" compartida (visitas, spec-45; citas de renovación, spec-55 E3c): si está abierta, su
 * título, el nombre del selector para el lector de pantalla, el día elegido, el envío, el texto del rechazo y cerrar.
 */
export type RescheduleDialogProps = {
  open: boolean;
  title: string;
  dayLabel: string;
  day: string;
  setDay: (day: string) => void;
  saving: boolean;
  error: string | null;
  close: () => void;
  submit: () => Promise<void>;
};

/** Respuesta de lo que manda un diálogo: hecho (con su dato), sesión vencida o rechazado por el servidor con su texto. */
export type DialogSubmitOutcome<TData> = ApiOutcome<TData> | ApiRejection;

/** Entrada de `useDialogSubmit`: qué hacer si la sesión vence y el texto si falla sin mensaje del servidor. */
export type DialogSubmitHookInput = {
  onUnauthorized: () => void;
  fallbackMessage: string;
};

/** Entrada de `onDone`: el dato que regresó el servidor. */
export type DialogSubmitDoneInput<TData> = {
  data: TData;
};

/** Entrada de `run`: la llamada al servidor y qué hacer cuando sale bien. */
export type DialogSubmitRunInput<TData> = {
  send: () => Promise<DialogSubmitOutcome<TData>>;
  onDone: (input: DialogSubmitDoneInput<TData>) => void;
};

/** Estado del envío de un diálogo: si se está mandando, el error para mostrar, cómo limpiarlo y cómo mandar. */
export type DialogSubmitState = {
  saving: boolean;
  error: string | null;
  clearError: () => void;
  run: <TData>(input: DialogSubmitRunInput<TData>) => Promise<void>;
};
