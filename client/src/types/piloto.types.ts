// Types del piloto en el panel: las plantillas que el asesor manda desde el chat (ventana "🔥 Piloto") y la pantalla
// 🔥 Piloto (imagen del gancho y citas de renovación). Solo types (§25); sus listas viven en client/src/lib/.
import type { z } from 'zod';
import type { CITA_STATUS_OPTIONS, RENOVACION_CITA_STATUS } from '../lib/citaStatus';
import type { PILOTO_TEMPLATES } from '../lib/pilotoTemplates';
import type { ganchoImagenSchema, renovacionCitaDtoSchema, renovacionCitaListSchema } from '../schemas/piloto.schema';
import type { ApiAccessInput } from './api.types';
import type { AddChatMessage } from './chat.types';

/** Imagen vigente del gancho como la manda el servidor (`url` o `null`). */
export type GanchoImagenDto = z.output<typeof ganchoImagenSchema>;

/** Una cita de renovación como la manda el servidor (DTO de cita, spec-08). */
export type RenovacionCitaDto = z.output<typeof renovacionCitaDtoSchema>;

/** Respuesta de la lista de citas: las citas y su total. */
export type RenovacionCitaListDto = z.output<typeof renovacionCitaListSchema>;

/** Estado de una cita de renovación (`pendiente_confirmacion` o `pendiente_fecha`, mismos que el servidor). */
export type RenovacionCitaStatus = (typeof RENOVACION_CITA_STATUS)[number];

/** Filtro de citas: un estado de cita, o "" para todas. */
export type CitaStatusFilter = (typeof CITA_STATUS_OPTIONS)[number]['value'];

/** Entrada de `citaStatusLabel`: el estado de la cita. */
export type CitaStatusFilterInput = {
  status: CitaStatusFilter;
};

/** Entrada de `toCitaStatusFilter`: el valor elegido en el selector. */
export type CitaStatusValueInput = {
  value: string;
};

/** Entrada de `formatPesos`: el monto. */
export type MontoInput = {
  monto: number;
};

/** Entrada de `fetchGanchoImagen`: con qué sesión se pide. */
export type GanchoImagenRequestInput = Pick<ApiAccessInput, 'authToken'>;

/** Entrada de `uploadGanchoImagen`: la sesión y la imagen nueva. */
export type GanchoImagenUploadInput = GanchoImagenRequestInput & {
  imagen: File;
};

/** Entrada de `fetchCitas`: la sesión y el estado por el que se filtra. */
export type CitasRequestInput = GanchoImagenRequestInput & CitaStatusFilterInput;

/** Lo que entrega `useGanchoImagen`: la imagen vigente, la elegida para subir, el envío y su error. */
export type GanchoImagenState = {
  url: string | null;
  file: File | null;
  setFile: (input: Pick<GanchoImagenUploadInput, 'imagen'> | null) => void;
  uploading: boolean;
  error: string | null;
  upload: () => void;
};

/** Lo que entrega `useCitasRenovacion`: el filtro, las citas, si cargan y su error. */
export type CitasState = {
  status: CitaStatusFilter;
  setStatus: (input: CitaStatusFilterInput) => void;
  citas: RenovacionCitaDto[];
  loading: boolean;
  error: string | null;
};

/** Props de la sección de la imagen del gancho. */
export type GanchoImagenSectionProps = {
  state: GanchoImagenState;
};

/** Props de la sección de citas. */
export type CitasSectionProps = {
  state: CitasState;
};

/** Props de una fila de la tabla de citas. */
export type CitaRowProps = {
  cita: RenovacionCitaDto;
};

/** Una plantilla del piloto con su botón, su ayuda y los datos que pide. */
export type PilotoTemplateOption = (typeof PILOTO_TEMPLATES)[number];

/** Nombre en Meta de una plantilla del piloto. */
export type PilotoTemplateId = PilotoTemplateOption['id'];

/** Un dato que pide alguna plantilla del piloto. */
export type PilotoTemplateField = 'monto' | 'fecha' | 'beneficio';

/** Lo capturado en la ventana del piloto (texto tal cual se escribió). */
export type PilotoTemplateValues = Record<PilotoTemplateField, string>;

/** Props de la ventana del piloto. */
export type PilotoTemplateModalProps = ApiAccessInput & {
  waId: string;
  onClose: () => void;
  onSent: AddChatMessage;
};

/** Entrada de `missingPilotoFieldsMessage`: la plantilla elegida y lo capturado. */
export type PilotoTemplateCheckInput = {
  template: PilotoTemplateOption;
  values: PilotoTemplateValues;
};

/** Entrada de `sendPilotoTemplate`: la sesión, a quién, qué plantilla y sus datos sin espacios a los lados. */
export type PilotoTemplateRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  waId: string;
  plantilla: PilotoTemplateId;
  values: PilotoTemplateValues;
};

/** Lo que entrega `usePilotoTemplate`: la plantilla elegida, lo capturado, el envío y su error. */
export type PilotoTemplateState = {
  template: PilotoTemplateOption;
  selectTemplate: (input: Pick<PilotoTemplateOption, 'id'>) => void;
  values: PilotoTemplateValues;
  updateValues: (input: Partial<PilotoTemplateValues>) => void;
  sending: boolean;
  error: string | null;
  send: () => void;
};

/** Props de las partes de la ventana del piloto. */
export type PilotoTemplatePartProps = {
  state: PilotoTemplateState;
};
