// Antes del login (spec-48): primero valida el body con Zod (un texto enorme o raro sale 400 sin entrar a los
// contadores) y después cuenta el intento por IP (todos los usuarios juntos) y por usuario normalizado ("admin",
// " admin" y "ADMIN" cuentan juntos). Todo intento cuenta, salga bien o mal. El usuario nunca va a los logs.
import type { RequestHandler } from "express";
import { loginBodySchema, loginShapeSchema } from "../schemas/auth.schema.js";
import type { LoginUserKeyInput } from "../types/auth.types.js";
import { stripAccents } from "../utils/normalize.js";
import { ipKeyOf, rateLimitBy } from "./rateLimit.js";

/** Respuesta del login cuando el body no trae usuario y password como texto (literal de spec-09). */
const LOGIN_FIELDS_REQUIRED = { message: "username and password are required" } as const;

/** Respuesta del login cuando usuario o password no tienen un valor válido (literal de spec-09). */
const LOGIN_INVALID_CREDENTIALS = { message: "invalid credentials" } as const;

/** Llave del contador por usuario: recortado y en minúsculas (`stripAccents`). */
function loginUserKey(input: LoginUserKeyInput): string {
  return stripAccents({ text: input.username });
}

/**
 * Valida el body en dos pasos con Zod: forma (usuario y password como texto) y valores (regla de usuario, largo del
 * password). El body válido queda en `req.loginBody` (se valida una sola vez). Un 400 no entra a los contadores.
 *
 * Excepción acotada a §9, solo en el login: responde aquí con `res.status(400).json({ message })`, sin `code`, porque
 * esas respuestas las fijó WD en spec-09 (opción c: "sus respuestas de hoy con código y texto literales") y el
 * errorHandler agregaría `code`. El Arquitecto lo decidió en spec-48 ("Respuestas del login").
 */
const validateLoginBody: RequestHandler = (req, res, next) => {
  const shape = loginShapeSchema.safeParse(req.body);
  if (!shape.success) return res.status(400).json(LOGIN_FIELDS_REQUIRED);
  const values = loginBodySchema.safeParse(shape.data);
  if (!values.success) return res.status(400).json(LOGIN_INVALID_CREDENTIALS);
  req.loginBody = values.data;
  return next();
};

/** Tope por IP. */
const loginIpLimit = rateLimitBy({ rule: "LOGIN_IP", keyOf: ipKeyOf });

/** Tope por usuario normalizado, del body ya validado (sin él, que no pasa de `validateLoginBody`, cuenta como vacío). */
const loginUserLimit = rateLimitBy({
  rule: "LOGIN_USER",
  keyOf: (req) => (req.loginBody ? loginUserKey(req.loginBody) : "")
});

/** Los tres pasos, en orden, para montar antes del controlador del login. */
export const loginGuard: RequestHandler[] = [validateLoginBody, loginIpLimit, loginUserLimit];
