// Types del catálogo de niveles del cliente (spec-55 E1): el nivel persistido, su DTO para el panel, los cuerpos que
// llegan del panel (ya validados por sus schemas Zod), la imagen de un nivel y las entradas de sus funciones. Solo types
// (§2); los valores viven en shared/loyaltyLevel.constants.ts y los topes en shared/limits.constants.ts.
import type { Types } from "mongoose";
import type { HookImageMimeType, UploadedImage } from "./piloto.types.js";

/** Entrada de `isLoyaltyLevelNumber`: el número a revisar (de la ruta, del CSV o del perfil). */
export type LoyaltyLevelNumberInput = {
  value: number;
};

/** Un nivel del catálogo como sale de BD (`.lean()`): su número es su identidad. */
export type LoyaltyLevelLean = {
  _id: Types.ObjectId;
  number: number;
  name: string;
  reward: string;
};

/**
 * Un nivel para el panel: su número (la identidad, sin `_id` ni `__v`), nombre, recompensa y su imagen (`null` = sin;
 * no hay respaldo a la de otro nivel, WD spec-55 E2).
 */
export type LoyaltyLevelDto = {
  number: number;
  name: string;
  reward: string;
  imageUrl: string | null;
};

/**
 * La imagen de un nivel en disco, el encabezado del gancho de ese nivel (spec-55): dónde está, su nombre de archivo,
 * su formato (JPG/PNG, lo que Meta acepta en el encabezado) y su ruta pública.
 */
export type LevelImage = {
  path: string;
  filename: string;
  mimeType: HookImageMimeType;
  /** Ruta pública con `?v=<fecha de modificación>` para que el panel no muestre una versión vieja en caché. */
  url: string;
};

/**
 * Cuerpo de "Editar" ya validado por `loyaltyLevelUpdateBodySchema`: solo nombre y recompensa (el número no se
 * cambia). Escrito a mano y no derivado del schema: el schema usa `isLoyaltyLevelNumber` (utils/), que usa este archivo,
 * y derivarlo cerraría un ciclo (dependency-cruiser). El mapper lo devuelve desde `parsed.data`: si no coinciden, tsc
 * falla.
 */
export type LoyaltyLevelUpdateBody = {
  name: string;
  reward: string;
};

/** Cuerpo de "Agregar nivel" ya validado por `loyaltyLevelCreateBodySchema` (a mano, igual que el de editar). */
export type LoyaltyLevelCreateBody = LoyaltyLevelUpdateBody & {
  number: number;
};

/** Entrada de la lectura del cuerpo de una ruta de niveles: el `req.body` crudo. */
export type LoyaltyLevelBodyInput = {
  body: unknown;
};

/** Entrada de la lectura del parámetro de una ruta de niveles: el `req.params` crudo. */
export type LoyaltyLevelParamsInput = {
  params: unknown;
};

/** Entrada de las funciones que trabajan sobre un nivel por su número (ya validado). */
export type LoyaltyLevelNumberRefInput = {
  number: number;
};

/** Entrada de la lectura de las imágenes en disco de varios niveles: sus números. */
export type LoyaltyLevelNumbersInput = {
  numbers: readonly number[];
};

/** Entrada de `updateLoyaltyLevel`: el nivel y sus campos nuevos. */
export type LoyaltyLevelUpdateInput = LoyaltyLevelNumberRefInput & LoyaltyLevelUpdateBody;

/** Entrada de `saveLoyaltyLevelImage`: el nivel, los bytes que subió el operador y su formato (ya validado). */
export type LoyaltyLevelImageSaveInput = LoyaltyLevelNumberRefInput & UploadedImage;

/** Las imágenes de los niveles que tienen una en disco, por número de nivel. */
export type LoyaltyLevelImages = ReadonlyMap<number, LevelImage>;

/** Entrada de las funciones que reciben un nivel ya leído de BD. */
export type LoyaltyLevelLeanInput = {
  level: LoyaltyLevelLean;
};

/** Entrada de `toLoyaltyLevelDto`: el nivel de BD y su imagen en disco (`null` = sin). */
export type LoyaltyLevelDtoInput = LoyaltyLevelLeanInput & {
  image: LevelImage | null;
};
