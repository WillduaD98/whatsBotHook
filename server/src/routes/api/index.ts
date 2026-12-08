// Router de la API REST del panel (bajo `/api`): junta los routers de cada dominio. Cada ruta se protege en su propio
// router con `requireAuth` (§23); aquí solo se montan. Envío masivo y consejo semanal se eliminaron (spec-08).
import { Router } from "express";
import { authRouter } from "./auth.routes.js";
import { campaignKeywordsRouter } from "./campaignKeywords.routes.js";
import { conversationsRouter } from "./conversations.routes.js";
import { coverageRouter } from "./coverage.routes.js";
import { creditsRouter } from "./credits.routes.js";
import { funnelRouter } from "./funnel.routes.js";
import { mediaRouter } from "./media.routes.js";
import { messagesRouter } from "./messages.routes.js";
import { paymentProofRouter } from "./paymentProof.routes.js";
import { pilotoRouter } from "./piloto.routes.js";
import { portfolioRouter } from "./portfolio.routes.js";
import { prospectsRouter } from "./prospects.routes.js";
import { statsRouter } from "./stats.routes.js";

/** Router de `/api`: todas las rutas del panel, en el orden en que Express las prueba. */
export const apiRouter = Router();

apiRouter.use(authRouter);
apiRouter.use(conversationsRouter);
apiRouter.use(messagesRouter);
apiRouter.use(statsRouter);
apiRouter.use(creditsRouter);
apiRouter.use(paymentProofRouter);
apiRouter.use(pilotoRouter);
apiRouter.use(mediaRouter);
apiRouter.use(campaignKeywordsRouter);
apiRouter.use(coverageRouter);
apiRouter.use(prospectsRouter);
apiRouter.use(funnelRouter);
apiRouter.use(portfolioRouter);
