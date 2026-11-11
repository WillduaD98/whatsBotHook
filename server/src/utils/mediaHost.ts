// Allowlist de orígenes desde los que el server puede descargar media entrante (spec-00 F6b, CLAUDE.md §24 SSRF).
// La descarga lleva el token de WhatsApp en el header: pedirle a un host ajeno sería entregarle el token.

/** Orígenes del servidor de media de WhatsApp Cloud API. Si en prod aparece otro, el log de rechazo lo dice. */
export const META_MEDIA_ORIGINS = ["https://lookaside.fbsbx.com"] as const;

/** `URL` parseada, o `null` si el texto no es una URL absoluta válida. */
function parseUrl(url: string): URL | null {
    try {
        return new URL(url);
    } catch {
        return null;
    }
}

/**
 * La URL se puede descargar solo si su **origen completo** (protocolo + host + puerto) está en
 * `allowedOrigins`. Se compara el origen normalizado, no un substring: `https://lookaside.fbsbx.com.evil.com`,
 * `http://lookaside.fbsbx.com` o `https://evil.com/?h=lookaside.fbsbx.com` no pasan. URL inválida → `false`.
 */
export function isAllowedMediaUrl(url: string, allowedOrigins: readonly string[]): boolean {
    const parsed = parseUrl(url);
    return parsed !== null && allowedOrigins.includes(parsed.origin);
}

/** Solo el host de la URL, para loguear un rechazo sin la URL completa (puede traer tokens). `"invalid-url"` si no parsea. */
export function readUrlHost(url: string): string {
    return parseUrl(url)?.host ?? "invalid-url";
}
