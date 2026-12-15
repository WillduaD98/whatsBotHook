// Types de las marcas del sistema (spec-56 E1b-1): la marca guardada, su dueño y las entradas de tomarla, renovarla,
// soltarla y saber si está vigente. Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { SystemFlagSchema } from "../models/SystemFlag.js";
import type { NowInput } from "./date.types.js";

/** Una marca como sale de BD con `.lean()`. */
export type SystemFlagLean = InferSchemaType<typeof SystemFlagSchema> & {
  _id: Types.ObjectId;
};

/** Quién tiene una marca: un id aleatorio por toma, para que solo esa toma la renueve o la suelte. */
export type FlagOwnerId = string;

/** La marca tomada: su dueño. */
export type FlagLock = {
  ownerId: FlagOwnerId;
};

/** Entrada de soltar la marca: solo su dueño la suelta. */
export type FlagOwnerInput = FlagLock;

/** Entrada de renovar la marca: su dueño y el momento desde el que vuelve a contar el vencimiento. */
export type FlagRenewInput = FlagOwnerInput & NowInput;

/** Lo único que se lee de una marca para saber si está vigente: hasta cuándo vale. */
export type SystemFlagExpiryLean = Pick<SystemFlagLean, "expiresAt">;

/** Entrada de `isFlagActive`: la marca leída (o `null` si no hay) y el momento contra el que se compara. */
export type FlagActiveInput = NowInput & {
  flag: SystemFlagExpiryLean | null;
};
