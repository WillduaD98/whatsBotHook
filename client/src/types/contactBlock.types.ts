// Types del bloqueo de contactos en el panel (spec-35): lo que manda el servidor (de sus schemas de Zod), lo que se le
// manda al bloquear y desbloquear, las entradas de lib/contactBlock.ts y lib/contactBlockActions.ts, el estado de los
// hooks y las props de las piezas (sello, botones, diálogo, historial y aviso de morosos detectados). Solo types (§25).
import type { z } from 'zod';
import type { contactBlockChangeSchema, contactBlockDtoSchema, contactBlockReasonSchema } from '../schemas/contactBlock.schema';
import type { autoBlockNoticeSchema } from '../schemas/funnel.schema';
import type { ApiAccessInput, ApiOutcome, ApiRejection } from './api.types';
import type { FunnelCardDto, FunnelCardInput, FunnelContactTarget, FunnelLeadDetailDto, FunnelLeadDetailInput } from './funnel.types';

/** Motivo de un bloqueo: cliente moroso o sospecha de fraude. */
export type ContactBlockReason = z.output<typeof contactBlockReasonSchema>;

/** El bloqueo activo de un contacto, para su sello rojo. */
export type ContactBlockDto = z.output<typeof contactBlockDtoSchema>;

/** Un bloqueo, desbloqueo o marca de atención del historial de la ficha. */
export type ContactBlockChangeDto = z.output<typeof contactBlockChangeSchema>;

/** Respuesta del aviso de morosos detectados: cuántos y, de cada uno, lo que hizo la detección y su tarjeta. */
export type AutoBlockNoticeDto = z.output<typeof autoBlockNoticeSchema>;

/** Tono del sello de la tarjeta y la ficha: el de bloqueo (rojo) o el de la marca de atención (ámbar). */
export type ContactSealTone = 'BLOCK' | 'ATTENTION';

/** El sello de la tarjeta y la ficha: rojo si está bloqueado, de atención si solo tiene la marca; y su texto. */
export type ContactSeal = {
  tone: ContactSealTone;
  text: string;
};

/** Qué se hace con el contacto: bloquearlo o quitarle el bloqueo. */
export type ContactBlockAction = 'block' | 'unblock';

/** Entrada del texto del sello: el bloqueo activo. */
export type ContactBlockSealInput = {
  block: ContactBlockDto;
};

/** Entrada de los textos de un renglón del historial de bloqueos: el cambio. */
export type ContactBlockChangeInput = {
  change: ContactBlockChangeDto;
};

/** Entrada del resumen del aviso de morosos detectados. */
export type AutoBlockNoticeTextInput = {
  notice: AutoBlockNoticeDto;
};

/** Body de "Bloquear": el motivo y, si se escribió, la nota interna. */
export type ContactBlockBody = {
  reason: ContactBlockReason;
  note?: string;
};

/** Body de "Desbloquear": la nota interna, si se escribió. */
export type ContactUnblockBody = {
  note?: string;
};

/** Lo que se manda: bloquear (con su body) o desbloquear (con el suyo). */
export type ContactBlockRequest = { action: 'block'; body: ContactBlockBody } | { action: 'unblock'; body: ContactUnblockBody };

/** Entrada de `sendContactBlock`: la sesión, a quién (su persona del embudo o su conversación) y qué se manda. */
export type ContactBlockRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  target: FunnelContactTarget;
  request: ContactBlockRequest;
};

/** Resultado de bloquear o desbloquear: la ficha nueva, sesión vencida o el texto del rechazo del servidor (409). */
export type ContactBlockOutcome = ApiOutcome<FunnelLeadDetailDto> | ApiRejection;

/** Entrada de `toContactBlockRequest`: lo elegido en el diálogo. */
export type ContactBlockRequestFromPendingInput = {
  pending: ContactBlockPending;
};

/** Entrada de `fetchAutoBlockNotice`: la sesión. */
export type AutoBlockNoticeRequestInput = Pick<ApiAccessInput, 'authToken'>;

/** El diálogo abierto: la tarjeta, si bloquea o desbloquea, el motivo elegido (solo al bloquear) y la nota escrita. */
export type ContactBlockPending = {
  card: FunnelCardDto;
  action: ContactBlockAction;
  reason: ContactBlockReason | null;
  note: string;
};

/** Entrada de abrir el diálogo: la tarjeta y la acción. */
export type ContactBlockOpenInput = FunnelCardInput & {
  action: ContactBlockAction;
};

/** Entrada de elegir el motivo en el diálogo. */
export type ContactBlockReasonInput = {
  reason: ContactBlockReason;
};

/** Entrada de escribir la nota en el diálogo. */
export type ContactBlockNoteInput = {
  note: string;
};

/** Entrada de `useContactBlock`: la sesión y qué hacer con la ficha nueva. */
export type ContactBlockHookInput = ApiAccessInput & {
  onDone: (input: FunnelLeadDetailInput) => void;
};

/** Estado de "Bloquear" / "Desbloquear": lo abierto, el envío, el error del servidor y las acciones del diálogo. */
export type ContactBlockState = {
  pending: ContactBlockPending | null;
  saving: boolean;
  error: string | null;
  open: (input: ContactBlockOpenInput) => void;
  chooseReason: (input: ContactBlockReasonInput) => void;
  writeNote: (input: ContactBlockNoteInput) => void;
  close: () => void;
  confirm: () => Promise<void>;
};

/** Entrada de `useAutoBlockNotice`: la sesión. */
export type AutoBlockNoticeHookInput = ApiAccessInput;

/** El aviso de morosos detectados, o `null` mientras carga o si falló. */
export type AutoBlockNoticeState = AutoBlockNoticeDto | null;

/** Props del sello de la tarjeta y la ficha: la tarjeta (sin bloqueo ni marca de atención no se muestra). */
export type ContactBlockSealProps = FunnelCardInput;

/** Props del botón "Bloquear" / "Desbloquear" de la barra: la tarjeta y abrir el diálogo. */
export type ContactBlockButtonProps = FunnelCardInput & Pick<ContactBlockState, 'open'>;

/** Props del diálogo: el estado de "Bloquear" / "Desbloquear". */
export type ContactBlockDialogProps = {
  contactBlock: ContactBlockState;
};

/** Props de los campos del diálogo: lo abierto y cómo cambiarlo. */
export type ContactBlockFieldsProps = Pick<ContactBlockState, 'chooseReason' | 'writeNote'> & {
  pending: ContactBlockPending;
};

/** Props del historial de bloqueos de la ficha: los cambios, lo más reciente primero. */
export type ContactBlockHistoryProps = {
  changes: readonly ContactBlockChangeDto[];
};

/** Props del aviso de morosos detectados: el aviso y abrir la ficha de una tarjeta. */
export type AutoBlockNoticeProps = {
  notice: AutoBlockNoticeState;
  onOpenDetail: (input: FunnelCardInput) => void;
};
