// Types de "Cita confirmada" (spec-12; desde spec-36 se confirma desde la ficha del embudo): lo que manda el panel al
// confirmar la visita, lo que se lee de la BD para la ventana de 24 h, los campos de la solicitud que muestra la ficha
// (spec-31) y lo que sale al panel (DTO sin `_id` ni `__v`, fechas ISO). Solo types (§2).
import type { z } from "zod";
import type { prospectConfirmBodySchema } from "../schemas/prospectConfirm.schema.js";
import type { AuthUser } from "./auth.types.js";
import type { CalendarDay } from "./date.types.js";
import type { InvalidDataCode } from "./domainError.types.js";
import type { ConversationLean } from "./conversation.types.js";
import type { ProspectAddressProof, ProspectLean, ProspectPhoto } from "./prospect.types.js";

/** Código de cada error del panel de solicitudes (texto y código HTTP en errors/ProspectPanelErrores.ts). */
export type ProspectPanelErrorCode =
  | InvalidDataCode
  | "DIA_PASADO"
  | "SOLICITUD_NO_ENCONTRADA"
  | "YA_ATENDIDA"
  | "VENTANA_CERRADA";

/** Entrada de `ProspectPanelError`: qué desenlace de error fue (de él salen el texto y el código HTTP). */
export type ProspectPanelErrorInput = {
  prospectPanelCode: ProspectPanelErrorCode;
};

/** Body de "Cita confirmada", ya validado: el día de la visita (`YYYY-MM-DD`). */
export type ProspectConfirmBody = z.output<typeof prospectConfirmBodySchema>;

/** Entrada de `toProspectConfirmBody`: el body crudo. */
export type ProspectConfirmBodyInput = {
  body: unknown;
};

/** Entrada de `confirmProspectVisit`: qué solicitud, el día, quién confirma (del token) y el momento actual. */
export type ConfirmProspectVisitInput = {
  id: string;
  visitDate: CalendarDay;
  actor: AuthUser["username"];
  now: Date;
};

/** Entrada de `isFreeTextWindowOpen`: el último mensaje del prospecto (si se sabe) y el momento actual. */
export type FreeTextWindowInput = {
  lastUserInteractionAt: Date | null;
  now: Date;
};

/** Entrada de `sendVisitConfirmedOrRevert`: la solicitud ya confirmada, el día y la hora exacta de la confirmación. */
export type VisitConfirmedSendInput = {
  prospect: ProspectLean;
  visitDate: CalendarDay;
  confirmedAt: Date;
};

/** Último mensaje del prospecto, leído de su conversación. */
export type ConversationWindowLean = Pick<ConversationLean, "waId" | "lastUserInteractionAt">;

/** Entrada de `findProspectByIdOrThrow`: el id que viene en la ruta (sin revisar su forma). */
export type ProspectIdInput = {
  id: string;
};

/** Entrada de `toIsoOrNull`: una fecha guardada, si la hay. */
export type OptionalDateInput = {
  date: Date | null | undefined;
};

/** Entrada de `toProspectFileDto`: una foto o el comprobante guardados. */
export type ProspectFileDtoInput = {
  file: ProspectFileDto;
};

/** Entrada de `revertConfirmedVisit`: la solicitud y la hora exacta de la confirmación que se deshace. */
export type RevertConfirmedVisitInput = {
  prospectId: ProspectLean["_id"];
  confirmedAt: Date;
};

/**
 * Lo que se lee de la solicitud para sus campos compartidos (spec-31): id, nombre completo, marcas, fotos y
 * comprobante, y la hora de su último mensaje (de su conversación).
 */
export type ProspectApplicationFieldsInput = {
  prospect: Pick<ProspectLean, "_id" | "fullName" | "flags" | "businessPhotos" | "addressProof">;
  lastUserInteractionAt: Date | null | undefined;
};

/** Entrada de `toConfirmedProspectDto`: la solicitud ya confirmada. */
export type ConfirmedProspectDtoInput = {
  prospect: ProspectLean;
};

/** Archivo del prospecto como sale al panel: la ruta privada (se pide con sesión) y su tipo real. */
export type ProspectFileDto = Pick<ProspectPhoto | ProspectAddressProof, "mediaUrl" | "kind">;

/**
 * Los campos de la solicitud que muestra la ficha del embudo (spec-31): id, nombre completo, marcas, fotos,
 * comprobante y la hora de su último mensaje (ISO).
 */
export type ProspectApplicationFields = {
  id: string;
  fullName: string | null;
  flags: ProspectLean["flags"];
  businessPhotos: ProspectFileDto[];
  addressProof: ProspectFileDto | null;
  lastUserInteractionAt: string | null;
};

/** La solicitud confirmada como sale al panel. */
export type ConfirmedProspectDto = {
  id: string;
  outcome: ProspectLean["outcome"];
  visitDate: CalendarDay | null;
  confirmedBy: AuthUser["username"] | null;
  confirmedAt: string | null;
};
