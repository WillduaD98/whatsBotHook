// Panel "Solicitudes por confirmar" (spec-12), piezas puras: leer el body de "Cita confirmada" (Zod), saber si
// todavía hay ventana de 24 horas para escribirle y armar los DTO de la lista y de la confirmación (sin `_id` ni
// `__v`, fechas ISO, §3/§23). Los campos de la solicitud que comparte con la ficha del embudo (spec-31) se arman en
// un solo lugar (`toProspectApplicationFields`).
import { ProspectPanelError } from "../errors/ProspectPanelErrores.js";
import { prospectConfirmBodySchema } from "../schemas/prospectConfirm.schema.js";
import { PROSPECT_CONFIRM_WINDOW_MS } from "../shared/limits.constants.js";
import { cityNameOf, stateNameOf } from "./coverageNames.mapper.js";
import type {
  ConfirmedProspectDto,
  ConfirmedProspectDtoInput,
  ConfirmWindowInput,
  OptionalDateInput,
  PendingProspectDto,
  PendingProspectDtoInput,
  PendingProspectDtosInput,
  PendingProspectListDto,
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
 * conocido, no (WhatsApp no dejaría mandar C2).
 */
export function isConfirmWindowOpen(input: ConfirmWindowInput): boolean {
  const { lastUserInteractionAt, now } = input;
  if (!lastUserInteractionAt) return false;
  return now.getTime() - lastUserInteractionAt.getTime() < PROSPECT_CONFIRM_WINDOW_MS;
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
 * Los campos de la solicitud que comparten "Solicitudes por confirmar" y la ficha del embudo (spec-31), armados en un
 * solo lugar: id, nombre completo, marcas, fotos y comprobante (solo ruta y tipo) y su último mensaje en ISO.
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

/** Una solicitud por confirmar como sale al panel, con su campaña, lugar y la hora de su último mensaje. */
export function toPendingProspectDto(input: PendingProspectDtoInput): PendingProspectDto {
  const { prospect, lookups } = input;
  return {
    ...toProspectApplicationFields({ prospect, lastUserInteractionAt: lookups.lastInteractionByWaId.get(prospect.waId) }),
    waId: prospect.waId,
    campaignKeyword: lookups.campaignByWaId.get(prospect.waId) ?? null,
    stateName: stateNameOf({ place: prospect, names: lookups }),
    cityName: cityNameOf({ place: prospect, names: lookups }),
    coverageKind: prospect.coverageKind ?? null,
    businessDescription: prospect.businessDescription ?? null,
    openDays: prospect.openDays ?? null,
    amount: prospect.amount ?? null,
    termWeeks: prospect.termWeeks ?? null,
    weeklyPayment: prospect.weeklyPayment ?? null,
    submittedAt: toIsoOrNull({ date: prospect.submittedAt })
  };
}

/** La lista para el panel, en el mismo orden (las más viejas primero), con el total real de solicitudes por confirmar. */
export function toPendingProspectDtos(input: PendingProspectDtosInput): PendingProspectListDto {
  const items = input.prospects.map((prospect) => toPendingProspectDto({ prospect, lookups: input.lookups }));
  return { items, total: input.total };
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
