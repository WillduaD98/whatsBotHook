// Etapa del embudo de crédito de cada persona (spec-14 tarea A): en qué etapa va, desde cuándo, y si se perdió, por
// qué y en qué etapa estaba. Un documento por teléfono, aparte de `Conversation` y de `Prospect`: sobrevive al borrado
// de chats y a que el prospecto vuelva a empezar. Los clientes (reporte del Piloto o verificados) no entran.
import mongoose from "mongoose";
import { FUNNEL_LOST_REASONS, FUNNEL_PROSPECT_STAGES, FUNNEL_STAGES } from "../shared/funnel.constants.js";

/**
 * Schema de la persona en el embudo (fuente de `FunnelLeadLean`). `lostReason` y `stageBeforeLost` solo existen
 * mientras está en `PERDIDO`; al salir de ahí se borran.
 */
export const FunnelLeadSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, unique: true, trim: true },
    stage: { type: String, enum: FUNNEL_STAGES, required: true },
    lostReason: { type: String, enum: FUNNEL_LOST_REASONS },
    stageBeforeLost: { type: String, enum: FUNNEL_PROSPECT_STAGES },
    stageEnteredAt: { type: Date, required: true }
  },
  { timestamps: true }
);

// Tablero del panel: las tarjetas de cada etapa, las que llevan más tiempo primero (y "atorada").
FunnelLeadSchema.index({ stage: 1, stageEnteredAt: 1 });

/** Modelo Mongoose de `FunnelLead` (un documento por `waId`). */
export const FunnelLead = mongoose.model("FunnelLead", FunnelLeadSchema);
