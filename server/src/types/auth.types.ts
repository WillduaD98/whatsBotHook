// Types de la sesión del panel en el servidor (spec-10): quién hace la petición, leído del token ya verificado. Solo
// types (§2).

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

/** Entrada de `readAuthUser`: el token sin verificar. */
export type BearerTokenInput = {
  token: string;
};
