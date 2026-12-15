// Cita de renovación que agenda el bot al final del flujo RENOVACION:* (la confirma un asesor; su estado lo cambia una
// persona en el panel, spec-55 E3a).
// Guarda lo que el bot le ofreció al cliente: monto, plazo, tasa y cuota estimada. Las llaves y el nombre del modelo
// son los de BD y no cambian.
import mongoose from "mongoose";
import { PLAZOS_SEMANAS } from "../shared/clienteCredito.constants.js";
import { RENEWAL_APPOINTMENT_STATUS } from "../shared/renovacion.constants.js";

/**
 * Schema de la cita de renovación. `fechaCita` es el día de la visita en hora de México (`YYYY-MM-DD`); `null`
 * mientras el asesor no fije fecha (`pendiente_fecha`).
 */
export const RenewalAppointmentSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, index: true, trim: true },
    numeroCredito: { type: String, required: true, trim: true },
    monto: { type: Number, required: true, min: 0 },
    plazoSemanas: { type: Number, required: true, enum: [...PLAZOS_SEMANAS] },
    tasaSemanal: { type: Number, required: true, min: 0 },
    cuotaSemanal: { type: Number, required: true, min: 0 },
    fechaCita: { type: String, default: null },
    status: { type: String, required: true, enum: Object.values(RENEWAL_APPOINTMENT_STATUS), index: true },
    // Si esta cita ya le sumó +1 renovación y +1 nivel al perfil del piloto (spec-55 E3a): marca de un solo uso que se
    // pone al entrar a "renovado" y se quita al salir, en la misma escritura que cambia el estado.
    renewalApplied: { type: Boolean, default: false },
    // El NumeroCredito nuevo que se capturó al marcar "Renovado" por primera vez (spec-55 E3b). Una vez puesto no se
    // quita: deshacer "Renovado" no lo borra y volver a marcarlo reusa este crédito, sin formulario.
    capturedCreditNumber: { type: String, default: null, trim: true }
  },
  { timestamps: true }
);

/** Modelo de las citas de renovación (colección de siempre: modelo "RenovacionCita"). */
export const RenewalAppointment = mongoose.model("RenovacionCita", RenewalAppointmentSchema);
