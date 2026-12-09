// Aviso del Embudo de la limpieza de prospectos inactivos (spec-34): la llamada al servidor (con la respuesta revisada
// por su schema) y sus textos: el resumen (encendido o apagado) y el conteo por etapa.
import { funnelPurgePreviewSchema } from '../schemas/funnelPurge.schema';
import type { ApiOutcome } from '../types/api.types';
import type {
  FunnelPurgePreviewDto,
  FunnelPurgeRequestInput,
  FunnelPurgeStageLabelInput,
  FunnelPurgeTextInput
} from '../types/funnelPurge.types';
import { apiFetch } from './api';
import { readSchemaResponse } from './apiResponse';
import { FUNNEL_COLUMN_LABELS } from './funnelLabels';
import { FUNNEL_PURGE_NO_STAGE } from './funnelPurgeStage';
import { PROSPECT_PURGE_INACTIVE_DAYS, PROSPECT_PURGE_NOTICE_DAYS } from './limits';

/** Mensaje si el aviso no carga o llega con una forma inesperada. */
export const FUNNEL_PURGE_ERROR_MESSAGE = 'Error al cargar el aviso de limpieza';

/** Nombre de quien no tiene tarjeta del embudo. */
const NO_STAGE_LABEL = 'Sin etapa';

/** Pide cuántos prospectos se borrarán en los próximos días y si el borrado está encendido. */
export async function fetchFunnelPurgePreview(input: FunnelPurgeRequestInput): Promise<ApiOutcome<FunnelPurgePreviewDto>> {
  const response = await apiFetch({ path: '/api/funnel-purge/preview', token: input.authToken });
  return readSchemaResponse({ response, schema: funnelPurgePreviewSchema, invalidMessage: FUNNEL_PURGE_ERROR_MESSAGE });
}

/** "1 prospecto" o "N prospectos". */
function prospectCountText(input: FunnelPurgeTextInput): string {
  const { total } = input.preview;
  return total === 1 ? '1 prospecto' : `${total} prospectos`;
}

/**
 * El resumen del aviso. Encendido: cuántos se borrarán. Apagado: cuántos se borrarían si se encendiera (WD ve el
 * conteo antes de encenderlo).
 */
export function funnelPurgeSummary(input: FunnelPurgeTextInput): string {
  const who = `${prospectCountText(input)} sin actividad en ${PROSPECT_PURGE_INACTIVE_DAYS} días que nunca fueron clientes`;
  const when = `en los próximos ${PROSPECT_PURGE_NOTICE_DAYS} días`;
  return input.preview.enabled
    ? `Se borrarán ${when} ${who}. Se guarda su registro de análisis, sin nombre ni teléfono.`
    : `Limpieza apagada: si se encendiera, ${when} se borrarían ${who}.`;
}

/** Nombre de una etapa del conteo. */
function stageLabel(input: FunnelPurgeStageLabelInput): string {
  return input.stage === FUNNEL_PURGE_NO_STAGE ? NO_STAGE_LABEL : FUNNEL_COLUMN_LABELS[input.stage];
}

/** El conteo por etapa en una línea: "Nuevo: 12 · Calificando: 3 · Sin etapa: 5". */
export function funnelPurgeByStageText(input: FunnelPurgeTextInput): string {
  return input.preview.byStage.map((entry) => `${stageLabel({ stage: entry.stage })}: ${entry.count}`).join(' · ');
}
