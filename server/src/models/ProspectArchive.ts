// Modelo Mongoose del registro de análisis de los prospectos que se borran por inactividad (spec-34): un documento
// anónimo por persona borrada, para analizar el embudo. NO es una tarjeta ni sale en el embudo, y NO guarda nombre,
// teléfono, waId, fotos, conversación ni coordenadas. La clave es el id interno de la conversación borrada (no apunta a
// nada después del borrado), única: escribirlo dos veces no lo duplica.
import mongoose from "mongoose";
import { PROSPECT_ARCHIVE_ORIGINS } from "../shared/prospectPurge.constants.js";

/** Schema del registro: fechas, origen, hasta dónde llegó, lo que pidió, dónde, marcas y su negocio. */
export const ProspectArchiveSchema = new mongoose.Schema(
  {
    conversationId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
    arrivedAt: { type: Date, required: true },
    lastActivityAt: { type: Date, required: true },
    origin: { type: String, enum: PROSPECT_ARCHIVE_ORIGINS, required: true },
    firstCampaignKeyword: { type: String, default: null },
    lastCampaignKeyword: { type: String, default: null },
    funnelStage: { type: String, default: null },
    lostReason: { type: String, default: null },
    stageBeforeLost: { type: String, default: null },
    prospectStep: { type: String, default: null },
    prospectOutcome: { type: String, default: null },
    amount: { type: Number, default: null },
    termWeeks: { type: Number, default: null },
    weeklyPayment: { type: Number, default: null },
    stateName: { type: String, default: null },
    cityName: { type: String, default: null },
    zoneName: { type: String, default: null },
    coverageKind: { type: String, default: null },
    flags: { type: [String], default: [] },
    hasBusiness: { type: Boolean, default: null },
    businessAge: { type: String, default: null },
    isMainActivity: { type: Boolean, default: null },
    openDays: { type: String, default: null },
    businessDescription: { type: String, default: null },
    purgedAt: { type: Date, required: true }
  },
  { timestamps: false }
);

/** Registros de análisis de los prospectos borrados por inactividad (spec-34). */
export const ProspectArchive = mongoose.model("ProspectArchive", ProspectArchiveSchema);
