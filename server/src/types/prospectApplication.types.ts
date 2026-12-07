// Types de la parte 2 del bot de prospectos (spec-12): las fotos y el comprobante que manda, los textos que llevan
// datos (F-faltan, C1, C2) y las entradas de sus piezas. Lo común del flujo (pasos, `ProspectLean`, contexto) vive en
// types/prospect.types.ts. Solo types (§2).
import type { WaId } from "../shared/whatsapp.types.js";
import type { ProspectFlowInput, ProspectLean, ProspectLookupInput, ProspectPhoto } from "./prospect.types.js";
import type { FileKind } from "./upload.types.js";

/** Huella sha256 de un archivo, en hexadecimal: identifica la misma imagen aunque llegue dos veces. */
export type FileHash = string;

/** Entrada de `addProspectPhoto`: el prospecto y la foto que se agrega. */
export type AddProspectPhotoInput = ProspectLookupInput & {
  photo: ProspectPhoto;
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

/** Entrada de `buildVisitConfirmedText` (C2): el día de la visita ya escrito en español. */
export type VisitConfirmedTextInput = {
  visitDayText: string;
};
