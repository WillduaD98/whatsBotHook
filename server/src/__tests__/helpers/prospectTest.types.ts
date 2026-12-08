// Types de los tests del flujo de prospectos (spec-11, proyecto vitest "prospectos"). Se derivan de los types de
// producción (`ProspectLean`, `ProspectStep`, `MenuButton`, `WhatsAppListInput`) sin repetir su forma.
import type { MenuButton } from '../../types/whatsapp.types.js';
import type { ActiveCoverage, GeoPoint } from '../../types/coverage.types.js';
import type { ProspectFlag, ProspectLean, ProspectOutcome, ProspectPhoto, ProspectStep, ProspectStepPatch } from '../../types/prospect.types.js';
import type { WhatsAppListInput } from '../../types/whatsapp.types.js';

/** Un mensaje que mandó el bot, en el orden en que salió: texto, botones, lista o "pedir ubicación" (T7/T7b). */
export type SentMessage =
  | { kind: 'text'; text: string }
  | { kind: 'buttons'; body: string; buttons: MenuButton[] }
  | { kind: 'list'; list: WhatsAppListInput }
  | { kind: 'location'; body: string };

/** Un envío con su orden global de llamada (para leer lo que mandó el bot en orden). */
export type OrderedSend = {
  order: number;
  message: SentMessage;
};

/** Entrada de `expectAdvanced`: de qué paso a cuál, lo que se guarda (`$set`) y las marcas que se agregan. */
export type ExpectedAdvanceInput = {
  from: ProspectStep;
  to: ProspectStep;
  set?: ProspectStepPatch;
  flags?: readonly ProspectFlag[] | undefined;
};

/** Entrada de `expectFinished`: desde qué paso, con qué desenlace, lo que se guarda y las marcas. */
export type ExpectedFinishInput = {
  from: ProspectStep;
  outcome: ProspectOutcome;
  set?: ProspectStepPatch;
  flags?: readonly ProspectFlag[];
};

/** Entrada de `tapButton`: el id del botón u opción de lista que tocó y su título (Meta lo manda como texto). */
export type TapButtonInput = {
  buttonId: string;
  title: string;
};

/** Entrada de `typeText`: lo que escribió. */
export type TypeTextInput = {
  text: string;
};

/** Entrada de `givenProspect`: cómo está guardado el prospecto antes del mensaje (`null` = nunca entró). */
export type GivenProspectInput = {
  prospect: ProspectLean | null;
};

/** Entrada de `givenWriteReturns`: lo que devuelve la escritura atómica (`null` = otro mensaje ganó). */
export type GivenWriteInput = {
  prospect: ProspectLean | null;
};

/** Entrada de `givenCoverage`: la cobertura activa que devuelve la BD. */
export type GivenCoverageInput = {
  coverage: ActiveCoverage;
};

/** Entrada de `shareLocation`: la ubicación que compartió por WhatsApp. */
export type ShareLocationInput = {
  location: GeoPoint;
};

/** Entrada de `sendMedia` (spec-12): una foto o un documento, con la ruta privada donde quedó descargado. */
export type SendMediaInput = {
  type: 'image' | 'document';
  /** `undefined`: Meta no dio la media o no se pudo bajar. */
  mediaUrl: string | undefined;
};

/** Entrada de `givenFiles` (spec-12): el contenido de cada archivo ya descargado, por su ruta privada. */
export type GivenFilesInput = {
  files: Readonly<Record<string, Buffer>>;
};

/** Entrada de `c1NonWorkingDayFor` (spec-12): el próximo día hábil ya escrito en español ("lunes 7 de diciembre"). */
export type NonWorkingDayTextInput = {
  nextBusinessDay: string;
};

/** Entrada de `photosMissingFor` (spec-12): cuántas fotos distintas lleva. */
export type PhotosMissingInput = {
  received: number;
};

/** Entrada de `givenNow` (spec-12): el momento ISO que marca el reloj. */
export type GivenNowInput = {
  iso: string;
};

/** Entrada de `expectPhotoPushed` (spec-12): la foto (ruta, huella y tipo) que se intentó guardar. */
export type PhotoPushedInput = {
  photo: ProspectPhoto;
};

/** Entrada de `confirmedAs` (spec-12, panel): el día de la visita que quedó confirmado. */
export type ConfirmedAsInput = {
  visitDate: string;
};

/** Lo que devuelve `Prospect.exists` (spec-12): el id de otra solicitud con esa huella, o `null` si no hay. */
export type ExistingProspectRef = { _id: string } | null;

/** Carpeta que hace de `privateMediaPath` al cargar `readProspectMedia` en prospectMedia.service.test.ts. */
export type ProspectMediaRootInput = {
  privateMediaPath: string;
};

/** Carpeta de uploads a la que apunta `config/paths` en los tests de la imagen del gancho (spec-12 ronda 5a). */
export type GanchoUploadsRootInput = { uploadsPath: string };
