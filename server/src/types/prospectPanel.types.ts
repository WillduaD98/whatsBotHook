// Types del panel "Solicitudes por confirmar" (spec-12): lo que manda el panel al confirmar la visita, lo que se lee
// de la BD para la lista y lo que sale al panel (DTO sin `_id` ni `__v`, fechas ISO). Solo types (§2).
import type { InferSchemaType } from "mongoose";
import type { z } from "zod";
import type { InvalidDataCode } from "../shared/domainError.types.js";
import type { CampaignTouchSchema } from "../models/CampaignTouch.js";
import type { prospectConfirmBodySchema } from "../schemas/prospectConfirm.schema.js";
import type { CalendarDay } from "../shared/date.types.js";
import type { WaId } from "../shared/whatsapp.types.js";
import type { AuthUser } from "./auth.types.js";
import type { CampaignKeyword } from "./campaign.types.js";
import type { ConversationLean } from "./conversation.types.js";
import type { CoverageStateLean } from "./coverage.types.js";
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

/** Última palabra de campaña con que llegó el prospecto. */
export type CampaignKeywordLean = Pick<InferSchemaType<typeof CampaignTouchSchema>, "waId" | "lastKeyword">;

/** Nombre de un estado o ciudad de la cobertura. */
export type CoverageNameLean = Pick<CoverageStateLean, "_id" | "name">;

/** Datos de apoyo de la lista, cada uno por su clave (`waId` o el id del estado o ciudad en texto). */
export type PendingProspectLookups = {
  lastInteractionByWaId: ReadonlyMap<WaId, Date>;
  campaignByWaId: ReadonlyMap<WaId, CampaignKeyword>;
  stateNames: ReadonlyMap<string, string>;
  cityNames: ReadonlyMap<string, string>;
};

/** Entrada de `catalogIdsOf` y `loadPendingLookups`: las solicitudes de la lista. */
export type PendingProspectListInput = {
  prospects: ProspectLean[];
};

/** Ids (en texto, sin repetir) de los estados y ciudades elegidos de la lista, para pedir sus nombres. */
export type CoverageCatalogIds = {
  stateIds: string[];
  cityIds: string[];
};

/** Entrada de `namesById`: estados o ciudades con su nombre. */
export type CoverageNamesInput = {
  entries: CoverageNameLean[];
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
  campaignKeyword: CampaignKeyword | null;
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
