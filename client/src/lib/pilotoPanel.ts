// Pantalla 🔥 Piloto: llamadas al servidor (imagen del gancho y citas de renovación) con la respuesta revisada por su
// schema (spec-08), los textos de cada estado de cita y los formatos de pesos y fechas. Movido tal cual de
// PilotoPanel.tsx.
import { ganchoImagenSchema, renovacionCitaListSchema } from '../schemas/piloto.schema';
import { apiFetch } from './api';
import type { ApiOutcome } from '../types/api.types';
import type {
  CitaStatusFilter,
  CitaStatusFilterInput,
  CitaStatusValueInput,
  CitasRequestInput,
  GanchoImagenDto,
  GanchoImagenRequestInput,
  GanchoImagenUploadInput,
  MontoInput,
  RenovacionCitaListDto
} from '../types/piloto.types';
import type { IsoDateInput } from '../types/text.types';
import { readSchemaResponse } from './apiResponse';
import { CITA_STATUS_OPTIONS } from './citaStatus';

/** Formato de pesos mexicanos ("$1,250.00"). */
const PESOS = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/** Texto del estado de una cita en la tabla. */
export function citaStatusLabel(input: CitaStatusFilterInput): string {
  return CITA_STATUS_OPTIONS.find((option) => option.value === input.status)?.label ?? '';
}

/** El valor elegido en el filtro como estado de cita (o "" para todas); uno desconocido → "" (todas). */
export function toCitaStatusFilter(input: CitaStatusValueInput): CitaStatusFilter {
  return CITA_STATUS_OPTIONS.find((option) => option.value === input.value)?.value ?? '';
}

/** Monto en pesos. */
export function formatPesos(input: MontoInput): string {
  return PESOS.format(input.monto);
}

/** "2026-10-30" → "vie 30 oct 2026" (a mediodía para que la zona horaria no cambie el día); sin fecha → "—". */
export function formatFechaCita(input: Partial<IsoDateInput>): string {
  if (!input.date) return '—';
  return new Date(`${input.date}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/** Fecha y hora en que el bot agendó la cita. */
export function formatAgendada(input: IsoDateInput): string {
  return new Date(input.date).toLocaleString('es-MX');
}

/** Pide la imagen vigente del gancho. */
export async function fetchGanchoImagen(input: GanchoImagenRequestInput): Promise<ApiOutcome<GanchoImagenDto>> {
  const response = await apiFetch({ path: '/api/piloto/gancho-imagen', token: input.authToken });
  return readSchemaResponse({ response, schema: ganchoImagenSchema, invalidMessage: 'Error al cargar la imagen del gancho' });
}

/** Sube una nueva imagen del gancho (reemplaza a la anterior). */
export async function uploadGanchoImagen(input: GanchoImagenUploadInput): Promise<ApiOutcome<GanchoImagenDto>> {
  const form = new FormData();
  form.append('imagen', input.imagen, input.imagen.name);
  const response = await apiFetch({ path: '/api/piloto/gancho-imagen', method: 'POST', body: form, token: input.authToken });
  return readSchemaResponse({ response, schema: ganchoImagenSchema, invalidMessage: 'Error al subir la imagen' });
}

/** Pide las citas con ese estado ("" = todas). */
export async function fetchCitas(input: CitasRequestInput): Promise<ApiOutcome<RenovacionCitaListDto>> {
  const params = input.status ? `?status=${encodeURIComponent(input.status)}` : '';
  const response = await apiFetch({ path: `/api/piloto/citas${params}`, token: input.authToken });
  return readSchemaResponse({ response, schema: renovacionCitaListSchema, invalidMessage: 'Error al cargar las citas' });
}
