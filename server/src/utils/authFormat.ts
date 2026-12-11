// Formatos de la sesión del panel (§4: toda regex vive en utils/): el nombre de usuario permitido y la forma de un hash
// bcrypt. Los usan el login (schema de Zod del body) y la lista de usuarios AUTH_USERS al arrancar, con la misma regla.
import type { TextInput } from "../types/text.types.js";

/** Caracteres permitidos en un nombre de usuario: letras, números, punto, guion y guion bajo; de 1 a 64. */
const USERNAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Forma de un hash bcrypt válido: "$2a$", "$2b$" o "$2y$", el costo en 2 dígitos, otro "$" y 53 caracteres. Sirve para
 * detectar al arrancar un hash mal copiado en AUTH_USERS, en lugar de descubrirlo cuando alguien no pueda entrar.
 */
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

/** El texto es un nombre de usuario permitido (ya recortado). */
export function isValidUsername(input: TextInput): boolean {
  return USERNAME_PATTERN.test(input.text);
}

/** El texto tiene la forma de un hash bcrypt. */
export function isBcryptHash(input: TextInput): boolean {
  return BCRYPT_HASH_PATTERN.test(input.text);
}
