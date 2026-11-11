// Endpoints de broadcast del panel: envío manual (texto/imágenes) y consejo semanal por plantilla.
// Delgados (§7): parsean, delegan al service y responden; los errores van a errorHandler con next(err).
import type { NextFunction, Request, Response } from 'express';
import {
    deliverBroadcast,
    deliverWeeklyTip,
    findBroadcastRecipients,
    saveBroadcastImages,
    uploadWeeklyTipHeader
} from '../services/broadcast.service.js';
import { parseBroadcastInput, parseWeeklyTipBroadcastInput } from '../mappers/broadcastInput.mapper.js';

/**
 * POST /api/broadcast/send — broadcast manual del panel (delgado, §7): valida → destinatarios →
 * imágenes (una sola subida) → envío. Los 400 (`BroadcastError`) y los 500 los responde errorHandler.
 */
export const sendBroadcast = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const input = parseBroadcastInput(req.body, req.files);
        const recipients = await findBroadcastRecipients(input.audience);
        const images = await saveBroadcastImages(input.files);
        const result = await deliverBroadcast({ audience: input.audience, text: input.text, recipients, images });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
};

/**
 * POST /api/broadcast/weekly-tip — consejo semanal por plantilla (delgado, §7): valida → destinatarios
 * (el tope de 5000 se revisa ANTES de subir nada a Meta) → sube el header + preview → envío secuencial.
 * Los 400 (`BroadcastError`) y los 500 los responde errorHandler.
 */
export const broadcastWeeklyTip = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const input = parseWeeklyTipBroadcastInput(req.body, req.file);
        const recipients = await findBroadcastRecipients(input.audience);
        const header = await uploadWeeklyTipHeader(input.file);
        const result = await deliverWeeklyTip({ audience: input.audience, recipients, header });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
};
