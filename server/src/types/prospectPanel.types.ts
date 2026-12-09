// Types del panel "Solicitudes por confirmar" (spec-12): lo que manda el panel al confirmar la visita, lo que se lee
// de la BD para la lista y lo que sale al panel (DTO sin `_id` ni `__v`, fechas ISO). Solo types (§2).
import type { z } from "zod";
import type { prospectConfirmBodySchema } from "../schemas/prospectConfirm.schema.js";
import type { AuthUser } from "./auth.types.js";
import type { CalendarDay } from "./date.types.js";
import type { InvalidDataCode } from "./domainError.types.js";
import type { WaId } from "./whatsapp.types.js";
import type { CampaignKeywordDisplayText } from "./campaign.types.js";
import type { ConversationLean } from "./conversation.types.js";
import type { CoverageNames } from "./coverageNames.types.js";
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

/** Entrada de `isConfirmWindowOpen`: el último mensaje del prospecto (si se sabe) y el momento actual. */
export type ConfirmWindowInput = {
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

/**
 * Datos de apoyo de la lista, cada uno por su clave (`waId` o el id del estado o ciudad en texto): el último mensaje,
 * la campaña y los nombres de estado y ciudad.
 */
export type PendingProspectLookups = CoverageNames & {
  lastInteractionByWaId: ReadonlyMap<WaId, Date>;
  /** Lo que se muestra de su última campaña: la frase, o la llave si no la tiene o ya no está en el catálogo. */
  campaignByWaId: ReadonlyMap<WaId, CampaignKeywordDisplayText>;
};

/** Entrada de `loadPendingLookups`: las solicitudes de la lista. */
export type PendingProspectListInput = {
  prospects: ProspectLean[];
};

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

/**
 * Lo que devuelve `listPendingProspects`: las solicitudes por confirmar (más viejas primero, hasta el tope), cuántas
 * hay en total y sus datos de apoyo.
 */
export type PendingProspectsData = {
  prospects: ProspectLean[];
  total: number;
  lookups: PendingProspectLookups;
};

/** Entrada de `revertConfirmedVisit`: la solicitud y la hora exacta de la confirmación que se deshace. */
export type RevertConfirmedVisitInput = {
  prospectId: ProspectLean["_id"];
  confirmedAt: Date;
};

/** Entrada de `toPendingProspectDtos`: lo que devolvió `listPendingProspects`, tal cual. */
export type PendingProspectDtosInput = PendingProspectsData;

/**
 * Lo que se lee de la solicitud para sus campos compartidos (spec-31): id, nombre completo, marcas, fotos y
 * comprobante, y la hora de su último mensaje (de su conversación).
 */
export type ProspectApplicationFieldsInput = {
  prospect: Pick<ProspectLean, "_id" | "fullName" | "flags" | "businessPhotos" | "addressProof">;
  lastUserInteractionAt: Date | null | undefined;
};

/** Entrada de `toPendingProspectDto`: una solicitud y los datos de apoyo de la lista. */
export type PendingProspectDtoInput = {
  prospect: ProspectLean;
  lookups: PendingProspectLookups;
};

/** Entrada de `toConfirmedProspectDto`: la solicitud ya confirmada. */
export type ConfirmedProspectDtoInput = {
  prospect: ProspectLean;
};

/** Archivo del prospecto como sale al panel: la ruta privada (se pide con sesión) y su tipo real. */
export type ProspectFileDto = Pick<ProspectPhoto | ProspectAddressProof, "mediaUrl" | "kind">;

/** Una solicitud por confirmar como sale al panel. */
export type PendingProspectDto = {
  id: string;
  waId: WaId;
  fullName: string | null;
  /** La frase de su última campaña (o su llave, como respaldo); `null` si no llegó por campaña. */
  campaignKeyword: CampaignKeywordDisplayText | null;
  stateName: string | null;
  cityName: string | null;
  coverageKind: ProspectLean["coverageKind"] | null;
  flags: ProspectLean["flags"];
  businessDescription: string | null;
  openDays: ProspectLean["openDays"] | null;
  amount: number | null;
  termWeeks: number | null;
  weeklyPayment: number | null;
  businessPhotos: ProspectFileDto[];
  addressProof: ProspectFileDto | null;
  submittedAt: string | null;
  lastUserInteractionAt: string | null;
};

/**
 * Los campos de la solicitud que comparten "Solicitudes por confirmar" y la ficha del embudo (spec-31): id, nombre
 * completo, marcas, fotos, comprobante y la hora de su último mensaje.
 */
export type ProspectApplicationFields = Pick<
  PendingProspectDto,
  "id" | "fullName" | "flags" | "businessPhotos" | "addressProof" | "lastUserInteractionAt"
>;

/** Respuesta de la lista: las solicitudes que se muestran y cuántas hay en total (puede ser más que el tope). */
export type PendingProspectListDto = {
  items: PendingProspectDto[];
  total: number;
};

/** La solicitud confirmada como sale al panel. */
export type ConfirmedProspectDto = {
  id: string;
  outcome: ProspectLean["outcome"];
  visitDate: CalendarDay | null;
  confirmedBy: AuthUser["username"] | null;
  confirmedAt: string | null;
};
