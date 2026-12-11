// Extensión del `Request` de Express por declaration merging (único uso permitido de `interface`, CLAUDE.md §1).
import type { AuthUser, LoginBody } from "./auth.types.js";

declare global {
    namespace Express {
        interface Request {
            /**
             * Bytes crudos del body tal como llegaron, ANTES de parsear el JSON.
             * Lo llena `app.ts` en `express.json({ verify })`; lo usa `verifyMetaSignature` para calcular el
             * HMAC `X-Hub-Signature-256` de Meta (la firma es sobre el raw body, no sobre el JSON re-serializado).
             * `undefined` si la petición no pasó por `express.json` (p. ej. sin body JSON).
             */
            rawBody?: Buffer;
            /**
             * Usuario del panel que hace la petición, leído del token verificado (spec-10). Lo llena `requireAuth`;
             * `undefined` en las rutas públicas (webhook, login).
             */
            authUser?: AuthUser;
            /**
             * Body del login ya validado con Zod (spec-48). Lo llena `loginGuard` una sola vez; lo leen el tope por
             * usuario y el controlador del login. `undefined` fuera del login.
             */
            loginBody?: LoginBody;
        }
    }
}
