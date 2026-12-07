// Types de los tests HTTP del catálogo de palabras de campaña (campaignKeyword.routes.test.ts, spec-06). Solo types (§2).

/**
 * Entrada de una petición a `/api/campaign-keywords`: método, sufijo de ruta (`/:id`), body JSON y el header
 * `Authorization`. Sin `authorization` va el token válido del panel; `null` = sin header.
 */
export type CampaignRouteRequestInput = {
  method: 'GET' | 'POST' | 'PATCH';
  path?: string | undefined;
  body?: Record<string, unknown> | undefined;
  authorization?: string | null;
};

/** Entrada de un POST del alta: el body tal cual lo manda el panel. */
export type CampaignRoutePostInput = {
  body: Record<string, unknown>;
};
