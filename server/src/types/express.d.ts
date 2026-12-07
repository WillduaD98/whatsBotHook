// Extensión del `Request` de Express por declaration merging (único uso permitido de `interface`, CLAUDE.md §1).
import type { AuthUser } from "./auth.types.js";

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
        }
    }
}
