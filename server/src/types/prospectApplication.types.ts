// Types de la parte 2 del bot de prospectos (spec-12): las fotos y el comprobante que manda, los textos que llevan
// datos (F-faltan, C1, C2) y las entradas de sus piezas. Lo común del flujo (pasos, `ProspectLean`, contexto) vive en
// types/prospect.types.ts. Solo types (§2).
import type { Types } from "mongoose";
import type { ProspectFlowInput, ProspectLean, ProspectLookupInput, ProspectPhoto } from "./prospect.types.js";
import type { FileKind } from "./upload.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Huella sha256 de un archivo, en hexadecimal: identifica la misma imagen aunque llegue dos veces. */
export type FileHash = string;

/** Entrada de `addProspectPhoto`: el prospecto y la foto que se agrega. */
export type AddProspectPhotoInput = ProspectLookupInput & {
  photo: ProspectPhoto;
};

/**
 * Resultado de `addProspectPhoto` (§9a): se agregó (con el prospecto como quedó), ya la había mandado (misma huella,
 * se le avisa) o no cuenta por otra razón (ya tenía las 3 o ya no está en fotos: silencio).
 */
export type ProspectPhotoAddOutcome =
  | { kind: "ADDED"; prospect: ProspectLean }
  | { kind: "REPEATED" }
  | { kind: "IGNORED" };

/** Entrada del aviso del barrido: cuántas fotos distintas lleva (1 o 2). */
export type PhotosNoticeTextInput = {
  received: number;
};

/** Un prospecto que encontró el barrido de fotos: solo su id (el reclamo decide quién avisa). */
export type ProspectIdLean = Pick<ProspectLean, "_id">;

/** Prospecto que el barrido de fotos reclama para avisar: a quién y cuántas fotos llevaba al reclamarlo. */
export type ProspectPhotosNoticeLean = Pick<ProspectLean, "_id" | "waId" | "businessPhotos">;

/** Entrada del reclamo de un aviso de fotos: el prospecto encontrado y el corte de "hace al menos 1 minuto". */
export type ProspectPhotosNoticeClaimInput = {
  prospectId: Types.ObjectId;
  cutoff: Date;
};

/** Entrada de la búsqueda del barrido de fotos: el corte de "hace al menos 1 minuto". */
export type ProspectPhotosNoticeFilterInput = {
  cutoff: Date;
};

/** Entrada del aviso inmediato de una foto: el flujo y el texto que se le manda. */
export type ProspectPhotoReplyInput = ProspectFlowInput & {
  text: string;
};

/** Entrada de `isPhotoInOtherApplication` y `markRepeatedPhoto`: el prospecto y la huella de la foto. */
export type ProspectPhotoHashInput = {
  waId: WaId;
  hash: FileHash;
};

/** Entrada de `readProspectMedia`: el archivo guardado (`/uploads/<archivo>`). */
export type ProspectMediaInput = {
  mediaUrl: string;
};

/** Entrada de `receiveBusinessPhoto` y `receiveAddressProof`: el contexto del flujo y el archivo que mandó. */
export type ProspectFileReplyInput = ProspectFlowInput & ProspectMediaInput;

/** Entrada de `upcomingVisitDay`: el prospecto guardado y el momento actual. */
export type UpcomingVisitInput = {
  prospect: ProspectLean;
  now: Date;
};

/** Entrada de `acceptedFileKind`: el tipo real del archivo (o `null` si no se reconoció) y los que acepta el paso. */
export type AcceptedFileKindInput<TKind extends FileKind> = {
  kind: FileKind | null;
  accepted: readonly TKind[];
};

/** Entrada de `buildPhotosMissingText` (F-faltan): cuántas fotos distintas lleva. */
export type PhotosMissingTextInput = {
  received: number;
};

/**
 * Entrada de `buildSubmittedText` (C1): el nombre que escribió en D1 y, si hoy es día no hábil (C1-finde), el próximo
 * día hábil ya escrito en español; `null` en día hábil.
 */
export type SubmittedTextInput = {
  fullName: string;
  nextBusinessDayText: string | null;
};

/** Entrada de `buildVisitConfirmedText` (C2) y `buildVisitRescheduledText`: el día de la visita ya en español. */
export type VisitConfirmedTextInput = {
  visitDayText: string;
};
