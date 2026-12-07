// Panel "Solicitudes por confirmar" (spec-12), piezas puras: leer el body de "Cita confirmada" (Zod), saber si
// todavía hay ventana de 24 horas para escribirle y armar los DTO de la lista y de la confirmación (sin `_id` ni
// `__v`, fechas ISO, §3/§23).
import { ProspectPanelError } from "../errors/ProspectPanelErrores.js";
import { prospectConfirmBodySchema } from "../schemas/prospectConfirm.schema.js";
import { PROSPECT_CONFIRM_WINDOW_MS } from "../shared/limits.constants.js";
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

/** Estado: el nombre del catálogo si eligió uno de la lista; si escribió "Otro estado", su texto. */
function stateNameOf(input: PendingProspectDtoInput): string | null {
  const { prospect, lookups } = input;
  if (prospect.stateId) return lookups.stateNames.get(String(prospect.stateId)) ?? null;
  return prospect.otherStateText ?? null;
}

/** Ciudad: el nombre del catálogo si eligió una de la lista; si escribió "Otra ciudad", su texto. */
function cityNameOf(input: PendingProspectDtoInput): string | null {
  const { prospect, lookups } = input;
  if (prospect.cityId) return lookups.cityNames.get(String(prospect.cityId)) ?? null;
  return prospect.otherCityText ?? null;
}

/** Una solicitud por confirmar como sale al panel, con su campaña, lugar y la hora de su último mensaje. */
export function toPendingProspectDto(input: PendingProspectDtoInput): PendingProspectDto {
  const { prospect, lookups } = input;
  return {
    id: String(prospect._id),
    waId: prospect.waId,
    fullName: prospect.fullName ?? null,
    campaignKeyword: lookups.campaignByWaId.get(prospect.waId) ?? null,
    stateName: stateNameOf(input),
    cityName: cityNameOf(input),
    coverageKind: prospect.coverageKind ?? null,
    flags: prospect.flags,
    businessDescription: prospect.businessDescription ?? null,
    openDays: prospect.openDays ?? null,
    amount: prospect.amount ?? null,
    termWeeks: prospect.termWeeks ?? null,
    weeklyPayment: prospect.weeklyPayment ?? null,
    businessPhotos: prospect.businessPhotos.map((file) => toProspectFileDto({ file })),
    addressProof: prospect.addressProof ? toProspectFileDto({ file: prospect.addressProof }) : null,
    submittedAt: toIsoOrNull({ date: prospect.submittedAt }),
    lastUserInteractionAt: toIsoOrNull({ date: lookups.lastInteractionByWaId.get(prospect.waId) })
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
