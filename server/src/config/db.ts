// Conexión del servidor a MongoDB al arrancar (la llama `main` en index.ts antes de atender mensajes). La URI sale de
// la configuración validada (`env`), nunca del archivo .env directo; el aviso va por el logger, sin la URI.
import mongoose from "mongoose";
import { createLogger } from "../utils/logger.js";
import { env } from "./env.js";

const log = createLogger("db");

/** Conecta a la BD con `MONGODB_URI`; si falla, el error sube y el servidor no arranca. */
export async function connectDB(): Promise<void> {
  await mongoose.connect(env.MONGODB_URI);
  log.info("Conectado a la BD");
}
