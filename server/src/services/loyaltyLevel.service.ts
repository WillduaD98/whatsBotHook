// Acceso al catálogo de niveles del cliente (spec-55 E1): listarlo para el panel con la imagen de cada nivel, dar de
// alta, editar nombre y recompensa, subir o cambiar la imagen, borrar (si ningún perfil tiene ese nivel) y sembrar los
// cuatro niveles iniciales cuando el catálogo está vacío; y la imagen de un nivel para el gancho (E2). Las imágenes
// viven en disco (diskImage.service), con un nombre que arma el servidor desde el número ya validado. Lo llaman
// loyaltyLevel.controller y el envío del gancho.
import { PilotoError } from "../errors/PilotoErrores.js";
import { toLoyaltyLevelDto } from "../mappers/loyaltyLevel.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import { LoyaltyLevel } from "../models/LoyaltyLevel.js";
import { LOYALTY_LEVEL_IMAGE_SUBDIR, LOYALTY_LEVEL_SEED } from "../shared/loyaltyLevel.constants.js";
import type { DiskImageLocation } from "../types/diskImage.types.js";
import type {
  LevelImage,
  LoyaltyLevelCreateBody,
  LoyaltyLevelDto,
  LoyaltyLevelImageSaveInput,
  LoyaltyLevelImages,
  LoyaltyLevelLean,
  LoyaltyLevelLeanInput,
  LoyaltyLevelNumberRefInput,
  LoyaltyLevelNumbersInput,
  LoyaltyLevelUpdateInput
} from "../types/loyaltyLevel.types.js";
import { createLogger } from "../utils/logger.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { findDiskImage, removeDiskImage, saveDiskImage } from "./diskImage.service.js";

const log = createLogger("loyalty-level");

/** Dónde vive la imagen de un nivel: uploads/piloto/niveles/nivel-<n>.(jpg|png), con el número ya validado. */
function levelImageLocation(input: LoyaltyLevelNumberRefInput): DiskImageLocation {
  return { subdir: LOYALTY_LEVEL_IMAGE_SUBDIR, basename: `nivel-${input.number}` };
}

/**
 * La imagen de un nivel (el encabezado de su gancho, spec-55 E2), o `null` si no tiene. Solo la suya: sin respaldo a la
 * de otro nivel (WD). El nivel puede no estar en el catálogo (entonces no tiene).
 */
export async function findLevelImage(input: LoyaltyLevelNumberRefInput): Promise<LevelImage | null> {
  return findDiskImage({ location: levelImageLocation(input) });
}

/** Las imágenes que hay en disco de esos niveles (los que no tienen, no aparecen). */
async function readLevelImages(input: LoyaltyLevelNumbersInput): Promise<LoyaltyLevelImages> {
  const found = await Promise.all(input.numbers.map(async (number) => [number, await findLevelImage({ number })] as const));
  const images = new Map<number, LevelImage>();
  for (const [number, image] of found) if (image) images.set(number, image);
  return images;
}

/** Un nivel ya leído, para el panel, con su imagen. */
async function toDtoWithImage(input: LoyaltyLevelLeanInput): Promise<LoyaltyLevelDto> {
  const image = await findLevelImage({ number: input.level.number });
  return toLoyaltyLevelDto({ level: input.level, image });
}

/** Todo el catálogo para el panel, del nivel más bajo al más alto, cada uno con su imagen (o sin). */
export async function listLoyaltyLevels(): Promise<LoyaltyLevelDto[]> {
  const levels = await LoyaltyLevel.find().sort({ number: 1 }).lean<LoyaltyLevelLean[]>();
  const images = await readLevelImages({ numbers: levels.map((level) => level.number) });
  return levels.map((level) => toLoyaltyLevelDto({ level, image: images.get(level.number) ?? null }));
}

/** "Agregar nivel": si ese número ya existe → 409 "Ya existe el nivel N." (el índice único lo decide, §9). */
export async function createLoyaltyLevel(input: LoyaltyLevelCreateBody): Promise<LoyaltyLevelDto> {
  const { number, name, reward } = input;
  try {
    const created = await LoyaltyLevel.create({ number, name, reward });
    return toDtoWithImage({ level: { _id: created._id, number, name: created.name, reward: created.reward } });
  } catch (error) {
    if (isDuplicateKeyError({ error })) throw new PilotoError({ pilotoCode: "NIVEL_DUPLICADO", levelNumber: number });
    throw error;
  }
}

/** "Editar": cambia nombre y recompensa (el número no); si el nivel no existe → 404. */
export async function updateLoyaltyLevel(input: LoyaltyLevelUpdateInput): Promise<LoyaltyLevelDto> {
  const { number, name, reward } = input;
  const updated = await LoyaltyLevel.findOneAndUpdate(
    { number },
    { $set: { name, reward } },
    { returnDocument: "after", runValidators: true }
  ).lean<LoyaltyLevelLean>();
  if (!updated) throw new PilotoError({ pilotoCode: "NIVEL_NO_ENCONTRADO" });
  return toDtoWithImage({ level: updated });
}

/** "Subir imagen" / "Cambiar imagen": reemplaza la del nivel; si el nivel no existe → 404 sin tocar el disco. */
export async function saveLoyaltyLevelImage(input: LoyaltyLevelImageSaveInput): Promise<LoyaltyLevelDto> {
  const { number, buffer, mimeType } = input;
  const level = await LoyaltyLevel.findOne({ number }).lean<LoyaltyLevelLean>();
  if (!level) throw new PilotoError({ pilotoCode: "NIVEL_NO_ENCONTRADO" });
  const image = await saveDiskImage({ location: levelImageLocation({ number }), buffer, mimeType });
  return toLoyaltyLevelDto({ level, image });
}

/**
 * "Borrar": si algún perfil tiene ese nivel → 409 (solo se edita); si no existe → 404. Borra también su imagen. La
 * revisión y el borrado no son atómicos entre colecciones: si un perfil llega a ese nivel justo en medio, queda en
 * un nivel sin imagen y su gancho no sale hasta que se corrija (carrera aceptada en spec-55 E1).
 */
export async function deleteLoyaltyLevel(input: LoyaltyLevelNumberRefInput): Promise<void> {
  const { number } = input;
  if (await ClienteCredito.exists({ nivel: number })) throw new PilotoError({ pilotoCode: "NIVEL_EN_USO" });
  const { deletedCount } = await LoyaltyLevel.deleteOne({ number });
  if (deletedCount === 0) throw new PilotoError({ pilotoCode: "NIVEL_NO_ENCONTRADO" });
  await removeDiskImage({ location: levelImageLocation({ number }) });
}

/**
 * Al arrancar: si el catálogo está vacío, siembra los niveles iniciales (`LOYALTY_LEVEL_SEED`, WD). Si otro arranque
 * ya sembró al mismo tiempo, el índice único choca (11000) y no pasa nada; cualquier otro error sube (§9).
 */
export async function seedLoyaltyLevels(): Promise<void> {
  if ((await LoyaltyLevel.countDocuments()) > 0) return;
  try {
    await LoyaltyLevel.insertMany(
      LOYALTY_LEVEL_SEED.map((level) => ({ ...level })),
      { ordered: false }
    );
    log.info("Niveles iniciales sembrados", { inserted: LOYALTY_LEVEL_SEED.length });
  } catch (error) {
    if (!isDuplicateKeyError({ error })) throw error;
  }
}
