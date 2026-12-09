// Types de la ficha "Detalles del contacto" del embudo (spec-14 A5a): lo que contestó el prospecto ("Datos del
// prospecto"), cómo se lee y cómo sale al panel, y las entradas del armador del detalle (por persona del embudo o por
// conversación). Solo types (§2).
import type { CoverageKind, GeoPoint } from "./coverage.types.js";
import type { CoverageNames } from "./coverageNames.types.js";
import type { ConversationLean } from "./conversation.types.js";
import type { FunnelLeadLean } from "./funnel.types.js";
import type { BusinessAge, OpenDays, ProspectLean } from "./prospect.types.js";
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
