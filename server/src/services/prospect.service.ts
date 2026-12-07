// Acceso a datos del prospecto (spec-11 y spec-12): leerlo, empezar (o volver a empezar) el flujo, avanzar o terminar
// un paso y guardar sus fotos. Cada escritura es una sola operación atómica (§12) y solo avanza si el prospecto sigue
// en el paso que se contestó: si llegan dos mensajes casi juntos, el segundo no pisa al primero.
import { isAllowedProspectTransition } from "../mappers/prospect.mapper.js";
import { Prospect } from "../models/Prospect.js";
import { PROSPECT_PHOTO_COUNT } from "../shared/limits.constants.js";
import {
  PROSPECT_FIRST_STEP,
  PROSPECT_HANDED_TO_PERSON,
  PROSPECT_IN_PROGRESS,
  REPEATED_PHOTO_FLAG
} from "../shared/prospect.constants.js";
import type {
  ProspectAdvanceInput,
  ProspectFinishInput,
  ProspectLean,
  ProspectLookupInput
} from "../types/prospect.types.js";
import type { AddProspectPhotoInput, ProspectPhotoHashInput } from "../types/prospectApplication.types.js";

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
  finishedAt: ""
} as const;

/** Campo de la foto que, si existe, indica que ya hay `PROSPECT_PHOTO_COUNT` fotos (índice de la última). */
const LAST_PHOTO_FIELD = `businessPhotos.${PROSPECT_PHOTO_COUNT - 1}`;

/** El prospecto guardado, o `null` si nunca entró al flujo. */
export async function findProspect(input: ProspectLookupInput): Promise<ProspectLean | null> {
  return Prospect.findOne({ waId: input.waId }).lean<ProspectLean>();
}

/**
 * Empieza el flujo desde el primer paso: lo crea si no existe o borra las respuestas y marcas de la vez anterior (el
 * prospecto que terminó o salió vuelve a empezar desde la bienvenida, spec-11).
 */
export async function restartProspect(input: ProspectLookupInput): Promise<ProspectLean> {
  const restarted = await Prospect.findOneAndUpdate(
    { waId: input.waId },
    {
      $set: { step: PROSPECT_FIRST_STEP, outcome: PROSPECT_IN_PROGRESS, flags: [], businessPhotos: [], startedAt: new Date() },
      $unset: PROSPECT_ANSWERS_RESET
    },
    { upsert: true, new: true }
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
    { new: true }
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
 * Agrega una foto del negocio (F1) en una sola escritura condicional: solo si sigue en el paso de fotos, si esa huella
 * no está ya en su solicitud (la misma foto no cuenta dos veces) y si aún no tiene las `PROSPECT_PHOTO_COUNT` fotos.
 * Devuelve `null` si no se agregó (foto repetida, una de más u otro mensaje ganó): se ignora en silencio.
 */
export async function addProspectPhoto(input: AddProspectPhotoInput): Promise<ProspectLean | null> {
  const { waId, photo } = input;
  return Prospect.findOneAndUpdate(
    { waId, step: "PHOTOS", outcome: PROSPECT_IN_PROGRESS, "businessPhotos.hash": { $ne: photo.hash }, [LAST_PHOTO_FIELD]: { $exists: false } },
    { $push: { businessPhotos: photo } },
    { new: true }
  ).lean<ProspectLean>();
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
