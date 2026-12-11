// Acceso a datos del prospecto (spec-11 y spec-12): leerlo, empezar (o volver a empezar) el flujo, avanzar o terminar
// un paso, cerrarlo porque pasó con una persona o porque se bloqueó el contacto (spec-35), guardar sus fotos y apartar
// la respuesta de 24 h a un cerrado por el bot (spec-43). Cada escritura es una sola operación atómica (§12) y solo
// avanza si el prospecto sigue en el paso que se contestó: si llegan dos mensajes casi juntos, el segundo no pisa al
// primero.
import type { QueryFilter } from "mongoose";
import { isAllowedProspectTransition } from "../mappers/prospect.mapper.js";
import { Prospect } from "../models/Prospect.js";
import { CLOSED_PROSPECT_REPLY_INTERVAL_MS, PROSPECT_PHOTO_COUNT } from "../shared/limits.constants.js";
import {
  PROSPECT_AWAITING_CONFIRMATION,
  PROSPECT_BLOCKED,
  PROSPECT_CLOSED_OUTCOMES,
  PROSPECT_FIRST_STEP,
  PROSPECT_HANDED_TO_PERSON,
  PROSPECT_IN_PROGRESS,
  PROSPECT_VISIT_CONFIRMED,
  REPEATED_PHOTO_FLAG
} from "../shared/prospect.constants.js";
import type { ClosedReplyClaimInput, ProspectClosureLean } from "../types/closedProspect.types.js";
import type {
  ProspectAdvanceInput,
  ClosableProspectFilterInput,
  ProspectBlockCloseInput,
  ProspectFinishInput,
  ProspectLean,
  ProspectLookupInput,
  ProspectOutcome,
  ProspectOutcomeLean
} from "../types/prospect.types.js";
import { claimableSinceFilter } from "../utils/claimWindow.js";
import { todayInMexico } from "../utils/fecha.js";
import type {
  AddProspectPhotoInput,
  ProspectIdLean,
  ProspectPhotoAddOutcome,
  ProspectPhotoHashInput,
  ProspectPhotosNoticeClaimInput,
  ProspectPhotosNoticeFilterInput,
  ProspectPhotosNoticeLean
} from "../types/prospectApplication.types.js";

/** Respuestas que se borran al volver a empezar (`$unset`): el prospecto contesta todo de nuevo. */
const PROSPECT_ANSWERS_RESET = {
  hasBusiness: "",
  businessAge: "",
  isMainActivity: "",
  stateId: "",
  cityId: "",
  otherStateText: "",
  otherCityText: "",
  privacyAcceptedAt: "",
  location: "",
  coverageKind: "",
  matchedCircleId: "",
  amount: "",
  termWeeks: "",
  weeklyPayment: "",
  businessDescription: "",
  openDays: "",
  fullName: "",
  addressProof: "",
  submittedAt: "",
  visitDate: "",
  confirmedBy: "",
  confirmedAt: "",
  finishedAt: "",
  lastPhotoAt: "",
  photosNoticeCount: ""
} as const;

/** Campo de la foto que, si existe, indica que ya hay `PROSPECT_PHOTO_COUNT` fotos (índice de la última). */
const LAST_PHOTO_FIELD = `businessPhotos.${PROSPECT_PHOTO_COUNT - 1}`;

/** El prospecto guardado, o `null` si nunca entró al flujo. */
export async function findProspect(input: ProspectLookupInput): Promise<ProspectLean | null> {
  return Prospect.findOne({ waId: input.waId }).lean<ProspectLean>();
}

/** Solo el desenlace y el aviso del prospecto (spec-43: si es un cerrado y si sus medios se guardan), o `null`. */
export async function findProspectClosure(input: ProspectLookupInput): Promise<ProspectClosureLean | null> {
  return Prospect.findOne({ waId: input.waId }, { outcome: 1, privacyAcceptedAt: 1 }).lean<ProspectClosureLean>();
}

/**
 * Aparta la respuesta a un prospecto cerrado por el bot (spec-43): solo si sigue cerrado y no la recibió en las
 * últimas 24 h, en una sola escritura condicional (una ráfaga de fotos → una sola respuesta). `true` si le toca.
 */
export async function claimClosedReply(input: ClosedReplyClaimInput): Promise<boolean> {
  const { waId, now } = input;
  const window = claimableSinceFilter({ field: "closedReplyAt", now, intervalMs: CLOSED_PROSPECT_REPLY_INTERVAL_MS });
  const result = await Prospect.updateOne(
    { waId, outcome: { $in: [...PROSPECT_CLOSED_OUTCOMES] }, ...window },
    { $set: { closedReplyAt: now } }
  );
  return result.modifiedCount === 1;
}

/**
 * Empieza el flujo desde el primer paso: lo crea si no existe o borra las respuestas y marcas de la vez anterior (el
 * prospecto que terminó o salió vuelve a empezar desde la bienvenida, spec-11).
 */
export async function restartProspect(input: ProspectLookupInput): Promise<ProspectLean> {
  const restarted = await Prospect.findOneAndUpdate(
    { waId: input.waId },
    {
      $set: {
        step: PROSPECT_FIRST_STEP,
        outcome: PROSPECT_IN_PROGRESS,
        flags: [],
        businessPhotos: [],
        startedAt: new Date(),
        closedReplyAt: null
      },
      $unset: PROSPECT_ANSWERS_RESET
    },
    { upsert: true, returnDocument: "after" }
  ).lean<ProspectLean>();
  if (!restarted) throw new Error("Mongo no devolvió el prospecto después del upsert");
  return restarted;
}

/**
 * Pasa del paso `from` al paso `to` guardando los datos y agregando las marcas. Una transición que no está permitida
 * es un error nuestro (§16 regla 9). Devuelve `null` si el prospecto ya no estaba en `from` (otro mensaje ganó).
 */
export async function advanceProspect(input: ProspectAdvanceInput): Promise<ProspectLean | null> {
  const { waId, from, to } = input;
  if (!isAllowedProspectTransition({ from, to })) throw new Error(`Transición de prospecto no permitida: ${from} → ${to}`);
  return Prospect.findOneAndUpdate(
    { waId, step: from, outcome: PROSPECT_IN_PROGRESS },
    { $set: { ...input.set, step: to }, $addToSet: { flags: { $each: [...(input.flags ?? [])] } } },
    { returnDocument: "after" }
  ).lean<ProspectLean>();
}

/**
 * Cierra el prospecto que esté en curso, en el paso que sea, porque la conversación pasó con una persona
 * (`PASO_A_PERSONA`). No es una transición de paso (como reiniciar, es una salida del flujo); si no había prospecto en
 * curso, no cambia nada.
 */
export async function closeProspectForPerson(input: ProspectLookupInput): Promise<void> {
  await Prospect.updateOne(
    { waId: input.waId, outcome: PROSPECT_IN_PROGRESS },
    { $set: { step: "DONE", outcome: PROSPECT_HANDED_TO_PERSON, finishedAt: new Date() } }
  );
}

/**
 * Filtro de una solicitud que todavía se puede cerrar: la que va en curso, la que espera confirmar la visita o la que
 * tiene una visita confirmada que todavía no pasa (una visita que ya pasó queda como estaba). Lo usan el cierre por
 * bloqueo (spec-35) y el de "No cumplió condiciones" (spec-44), cada uno en su escritura condicional.
 */
export function closableProspectFilter(input: ClosableProspectFilterInput): QueryFilter<ProspectLean> {
  return {
    waId: input.waId,
    $or: [
      { outcome: { $in: [PROSPECT_IN_PROGRESS, PROSPECT_AWAITING_CONFIRMATION] } },
      { outcome: PROSPECT_VISIT_CONFIRMED, visitDate: { $gte: todayInMexico({ now: input.at }) } }
    ]
  };
}

/**
 * Cierra la solicitud porque se bloqueó el contacto (spec-35), si todavía se puede cerrar (`closableProspectFilter`).
 * Sale de "Por confirmar" y de los barridos. Una sola escritura condicional (§12). Devuelve cómo iba antes, o `null` si
 * no cerró nada.
 */
export async function closeProspectForBlock(input: ProspectBlockCloseInput): Promise<ProspectOutcome | null> {
  const { waId, at } = input;
  const previous = await Prospect.findOneAndUpdate(
    closableProspectFilter({ waId, at }),
    { $set: { step: "DONE", outcome: PROSPECT_BLOCKED, finishedAt: at } },
    { returnDocument: "before", projection: { outcome: 1 } }
  ).lean<ProspectOutcomeLean>();
  return previous?.outcome ?? null;
}

/**
 * Agrega una foto del negocio (F1) en una sola escritura condicional: solo si sigue en el paso de fotos, si esa huella
 * no está ya en su solicitud (la misma foto no cuenta dos veces) y si aún no tiene las `PROSPECT_PHOTO_COUNT` fotos.
 * En la misma escritura guarda la hora de la foto (`lastPhotoAt`, para el aviso del barrido, spec-20). Si no se
 * agregó, dice si fue porque ya la había mandado (se le avisa) o por otra razón (ya tenía las 3 u otro mensaje ganó:
 * silencio).
 */
export async function addProspectPhoto(input: AddProspectPhotoInput): Promise<ProspectPhotoAddOutcome> {
  const { waId, photo } = input;
  const prospect = await Prospect.findOneAndUpdate(
    { waId, step: "PHOTOS", outcome: PROSPECT_IN_PROGRESS, "businessPhotos.hash": { $ne: photo.hash }, [LAST_PHOTO_FIELD]: { $exists: false } },
    { $push: { businessPhotos: photo }, $set: { lastPhotoAt: new Date() } },
    { returnDocument: "after" }
  ).lean<ProspectLean>();
  if (prospect) return { kind: "ADDED", prospect };
  const repeated = await Prospect.exists({ waId, step: "PHOTOS", outcome: PROSPECT_IN_PROGRESS, "businessPhotos.hash": photo.hash });
  return repeated ? { kind: "REPEATED" } : { kind: "IGNORED" };
}

/**
 * Filtro del aviso de fotos (spec-20): va en fotos, su última foto llegó antes del corte, lleva 1 o 2 y aún no se le
 * avisó ese conteo. El conteo se compara en la misma consulta (`$expr`), así que también vale como condición del
 * reclamo: una foto que llega entretanto cambia el conteo.
 */
function photosNoticeFilter(input: ProspectPhotosNoticeFilterInput): QueryFilter<ProspectLean> {
  return {
    step: "PHOTOS",
    outcome: PROSPECT_IN_PROGRESS,
    lastPhotoAt: { $lte: input.cutoff },
    "businessPhotos.0": { $exists: true },
    [LAST_PHOTO_FIELD]: { $exists: false },
    $expr: { $ne: ["$photosNoticeCount", { $size: "$businessPhotos" }] }
  };
}

/** Los prospectos a los que toca avisarles cuántas fotos faltan (solo `_id`; el reclamo decide quién avisa). */
export async function findPhotosNoticeCandidates(input: ProspectPhotosNoticeFilterInput): Promise<ProspectIdLean[]> {
  return Prospect.find(photosNoticeFilter(input), { _id: 1 }).lean<ProspectIdLean[]>();
}

/**
 * Reclama el aviso de un prospecto en una sola escritura atómica: guarda el conteo actual en `photosNoticeCount` solo
 * si todavía cumple el filtro. Devuelve el prospecto (a quién y cuántas lleva) si este reclamo ganó; `null` si otro ya
 * avisó, llegó otra foto o salió de fotos.
 */
export async function claimPhotosNotice(input: ProspectPhotosNoticeClaimInput): Promise<ProspectPhotosNoticeLean | null> {
  return Prospect.findOneAndUpdate(
    { _id: input.prospectId, ...photosNoticeFilter({ cutoff: input.cutoff }) },
    [{ $set: { photosNoticeCount: { $size: "$businessPhotos" } } }],
    { updatePipeline: true, returnDocument: "after", projection: { waId: 1, businessPhotos: 1 } }
  ).lean<ProspectPhotosNoticeLean>();
}

/** La misma foto (misma huella) ya está en la solicitud de otro prospecto. */
export async function isPhotoInOtherApplication(input: ProspectPhotoHashInput): Promise<boolean> {
  const other = await Prospect.exists({ waId: { $ne: input.waId }, "businessPhotos.hash": input.hash });
  return other !== null;
}

/** Marca el expediente con `FOTO_REPETIDA` (no rechaza: avisa al equipo). */
export async function markRepeatedPhoto(input: ProspectLookupInput): Promise<void> {
  await Prospect.updateOne({ waId: input.waId }, { $addToSet: { flags: REPEATED_PHOTO_FLAG } });
}

/** Termina el flujo desde el paso `from` con su desenlace y la fecha; `null` si ya no estaba en `from`. */
export async function finishProspect(input: ProspectFinishInput): Promise<ProspectLean | null> {
  const { waId, from, outcome, flags } = input;
  return advanceProspect({ waId, from, to: "DONE", set: { ...input.set, outcome, finishedAt: new Date() }, flags });
}
