// Valor fijo del aviso de la limpieza de prospectos (spec-34) que comparten su schema y sus textos. Vive aparte de
// lib/funnelPurge.ts para que el schema lo use sin importar de quien lo importa a él.

/**
 * Etapa del conteo para quien se va a borrar y no tiene tarjeta en el embudo. Igual que `PURGE_NO_FUNNEL_STAGE` del
 * servidor.
 */
export const FUNNEL_PURGE_NO_STAGE = 'SIN_ETAPA';
