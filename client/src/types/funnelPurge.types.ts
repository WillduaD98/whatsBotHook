// Types del aviso del Embudo de la limpieza de prospectos inactivos (spec-34): lo que manda el servidor (de su schema
// de Zod), las entradas de lib/funnelPurge.ts, el estado del hook y las props del aviso. Solo types (§25).
import type { z } from 'zod';
import type { funnelPurgePreviewSchema, funnelPurgeStageSchema } from '../schemas/funnelPurge.schema';
import type { ApiAccessInput } from './api.types';

/** Respuesta del aviso: si el borrado está encendido, cuántos se borrarán en 7 días y por etapa. */
export type FunnelPurgePreviewDto = z.output<typeof funnelPurgePreviewSchema>;

/** Etapa de un conteo del aviso (una del embudo, o `FUNNEL_PURGE_NO_STAGE`). */
export type FunnelPurgeStage = z.output<typeof funnelPurgeStageSchema>;

/** Entrada del nombre de una etapa del conteo. */
export type FunnelPurgeStageLabelInput = {
  stage: FunnelPurgeStage;
};

/** Entrada de la llamada del aviso: con qué sesión. */
export type FunnelPurgeRequestInput = Pick<ApiAccessInput, 'authToken'>;

/** Entrada del hook del aviso: con qué sesión y qué hacer si vence. */
export type FunnelPurgePreviewHookInput = ApiAccessInput;

/** Entrada de los textos del aviso: lo que mandó el servidor. */
export type FunnelPurgeTextInput = {
  preview: FunnelPurgePreviewDto;
};

/** Estado del aviso: lo cargado, o `null` mientras carga o si falló (el aviso no estorba al tablero). */
export type FunnelPurgePreviewState = FunnelPurgePreviewDto | null;

/** Props del aviso del Embudo: el conteo, o `null` si no cargó (no se muestra nada). */
export type FunnelPurgeNoticeProps = {
  preview: FunnelPurgePreviewDto | null;
};
