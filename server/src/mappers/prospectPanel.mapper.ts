// "Cita confirmada" (spec-12; desde spec-36 se confirma desde la ficha del embudo), piezas puras: leer el body (Zod),
// saber si todavía hay ventana de 24 horas para escribirle y armar el DTO de la confirmación (sin `_id` ni `__v`,
// fechas ISO, §3/§23). Los campos de la solicitud que muestra la ficha (spec-31) se arman en un solo lugar
// (`toProspectApplicationFields`).
import { ProspectPanelError } from "../errors/ProspectPanelErrores.js";
import { prospectConfirmBodySchema } from "../schemas/prospectConfirm.schema.js";
import { WHATSAPP_FREE_TEXT_WINDOW_MS } from "../shared/limits.constants.js";
import type {
  ConfirmedProspectDto,
  ConfirmedProspectDtoInput,
  FreeTextWindowInput,
  OptionalDateInput,
  ProspectConfirmBody,
  ProspectApplicationFields,
  ProspectApplicationFieldsInput,
  ProspectConfirmBodyInput,
  ProspectFileDto,
  ProspectFileDtoInput
} from "../types/prospectPanel.types.js";

/** Body de "Cita confirmada"; si no cumple el schema → 400 "Revisa los datos e intenta de nuevo." (sin detalles). */
export function toProspectConfirmBody(input: ProspectConfirmBodyInput): ProspectConfirmBody {
  const parsed = prospectConfirmBodySchema.safeParse(input.body);
  if (!parsed.success) throw new ProspectPanelError({ prospectPanelCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/**
 * Todavía se le puede escribir sin plantilla: su último mensaje fue hace menos de 24 horas. Sin último mensaje
 * conocido, no (WhatsApp no dejaría mandar el texto). La usan "Cita confirmada" (C2) y el aviso de "No cumplió
 * condiciones" (spec-44): una sola regla.
 */
export function isFreeTextWindowOpen(input: FreeTextWindowInput): boolean {
  const { lastUserInteractionAt, now } = input;
  if (!lastUserInteractionAt) return false;
  return now.getTime() - lastUserInteractionAt.getTime() < WHATSAPP_FREE_TEXT_WINDOW_MS;
}

/** Fecha guardada → texto ISO para el panel; sin fecha → `null`. */
function toIsoOrNull(input: OptionalDateInput): string | null {
  return input.date ? input.date.toISOString() : null;
}

/** Archivo del prospecto para el panel: solo ruta privada y tipo (sin la huella). */
function toProspectFileDto(input: ProspectFileDtoInput): ProspectFileDto {
  return { mediaUrl: input.file.mediaUrl, kind: input.file.kind };
}

/**
 * Los campos de la solicitud que muestra la ficha del embudo (spec-31), armados en un solo lugar: id, nombre
 * completo, marcas, fotos y comprobante (solo ruta y tipo) y su último mensaje en ISO.
 */
export function toProspectApplicationFields(input: ProspectApplicationFieldsInput): ProspectApplicationFields {
  const { prospect, lastUserInteractionAt } = input;
  return {
    id: String(prospect._id),
    fullName: prospect.fullName ?? null,
    flags: prospect.flags,
    businessPhotos: prospect.businessPhotos.map((file) => toProspectFileDto({ file })),
    addressProof: prospect.addressProof ? toProspectFileDto({ file: prospect.addressProof }) : null,
    lastUserInteractionAt: toIsoOrNull({ date: lastUserInteractionAt })
  };
}

/** La solicitud confirmada: su desenlace, el día de la visita, quién y cuándo. */
export function toConfirmedProspectDto(input: ConfirmedProspectDtoInput): ConfirmedProspectDto {
  const { prospect } = input;
  return {
    id: String(prospect._id),
    outcome: prospect.outcome,
    visitDate: prospect.visitDate ?? null,
    confirmedBy: prospect.confirmedBy ?? null,
    confirmedAt: toIsoOrNull({ date: prospect.confirmedAt })
  };
}
