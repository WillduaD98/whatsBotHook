// Types del bot de prospectos (spec-11, parte 1): pasos, marcas y desenlaces (derivados de shared/prospect.constants),
// lo guardado en `Prospect`, la respuesta que manda, las opciones de sus listas y las entradas de cada pieza del flujo.
// Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { ProspectAddressProofSchema, ProspectPhotoSchema, ProspectSchema } from "../models/Prospect.js";
import type {
  ADDRESS_PROOF_KINDS,
  BUSINESS_AGES,
  BUSINESS_PHOTO_KINDS,
  OFFERED_OPEN_DAYS,
  OPEN_DAYS,
  PROSPECT_AMOUNTS,
  PROSPECT_FLAGS,
  PROSPECT_OUTCOMES,
  PROSPECT_ROW_PREFIXES,
  PROSPECT_STEPS
} from "../shared/prospect.constants.js";
import type { PlazoSemanas } from "./clienteCredito.types.js";
import type { ActiveCoverage, CoverageAreaLean, CoverageCityLean, CoverageKind, CoverageStateLean, GeoPoint } from "./coverage.types.js";
import type { FlowStepResult } from "./flow.types.js";
import type { IncomingMessageContext } from "./incomingMessage.types.js";
import type { IncomingContent, SendOptions, WaId } from "./whatsapp.types.js";

// --- Valores con nombre ---

/** Paso del flujo en el que va el prospecto (§16 regla 9: lista cerrada con transiciones explícitas). */
export type ProspectStep = (typeof PROSPECT_STEPS)[number];

/** Marca del expediente (`NEGOCIO_MENOS_6_MESES`, `OTRA_ACTIVIDAD`, `UBICACION_FUERA_DE_CIUDAD`). */
export type ProspectFlag = (typeof PROSPECT_FLAGS)[number];

/** Cómo va o cómo terminó el prospecto (`EN_CURSO`, `SIN_COBERTURA_ZONA`, `POR_CONFIRMAR`…). */
export type ProspectOutcome = (typeof PROSPECT_OUTCOMES)[number];

/** Respuesta de "¿Cuánto tiempo tiene tu negocio?" (T3). */
export type BusinessAge = (typeof BUSINESS_AGES)[number];

/** Monto de la calculadora (T8), en pesos. */
export type ProspectAmount = (typeof PROSPECT_AMOUNTS)[number];

/** Respuesta de "¿Qué días abre tu negocio?" (N2, spec-12). */
export type OpenDays = (typeof OPEN_DAYS)[number];

/** Respuesta de N2 que ofrece la lista hoy (spec-20): sin `OTROS_DIAS`, que solo queda en prospectos viejos. */
export type OfferedOpenDays = (typeof OFFERED_OPEN_DAYS)[number];

/** Entrada de `isDisqualifyingOpenDays`: los días que eligió en N2. */
export type OpenDaysInput = {
  openDays: OfferedOpenDays;
};

/** Tipo real de una foto del negocio (F1): imagen. */
export type BusinessPhotoKind = (typeof BUSINESS_PHOTO_KINDS)[number];

/** Tipo real del comprobante de domicilio (D2): imagen o PDF. */
export type AddressProofKind = (typeof ADDRESS_PROOF_KINDS)[number];

/** Prefijo de los ids de una lista del flujo (`PRS_STATE_`, `PRS_CITY_`, `PRS_AGE_`, `PRS_AMOUNT_`, `PRS_TERM_`). */
export type ProspectRowPrefix = (typeof PROSPECT_ROW_PREFIXES)[keyof typeof PROSPECT_ROW_PREFIXES];

// --- Persistencia ---

/** Una foto del negocio guardada en el prospecto (archivo, huella sha256 y tipo real; spec-12). */
export type ProspectPhoto = InferSchemaType<typeof ProspectPhotoSchema>;

/** Comprobante de domicilio guardado en el prospecto (archivo y tipo real; spec-12). */
export type ProspectAddressProof = InferSchemaType<typeof ProspectAddressProofSchema>;

/**
 * Prospecto guardado, tal como lo devuelve `.lean()`: los subdocumentos son objetos y arreglos planos (no el
 * `DocumentArray` de Mongoose que daría `InferSchemaType`).
 */
export type ProspectLean = Omit<InferSchemaType<typeof ProspectSchema>, "businessPhotos" | "addressProof"> & {
  _id: Types.ObjectId;
  businessPhotos: ProspectPhoto[];
  addressProof?: ProspectAddressProof | null;
};

/** Datos del prospecto que cambian al avanzar o terminar un paso (nunca `waId`, `step` ni `flags`: los pone el service). */
export type ProspectAnswersPatch = Partial<
  Pick<
    ProspectLean,
    | "hasBusiness"
    | "businessAge"
    | "isMainActivity"
    | "stateId"
    | "cityId"
    | "otherStateText"
    | "otherCityText"
    | "privacyAcceptedAt"
    | "location"
    | "coverageKind"
    | "matchedCircleId"
    | "amount"
    | "termWeeks"
    | "weeklyPayment"
    | "businessDescription"
    | "openDays"
    | "fullName"
    | "addressProof"
  >
>;

/**
 * Lo que guarda un cambio de paso: las respuestas y, al terminar o mandar la solicitud, el desenlace y la fecha
 * (`submittedAt` en C1).
 */
export type ProspectStepPatch = ProspectAnswersPatch & Partial<Pick<ProspectLean, "outcome" | "finishedAt" | "submittedAt">>;

/** Campo donde se guarda lo que escribió en "Otro estado" (T5b) u "Otra ciudad" (T6b). */
export type OtherPlaceField = Extract<keyof ProspectAnswersPatch, "otherStateText" | "otherCityText">;

/** Entrada de `findProspect` y `restartProspect`: el teléfono del prospecto. */
export type ProspectLookupInput = {
  waId: WaId;
};

/** Entrada de `closeProspectForBlock` (spec-35): de quién es y el momento del bloqueo (de ahí sale el "hoy" de la visita). */
export type ProspectBlockCloseInput = {
  waId: WaId;
  at: Date;
};

/**
 * Entrada de `closableProspectFilter`: de quién es la solicitud y el momento del cierre (de ahí sale el "hoy" de la
 * visita). La usan el cierre por bloqueo (spec-35) y el de "No cumplió condiciones" (spec-44).
 */
export type ClosableProspectFilterInput = {
  waId: WaId;
  at: Date;
};

/** Lo que se lee del prospecto que cerró el bloqueo: cómo iba antes de cerrarse. */
export type ProspectOutcomeLean = Pick<ProspectLean, "outcome">;

/** Entrada de `isAllowedProspectTransition`: de qué paso a qué paso. */
export type ProspectTransitionInput = {
  from: ProspectStep;
  to: ProspectStep;
};

/**
 * Entrada de `advanceProspect`: el prospecto, el paso en que debe estar (si ya no está ahí, no se cambia nada), el
 * paso siguiente, los datos que se guardan y las marcas que se agregan.
 */
export type ProspectAdvanceInput = ProspectLookupInput &
  ProspectTransitionInput & {
    set?: ProspectStepPatch | undefined;
    flags?: readonly ProspectFlag[] | undefined;
  };

/** Entrada de `finishProspect`: como avanzar, pero a `DONE` con su desenlace. */
export type ProspectFinishInput = ProspectLookupInput & {
  from: ProspectStep;
  outcome: ProspectOutcome;
  set?: ProspectAnswersPatch | undefined;
  flags?: readonly ProspectFlag[] | undefined;
};

// --- Cobertura que ve el prospecto ---

/** Entrada de `selectableStates` y `effectiveCircles`: la cobertura activa. */
export type ActiveCoverageInput = {
  coverage: ActiveCoverage;
};

/** Entrada de `selectableCities`: la cobertura activa y el estado elegido. */
export type SelectableCitiesInput = ActiveCoverageInput & {
  stateId: Types.ObjectId | null | undefined;
};

/** Entrada de `classifyProspectLocation`: la cobertura activa, la ubicación y la ciudad que eligió. */
export type ProspectLocationClassifyInput = ActiveCoverageInput & {
  location: GeoPoint;
  cityId: Types.ObjectId | null | undefined;
};

/**
 * Clasificación de la ubicación del prospecto: el tipo de zona, el círculo que lo decidió (`null` fuera de todos) y si
 * ninguno de los círculos que la contienen es de la ciudad que eligió (marca `UBICACION_FUERA_DE_CIUDAD`).
 */
export type ProspectLocationOutcome = {
  kind: CoverageKind;
  matchedCircleId: Types.ObjectId | null;
  outsideChosenCity: boolean;
};

// --- Mensajes ---

/** Valor de una opción de lista dentro de su id (la respuesta, los pesos, las semanas o el id del estado/ciudad). */
export type ReplyRowValue = string | number;

/** Entrada de `replyRowId`: el prefijo de la lista y el valor de la opción. */
export type ReplyRowIdInput = {
  prefix: ProspectRowPrefix;
  value: ReplyRowValue;
};

/**
 * Una opción de una lista del flujo: el valor que va en su id, lo que representa (la respuesta, el monto, el estado…),
 * su título y, si hace falta, su descripción.
 */
export type ReplyOption<TItem> = {
  key: ReplyRowValue;
  item: TItem;
  title: string;
  description?: string;
};

/** Entrada de `toListRows`: el prefijo de la lista y sus opciones. */
export type ReplyOptionsInput<TItem> = {
  prefix: ProspectRowPrefix;
  options: readonly ReplyOption<TItem>[];
};

/** Entrada de las lecturas de un botón o una opción de lista: el id que mandó Meta, si vino. */
export type ProspectReplyIdInput = {
  buttonId: IncomingContent["interactiveBtnId"];
};

/** Entrada de `itemFromReply`: la lista que se ofreció y el id que mandó Meta. */
export type ItemFromReplyInput<TItem> = ReplyOptionsInput<TItem> & ProspectReplyIdInput;

/** Entrada de `areaOptions`: los estados o ciudades que se ofrecen. */
export type AreaOptionsInput<TArea extends CoverageAreaLean> = {
  areas: readonly TArea[];
};

/** Entrada de `buildStateList` y `stateFromReply`: los estados que se ofrecen. */
export type StateListInput = {
  states: readonly CoverageStateLean[];
};

/** Entrada de `buildCityList` y `cityFromReply`: las ciudades que se ofrecen. */
export type CityListInput = {
  cities: readonly CoverageCityLean[];
};

/** Entrada de `stateFromReply`: los estados que se ofrecieron y el id que mandó Meta. */
export type StateFromReplyInput = StateListInput & ProspectReplyIdInput;

/** Entrada de `cityFromReply`: las ciudades que se ofrecieron y el id que mandó Meta. */
export type CityFromReplyInput = CityListInput & ProspectReplyIdInput;

/** Entrada de `buildResultText` y `estimateWeeklyPayment`: el monto y el plazo elegidos. */
export type ProspectEstimateInput = {
  amount: number;
  termWeeks: PlazoSemanas;
};

/**
 * Valor del CAT tal como se muestra en T10, antes del "%" ("85.3"): texto sin formateo, lo escribe WD. Mientras no
 * esté, es un placeholder ("[CAT_8_SEMANAS]") que bloquea el deploy.
 */
export type CatDisplayValue = string;

/** CAT de T10 por plazo: uno por cada plazo de `PLAZOS_SEMANAS` (el compilador marca si falta alguno). */
export type ResultCatByTerm = Readonly<Record<PlazoSemanas, CatDisplayValue>>;

/** Entrada de `buildResultText`: el monto, el plazo y el pago semanal ya calculado. */
export type ResultTextInput = ProspectEstimateInput & {
  weeklyPayment: number;
};

/** Entrada de `toProspectFreeText`: lo que escribió el prospecto y el tope de su campo (de limits.constants). */
export type ProspectFreeTextInput = {
  text: string;
  maxLength: number;
};

// --- Flujo ---

/**
 * Lo que mandó el prospecto (texto, botón o media): con esto decide cada paso. Sale de `IncomingContent`; `mediaUrl`
 * es la foto o el documento ya descargado (fotos y comprobante, spec-12).
 */
export type ProspectReply = Pick<IncomingContent, "type" | "text"> & {
  buttonId: IncomingContent["interactiveBtnId"];
  mediaUrl: IncomingMessageContext["mediaUrl"];
};

/** Con quién habla el flujo, por qué número de WhatsApp contesta y cómo está guardado el prospecto. */
export type ProspectFlowContext = {
  waId: WaId;
  opts: SendOptions;
  prospect: ProspectLean;
};

/** Entrada de las piezas que solo necesitan el contexto del flujo (preguntar, repetir, entrar a la parte 2). */
export type ProspectFlowInput = {
  flow: ProspectFlowContext;
};

/** Entrada de cada paso del flujo: el contexto y lo que mandó el prospecto. */
export type ProspectStepInput = ProspectFlowInput & {
  reply: ProspectReply;
};

/** Un paso del flujo: contesta lo que mandó el prospecto. */
export type ProspectStepHandler = (input: ProspectStepInput) => Promise<FlowStepResult>;

/** Manda la pregunta de un paso (o nada, si el paso no pregunta). */
export type ProspectQuestion = (input: ProspectFlowInput) => Promise<void>;

/** Entrada de `askProspectStep`: el contexto y el paso cuya pregunta se manda. */
export type AskProspectStepInput = ProspectFlowInput & {
  step: ProspectStep;
};

/** Entrada de `moveProspect`: el contexto, el paso siguiente, los datos que se guardan y las marcas que se agregan. */
export type MoveProspectInput = ProspectFlowInput & {
  to: ProspectStep;
  set?: ProspectAnswersPatch;
  flags?: readonly ProspectFlag[];
};

/**
 * Entrada de `endProspect`: el contexto, el desenlace, los datos que se guardan, las marcas que se
 * agregan y el texto de despedida (si lleva).
 */
export type EndProspectInput = ProspectFlowInput & {
  outcome: ProspectOutcome;
  set?: ProspectAnswersPatch;
  flags?: readonly ProspectFlag[];
  text?: string;
};

/**
 * Entrada de `answerOtherPlace` (T5b/T6b): el paso con lo que escribió, en qué campo se guarda y con qué desenlace
 * termina.
 */
export type OtherPlaceAnswerInput = {
  step: ProspectStepInput;
  field: OtherPlaceField;
  outcome: ProspectOutcome;
};

/** Entrada de `enterProspectFlow`: el prospecto y por qué número de WhatsApp se le contesta. */
export type EnterProspectFlowInput = {
  waId: WaId;
  opts: SendOptions;
};

/** Entrada de `resentUpcomingVisit`: el prospecto (o `null` si nunca entró), el número que contesta y su solicitud. */
export type ResendVisitInput = EnterProspectFlowInput & {
  prospect: ProspectLean | null;
};

/** Entrada de `handleProspectFlow`: el prospecto, el número que contesta y lo que mandó. */
export type HandleProspectFlowInput = EnterProspectFlowInput & {
  reply: ProspectReply;
};

/** Entrada de `handleProspectLocation`: el prospecto, el número que contesta y la ubicación que compartió. */
export type ProspectLocationInput = EnterProspectFlowInput & {
  location: GeoPoint;
};

/** Entrada de `receiveProspectLocation`: el contexto y la ubicación que compartió. */
export type ReceiveProspectLocationInput = ProspectFlowInput & {
  location: GeoPoint;
};

/** Entrada del envío de "pedir ubicación" (T7/T7b): a quién, el texto y por qué número. */
export type LocationRequestInput = {
  waId: WaId;
  body: string;
  opts: SendOptions;
};
