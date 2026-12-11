// Types de la sesión del panel en el servidor (spec-10): quién hace la petición, leído del token ya verificado. Solo
// types (§2). También el body del login ya validado (spec-48).
import type { z } from "zod";
import type { loginBodySchema } from "../schemas/auth.schema.js";

/** Usuario del panel que hace la petición (del token, nunca de lo que manda el cliente, §14/§23). */
export type AuthUser = {
  username: string;
};

/** Entrada de `panelActorOf`: el usuario que dejó `requireAuth` en la petición (o nada si la ruta no lo tiene). */
export type AuthUserInput = {
  authUser: AuthUser | undefined;
};

/** Entrada de `readBearerToken`: el header `Authorization` tal como llegó. */
export type AuthorizationHeaderInput = {
  header: string | undefined;
};

/** Entrada de `parseAuthUsers`: el texto de AUTH_USERS tal como viene del env ("ana:$2b$12$...,luis:..."). */
export type AuthUsersParseInput = {
  raw: string;
};

/** Body del login ya validado (spec-48): el usuario recortado y el password tal cual. */
export type LoginBody = z.output<typeof loginBodySchema>;

/** Entrada de `loginUserKey`: el usuario ya recortado. */
export type LoginUserKeyInput = Pick<LoginBody, "username">;

/** Entrada de `readTokenSession`: el token sin verificar. */
export type BearerTokenInput = {
  token: string;
};

/** Lo que dice un token ya verificado (spec-49): quién es y cuándo se emitió (`iat`, en ms). */
export type TokenSession = {
  authUser: AuthUser;
  issuedAtMs: number;
};

/** Documento de la política de sesiones del panel (spec-49), leído con `.lean()`. */
export type PanelSessionPolicyLean = {
  key: string;
  sessionsValidFrom: Date;
};

/** La fecha "sesiones válidas desde" guardada en memoria y cuándo se leyó (ms). `null`: nunca se cerraron todas. */
export type SessionsValidFromCache = {
  validFrom: Date | null;
  readAtMs: number;
};

/** Entrada de `latestValidFrom`: la fecha que se acaba de leer de Mongo y la que está en memoria. */
export type ValidFromPairInput = {
  read: Date | null;
  cached: Date | null;
};

/** Entrada de `isSessionStillValid`: cuándo se emitió el token (ms). */
export type SessionIssuedInput = {
  issuedAtMs: number;
};
