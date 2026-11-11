// Logger estructurado propio, sin dependencias (spec-00 F6a, D-F6 = A; CLAUDE.md §22).
// Cada log es UNA línea JSON { level, time, module, message, ...fields } y se REDACTA antes de escribirse:
// claves sensibles, tokens `Bearer` y secuencias largas de dígitos (teléfonos / waId) nunca llegan a la salida.
import type { LogFields, Logger, LogLevel } from "../shared/logger.types.js";

/**
 * Palabras que, si aparecen DENTRO del nombre de una clave (sin mayúsculas ni `-`/`_`), hacen que su valor
 * nunca se escriba. Cubre variantes: `accessToken`, `access_token`, `apiKey`, `x-api-key`, `x-hub-signature-256`…
 */
const SENSITIVE_KEY_PARTS = ["token", "secret", "password", "authorization", "cookie", "apikey", "signature"] as const;

const REDACTED = "[REDACTED]";
const CIRCULAR = "[Circular]";

/** Valor de `access_token=` / `token=` dentro de una query string (`?…&access_token=abc`); los demás parámetros se conservan. */
const QUERY_TOKEN_PATTERN = /([?&](?:access_token|token)=)[^&#\s"']*/gi;

/** `Bearer <credencial>` dentro de cualquier string. */
const BEARER_PATTERN = /Bearer\s+[^\s"',;]+/gi;

/** 10+ dígitos seguidos: teléfono / waId. */
const LONG_DIGITS_PATTERN = /\d{10,}/g;

/** Enteros de 10+ dígitos también son teléfonos posibles (waId guardado como número). */
const MIN_PHONE_LIKE_NUMBER = 1_000_000_000;

/** Deja solo los últimos 4 dígitos, con un prefijo fijo que no revela el largo original. */
function maskDigits(digits: string): string {
    return `******${digits.slice(-4)}`;
}

/** La clave es sensible si, normalizada (minúsculas, sin `-`/`_`), contiene alguna de `SENSITIVE_KEY_PARTS`. */
export function isSensitiveKey(key: string): boolean {
    const normalized = key.toLowerCase().replace(/[-_]/g, "");
    return SENSITIVE_KEY_PARTS.some((part) => normalized.includes(part));
}

/**
 * Redacta un string: token en query (`access_token=`/`token=`) y credenciales `Bearer` → `[REDACTED]`;
 * teléfonos → últimos 4 dígitos.
 */
export function redactString(value: string): string {
    return value
        .replace(QUERY_TOKEN_PATTERN, `$1${REDACTED}`)
        .replace(BEARER_PATTERN, `Bearer ${REDACTED}`)
        .replace(LONG_DIGITS_PATTERN, maskDigits);
}

/** Redacta valores que no son objetos; devuelve `undefined` para lo que JSON no puede representar. */
function redactPrimitive(value: unknown): unknown {
    if (typeof value === "string") return redactString(value);
    if (typeof value === "number") {
        return Number.isInteger(value) && Math.abs(value) >= MIN_PHONE_LIKE_NUMBER ? redactString(String(value)) : value;
    }
    if (typeof value === "bigint") return redactString(value.toString());
    if (typeof value === "boolean" || value === null) return value;
    return undefined;
}

/** Redacta cualquier valor. `ancestors` detecta ciclos: un objeto que se contiene a sí mismo sale como `[Circular]`. */
function redactValue(value: unknown, ancestors: WeakSet<object>): unknown {
    if (typeof value !== "object" || value === null) return redactPrimitive(value);
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
    if (value instanceof Error) return { name: value.name, message: redactString(value.message) };
    // Buffers/bytes (p. ej. una imagen) nunca se vuelcan: solo su tamaño (§18).
    if (ArrayBuffer.isView(value)) return `[binary ${value.byteLength} bytes]`;
    if (ancestors.has(value)) return CIRCULAR;

    ancestors.add(value);
    const redacted = Array.isArray(value)
        ? value.map((item) => redactValue(item, ancestors))
        : redactEntries(Object.entries(value), ancestors);
    ancestors.delete(value);
    return redacted;
}

/** Redacta los pares clave/valor de un objeto: clave sensible → `[REDACTED]`; si no, se redacta el valor. */
function redactEntries(entries: [string, unknown][], ancestors: WeakSet<object>): LogFields {
    const result: LogFields = {};
    for (const [key, value] of entries) {
        result[key] = isSensitiveKey(key) ? REDACTED : redactValue(value, ancestors);
    }
    return result;
}

/** Versión redactada y serializable de los campos de un log (función pura). */
export function redactFields(fields: LogFields): LogFields {
    return redactEntries(Object.entries(fields), new WeakSet());
}

/**
 * Arma la línea JSON. Los campos fijos van primero y se re-aplican al final para que ningún field
 * los pise. Si algo de los fields no se puede leer (p. ej. un getter que lanza), la línea sale sin fields.
 */
function formatLogLine(level: LogLevel, module: string, message: string, fields: LogFields): string {
    const base = { level, time: new Date().toISOString(), module, message: redactString(message) };
    try {
        return JSON.stringify({ ...base, ...redactFields(fields), ...base });
    } catch {
        return JSON.stringify({ ...base, logError: "fields no serializables" });
    }
}

/** Escribe una línea: `warn`/`error` a stderr, `debug`/`info` a stdout. */
function writeLog(level: LogLevel, module: string, message: string, fields: LogFields): void {
    const stream = level === "error" || level === "warn" ? process.stderr : process.stdout;
    stream.write(`${formatLogLine(level, module, message, fields)}\n`);
}

/**
 * Logger de un módulo (`module` sale en cada línea, p. ej. `"media"`, `"api"`).
 * Uso: `const log = createLogger("media"); log.error("falló la descarga", { error: toSafeErrorFields(err) });`
 * (El error va anidado: `level`/`time`/`module`/`message` son reservados y un field no los puede pisar.)
 */
export function createLogger(module: string): Logger {
    const at = (level: LogLevel) => (message: string, fields: LogFields = {}) => writeLog(level, module, message, fields);
    return { debug: at("debug"), info: at("info"), warn: at("warn"), error: at("error") };
}
