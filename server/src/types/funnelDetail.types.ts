// Types de la ficha "Detalles del contacto" del embudo (spec-14 A5a): lo que contestó el prospecto ("Datos del
// prospecto") y su solicitud para confirmar la cita (spec-31), cómo se leen y cómo salen al panel, y las entradas del
// armador del detalle (por persona del embudo o por conversación). Solo types (§2).
import type { CoverageKind, GeoPoint } from "./coverage.types.js";
import type { CoverageNames } from "./coverageNames.types.js";
import type { ConversationLean } from "./conversation.types.js";
import type { FunnelLeadLean } from "./funnel.types.js";
import type { BusinessAge, OpenDays, ProspectLean } from "./prospect.types.js";
import type { ProspectApplicationFields } from "./prospectPanel.types.js";
import type { WaId } from "./whatsapp.types.js";

/**
 * Lo que se lee de `Prospect` para "Datos del prospecto": su lugar, la ubicación de su negocio con sus marcas, su
 * negocio y su crédito. Proyección mínima (§18/§23): ni nombre completo, ni fotos, ni comprobante. De las marcas solo
 * sale al panel si la ubicación cayó fuera de la ciudad que eligió (spec-28).
 */
export type FunnelProspectAnswersLean = Pick<
  ProspectLean,
  | "stateId"
  | "cityId"
  | "otherStateText"
  | "otherCityText"
  | "hasBusiness"
  | "businessDescription"
  | "businessAge"
  | "isMainActivity"
  | "openDays"
  | "amount"
  | "termWeeks"
  | "weeklyPayment"
  | "coverageKind"
  | "location"
  | "flags"
>;

/** Lo que contestó el prospecto, ya leído, con los nombres de su estado y ciudad del catálogo. */
export type FunnelProspectAnswers = {
  prospect: FunnelProspectAnswersLean;
  names: CoverageNames;
};

/**
 * Lo que se lee de `Prospect` para su solicitud en la ficha (spec-31, WD revierte la minimización de spec-14): el id
 * para confirmar, en qué va, nombre completo, marcas, fotos del negocio y comprobante.
 */
export type FunnelApplicationLean = Pick<ProspectLean, "_id" | "outcome" | "fullName" | "flags" | "businessPhotos" | "addressProof">;

/** El prospecto leído en una sola consulta: lo de "Datos del prospecto" y lo de la solicitud. */
export type FunnelProspectReadLean = FunnelProspectAnswersLean & FunnelApplicationLean;

/** Lo del prospecto en la ficha (una sola lectura): sus respuestas con los nombres del catálogo y su solicitud. */
export type FunnelProspectParts = {
  answers: FunnelProspectAnswers;
  application: FunnelApplicationLean;
};

/** Entrada de `toFunnelApplicationDto`: la solicitud y la hora de su último mensaje (para el aviso de 24 h). */
export type FunnelApplicationDtoInput = {
  application: FunnelApplicationLean;
  lastUserInteractionAt: Date | null | undefined;
};

/**
 * La solicitud en la ficha (spec-31): los campos que comparte con `GET /api/prospects` y si se puede confirmar la
 * cita (solo `POR_CONFIRMAR`).
 */
export type FunnelApplicationDto = ProspectApplicationFields & {
  canConfirm: boolean;
};

/** Entrada de `toFunnelProspectAnswersDto`: lo que contestó el prospecto. */
export type FunnelProspectAnswersDtoInput = {
  answers: FunnelProspectAnswers;
};

/**
 * "Datos del prospecto" como los recibe el panel: estado y ciudad (el nombre del catálogo o el texto de "Otro"), su
 * negocio y su crédito. `null` lo que no contestó (el panel muestra "Sin dato"). `businessLocation` es el punto que
 * mandó por WhatsApp (el panel arma el link a Google Maps) y `outsideChosenCity` avisa que cayó fuera de la ciudad que
 * eligió (spec-28).
 */
export type FunnelProspectAnswersDto = {
  stateName: string | null;
  cityName: string | null;
  hasBusiness: boolean | null;
  businessDescription: string | null;
  businessAge: BusinessAge | null;
  isMainActivity: boolean | null;
  openDays: OpenDays | null;
  amount: number | null;
  termWeeks: number | null;
  weeklyPayment: number | null;
  coverageKind: CoverageKind | null;
  businessLocation: GeoPoint | null;
  outsideChosenCity: boolean;
};

/** Teléfono de una conversación (para buscar a su persona del embudo). */
export type ConversationWaIdLean = Pick<ConversationLean, "waId">;

/** Entrada de `readContactDetail`: el teléfono de la persona y su persona del embudo, si está en él. */
export type FunnelContactLookupInput = {
  waId: WaId;
  lead: FunnelLeadLean | null;
};

/** Entrada de `readHistory`: la persona del embudo, si está en él (si no, no tiene historial). */
export type FunnelHistoryInput = {
  lead: FunnelLeadLean | null;
};
