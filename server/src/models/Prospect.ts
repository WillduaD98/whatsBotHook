// Prospecto que llega por una palabra de campaña (spec-11 y spec-12): en qué paso del flujo va, sus respuestas del
// filtro, el estado y la ciudad que eligió, la ubicación de su negocio y su clasificación, el estimado de la
// calculadora, lo que cuenta de su negocio, sus fotos, su nombre y su comprobante de domicilio, y la visita que
// confirma el panel, cuándo se le contestó su cierre por última vez (spec-43), cómo iba antes de "No cumplió
// condiciones" (spec-44) y su último mensaje con las marcas de sus recordatorios (spec-53). Un documento por
// teléfono, aparte de `Conversation` (ahí solo queda la marca de que va en este flujo).
import mongoose from "mongoose";
import { COVERAGE_KINDS_BY_PRIORITY } from "../shared/coverage.constants.js";
import {
  ADDRESS_PROOF_KINDS,
  BUSINESS_AGES,
  BUSINESS_PHOTO_KINDS,
  OPEN_DAYS,
  PROSPECT_FLAGS,
  PROSPECT_OUTCOMES,
  PROSPECT_STEPS
} from "../shared/prospect.constants.js";
import { GeoPointSchema } from "./geoPoint.schema.js";

/**
 * Una foto del negocio (F1): el archivo guardado (`/uploads/<archivo>`, registrado por su `Message`) y su huella
 * sha256, para no contar dos veces la misma foto y marcar la que ya está en otra solicitud.
 */
export const ProspectPhotoSchema = new mongoose.Schema(
  {
    mediaUrl: { type: String, required: true },
    hash: { type: String, required: true },
    kind: { type: String, enum: BUSINESS_PHOTO_KINDS, required: true }
  },
  { _id: false }
);

/** Comprobante de domicilio (D2): el archivo guardado y su tipo real (imagen o PDF, por su firma). */
export const ProspectAddressProofSchema = new mongoose.Schema(
  {
    mediaUrl: { type: String, required: true },
    kind: { type: String, enum: ADDRESS_PROOF_KINDS, required: true }
  },
  { _id: false }
);

/**
 * Schema del prospecto (fuente de `ProspectLean`). Los campos de respuesta son opcionales: se llenan conforme avanza y
 * se borran al volver a empezar. El borrado automático de estos datos es la tarea 5.
 */
export const ProspectSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, unique: true, trim: true },
    step: { type: String, enum: PROSPECT_STEPS, required: true },
    outcome: { type: String, enum: PROSPECT_OUTCOMES, required: true },
    // Cómo iba antes de que el panel lo moviera a Perdido por "No cumplió condiciones" (spec-44): al sacarlo, vuelve.
    outcomeBeforeLost: { type: String, enum: PROSPECT_OUTCOMES },
    hasBusiness: { type: Boolean },
    businessAge: { type: String, enum: BUSINESS_AGES },
    isMainActivity: { type: Boolean },
    stateId: { type: mongoose.Schema.Types.ObjectId, ref: "CoverageState" },
    cityId: { type: mongoose.Schema.Types.ObjectId, ref: "CoverageCity" },
    otherStateText: { type: String },
    otherCityText: { type: String },
    privacyAcceptedAt: { type: Date },
    // Última vez que recibió el texto de su cierre al volver a escribir (spec-43): uno cada 24 h; al reiniciar, null.
    closedReplyAt: { type: Date },
    // Ubicación del negocio que mandó por WhatsApp (no es de Google: no aplica la regla de 30 días).
    location: { type: GeoPointSchema },
    coverageKind: { type: String, enum: COVERAGE_KINDS_BY_PRIORITY },
    matchedCircleId: { type: mongoose.Schema.Types.ObjectId, ref: "CoverageCircle" },
    amount: { type: Number },
    termWeeks: { type: Number },
    weeklyPayment: { type: Number },
    businessDescription: { type: String },
    openDays: { type: String, enum: OPEN_DAYS },
    businessPhotos: { type: [ProspectPhotoSchema], default: [] },
    // Cuándo llegó la última foto que contó (spec-20): el barrido avisa cuántas faltan 1 minuto después.
    lastPhotoAt: { type: Date },
    // Cuántas fotos llevaba cuando se le avisó (spec-20): no se avisa dos veces el mismo conteo.
    photosNoticeCount: { type: Number },
    fullName: { type: String },
    addressProof: { type: ProspectAddressProofSchema },
    submittedAt: { type: Date },
    visitDate: { type: String },
    confirmedBy: { type: String },
    confirmedAt: { type: Date },
    flags: { type: [{ type: String, enum: PROSPECT_FLAGS }], default: [] },
    startedAt: { type: Date, required: true },
    finishedAt: { type: Date },
    // Recordatorios (spec-53): su último mensaje entrante (el reloj) y el número del negocio al que escribió.
    lastInboundAt: { type: Date },
    lastInboundPhoneNumberId: { type: String, default: null },
    // Para qué `lastInboundAt` salió cada recordatorio: si vuelve a escribir, cambia el reloj y se cuenta de nuevo.
    firstReminderFor: { type: Date, default: null },
    firstReminderSentAt: { type: Date, default: null },
    lastReminderFor: { type: Date, default: null }
  },
  { timestamps: true }
);

// Buscar si una foto ya está en otra solicitud (FOTO_REPETIDA) en cada foto que llega.
ProspectSchema.index({ "businessPhotos.hash": 1 });
// Barrido del aviso de fotos (spec-20): los que van en PHOTOS con su última foto antes del corte, cada 15 s.
ProspectSchema.index({ step: 1, lastPhotoAt: 1 });
// Barrido de recordatorios (spec-53): los que van en un paso con recordatorio y escribieron dentro de la ventana.
ProspectSchema.index({ step: 1, lastInboundAt: 1 });
// Lista "Solicitudes por confirmar" del panel: las POR_CONFIRMAR, las más viejas primero.
ProspectSchema.index({ outcome: 1, submittedAt: 1 });

/** Modelo Mongoose de `Prospect` (un documento por `waId`). */
export const Prospect = mongoose.model("Prospect", ProspectSchema);
