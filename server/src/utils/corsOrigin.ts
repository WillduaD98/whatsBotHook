// Decide la política de orígenes de CORS a partir de la config (spec-00 F2, D-F2 = B): en producción falla
// CERRADO si no hay allowlist; en dev, sin allowlist, se permite cualquier origen (client de Vite en otro puerto).

/**
 * Valor de `origin` para `cors()`:
 * - con allowlist (`rawOrigins` separado por comas, con trim y sin vacíos) → esa lista, en cualquier ambiente;
 * - `production` sin allowlist → `false` (sin headers CORS: el navegador bloquea todo origen cruzado);
 * - otro ambiente sin allowlist → `true`.
 * Pura: el llamador le pasa `CORS_ORIGINS` (o el legado `CORS_ORIGIN`) y `NODE_ENV`; aquí no se lee `process.env`.
 */
export function resolveCorsOrigin(rawOrigins: string | undefined, nodeEnv: string | undefined): string[] | boolean {
  const allowlist = (rawOrigins ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  if (allowlist.length > 0) return allowlist;
  return nodeEnv !== "production";
}
