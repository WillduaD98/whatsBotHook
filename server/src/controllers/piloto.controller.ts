// Endpoints del panel para el piloto de renovación: plantillas, imagen del gancho y citas.
// Los errores (incluidos los PilotoError) los traduce el errorHandler central.
import type { NextFunction, Request, Response } from "express";
import { PilotoError } from "../errors/PilotoErrores.js";
import { toMessageDto } from "../mappers/messageDto.mapper.js";
import { isHookImageMimeType, toSendPilotoTemplateInput } from "../mappers/pilotoRequest.mapper.js";
import { toAppointmentStatusFilter } from "../mappers/renovacionCita.mapper.js";
import { findHookImage, saveHookImage } from "../services/ganchoImagen.service.js";
import { sendPilotoTemplateToClient } from "../services/pilotoTemplates.service.js";
import { findRenewalAppointmentsForPanel } from "../services/renovacionCita.service.js";

/**
 * POST /api/chats/:waId/piloto-template   body: { plantilla, monto?, fecha?, beneficio? }. Manda la plantilla del
 * piloto y responde el mensaje guardado como MessageDto (spec-08 D10).
 */
export const sendPilotoTemplate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = toSendPilotoTemplateInput({ waId: req.params.waId, body: req.body ?? {} });
    const savedMessage = await sendPilotoTemplateToClient(input);
    return res.status(200).json(toMessageDto({ message: savedMessage }));
  } catch (err) {
    return next(err);
  }
};

/** GET /api/piloto/gancho-imagen → { url } de la imagen vigente, o { url: null } si aún no se sube. */
export const getHookImage = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const image = await findHookImage();
    return res.status(200).json({ url: image?.url ?? null });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/piloto/gancho-imagen (multipart: imagen) → reemplaza la imagen del encabezado del gancho. El middleware
 * ya filtró formato y tamaño; aquí solo se exige que venga el archivo con un formato aceptado.
 */
export const uploadHookImage = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const file = req.file;
    const mimeType = file?.mimetype.toLowerCase() ?? "";
    if (!file || !isHookImageMimeType(mimeType)) throw new PilotoError({ pilotoCode: "IMAGEN_GANCHO_INVALIDA" });

    const image = await saveHookImage({ buffer: file.buffer, mimeType });
    return res.status(200).json({ url: image.url });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/piloto/citas?status=pendiente_confirmacion|pendiente_fecha (vacío = todas) → { items: DTO de cita, total }.
 * El `status` se lee con Zod; uno inválido → 400 (PilotoError).
 */
export const listRenewalAppointments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = toAppointmentStatusFilter({ value: req.query.status });
    const items = await findRenewalAppointmentsForPanel({ status });
    return res.status(200).json({ items, total: items.length });
  } catch (err) {
    return next(err);
  }
};
