// Subcarpetas de `uploads/` que se sirven como estático SIN auth (media de marketing, decisión WD en spec-00-F1) y
// cuáles de ellas tienen además una copia en el repo que se sirve de respaldo, en solo lectura (spec-61). Todo lo
// demás de `/uploads` (la raíz = media de clientes) NO se sirve como estático; va por `/api/media` con `requireAuth`.

/** Las subcarpetas públicas de marketing; el arranque las crea si faltan (spec-61). */
export const PUBLIC_UPLOAD_SUBDIRS = ["broadcast", "template", "weekly-tip", "piloto"] as const;

/**
 * Las que también se buscan en la copia del repo si no están en el disco (spec-61): las imágenes de marketing
 * versionadas. `piloto` no: se sirve solo desde el disco.
 */
export const REPO_FALLBACK_UPLOAD_SUBDIRS = ["broadcast", "template", "weekly-tip"] as const;
