// Valores fijos del historial de mensajes entrantes (spec-28): cómo queda guardado en el chat un mensaje que no trae
// texto propio. Los textos que el bot manda viven en sus propios archivos de constantes.

/**
 * Texto con que se guarda en el historial toda ubicación que manda un cliente, sea del prospecto o no (spec-28). Las
 * coordenadas van aparte, en `Message.location`; el panel pinta el link "Ver en mapa".
 */
export const SHARED_LOCATION_TEXT = "📍 Ubicación compartida";
