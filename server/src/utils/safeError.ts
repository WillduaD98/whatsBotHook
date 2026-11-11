// Reduce un error a los campos que se pueden loguear sin filtrar credenciales (spec-00 F6a, CLAUDE.md §22/§24).
// Un error de axios trae `config.headers.Authorization` (el token de Meta) y la URL: de ahí NO se toma nada de eso.
import axios from "axios";
import type { SafeErrorFields } from "../shared/logger.types.js";

/** `code` de un error de Node/librería (`ENOENT`, `ECONNRESET`…), solo si es string. */
function readErrorCode(err: Error): string | undefined {
    return "code" in err && typeof err.code === "string" ? err.code : undefined;
}

/**
 * Campos seguros de cualquier valor lanzado (función pura, solo para logs).
 * - axios → `name`, `message`, `status` de la respuesta y `code`; nunca `config`, `headers`, `request` ni la URL.
 * - `Error` → `name`, `message` y `code` si lo trae.
 * - otro valor → `name: "NonError"` y el valor como texto solo si es string.
 * El `instanceof Error` aquí solo da forma al log; no decide cómo se maneja el error (§9).
 */
export function toSafeErrorFields(err: unknown): SafeErrorFields {
    if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        return {
            name: err.name,
            message: err.message,
            ...(status !== undefined && { status }),
            ...(err.code !== undefined && { code: err.code })
        };
    }
    if (err instanceof Error) {
        const code = readErrorCode(err);
        return { name: err.name, message: err.message, ...(code !== undefined && { code }) };
    }
    return { name: "NonError", message: typeof err === "string" ? err : "valor lanzado que no es Error" };
}
