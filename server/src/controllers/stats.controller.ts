import { Request, Response } from 'express';
import { Conversation } from '../models/Conversation.js';

type ProspectStatsItem = {
    waId: string;
    verificationStatus: string;
    lastStage: string;
    lastIntent: string;
    lastUserInteractionAt: string;
    createdAt: string;
    updatedAt: string;
};

type ProspectStatsResponse = {
    range: { from: string | null; to: string | null };
    totals: { prospects: number; sinVerificar: number };
    counts: {
        byLastStage: Array<{ key: string; label: string; count: number }>;
        byLastIntent: Array<{ key: string; label: string; count: number }>;
        byVerificationStatus: Array<{ key: string; label: string; count: number }>;
    };
    items: ProspectStatsItem[];
};

function normalizeStageKey(stage: unknown): string {
    return typeof stage === "string" && stage.trim().length > 0 ? stage.trim() : "UNKNOWN";
}

function stageLabel(stage: string): string {
    if (stage === "start") return "Menú principal";
    if (stage === "ASESOR") return "Asesor";
    return stage;
}

function verificationLabel(status: string): string {
    if (status === "NONE") return "Sin verificar";
    return status;
}

function normalizeIntentKey(intent: unknown): string {
    return typeof intent === "string" && intent.trim().length > 0 ? intent.trim() : "UNKNOWN";
}

function intentLabel(intent: string): string {
    if (intent === "SALUDO") return "Menú inicial";
    if (intent === "FAQ_MENU") return "Menú FAQ";
    if (intent === "REQUISITOS") return "Requisitos";
    if (intent === "MONTOS_PLAZOS") return "Montos y plazos";
    if (intent === "EXPLICACION") return "Explicación / Cómo funciona";
    if (intent === "SOLICITUD") return "Solicitud (intención)";
    if (intent === "CONFIANZA") return "Confianza";
    if (intent === "ASESOR") return "Asesor";
    if (intent === "UNKNOWN") return "Unknown";
    return intent;
}

function toDateOrNull(v: unknown): Date | null {
    if (typeof v !== "string" || v.trim().length === 0) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
}

function endOfDay(d: Date): Date {
    const x = new Date(d);
    x.setHours(23, 59, 59, 999);
    return x;
}

function toSortedCounts(input: Map<string, number>, preferredOrder: string[]): Array<{ key: string; label: string; count: number }> {
    const entries = Array.from(input.entries());
    const orderIndex = new Map<string, number>(preferredOrder.map((k, i) => [k, i]));
    entries.sort((a, b) => {
        const ai = orderIndex.has(a[0]) ? (orderIndex.get(a[0]) as number) : 9999;
        const bi = orderIndex.has(b[0]) ? (orderIndex.get(b[0]) as number) : 9999;
        if (ai !== bi) return ai - bi;
        return a[0].localeCompare(b[0]);
    });
    return entries.map(([key, count]) => ({ key, label: stageLabel(key), count }));
}

// GET /api/stats/prospectos?from=YYYY-MM-DD&to=YYYY-MM-DD
export const getProspectsStats = async (req: Request, res: Response) => {
    try {
        const fromRaw = req.query.from;
        const toRaw = req.query.to;

        const from = toDateOrNull(fromRaw);
        const to = toDateOrNull(toRaw);

        const match: any = {};
        if (from || to) {
            match.lastUserInteractionAt = {};
            if (from) match.lastUserInteractionAt.$gte = from;
            if (to) match.lastUserInteractionAt.$lte = endOfDay(to);
        }

        const conversations = await Conversation.find(match).sort({ lastUserInteractionAt: -1 });

        const byLastStage = new Map<string, number>();
        const byLastIntent = new Map<string, number>();
        const byStatus = new Map<string, number>();

        let sinVerificar = 0;

        const items: ProspectStatsItem[] = conversations.map((c: any) => {
            const verificationStatus = typeof c?.verificationStatus === "string" ? c.verificationStatus : "NONE";
            const lastStage = normalizeStageKey(c?.stage);
            const lastIntent = normalizeIntentKey(c?.lastIntent);

            byLastStage.set(lastStage, (byLastStage.get(lastStage) || 0) + 1);
            byLastIntent.set(lastIntent, (byLastIntent.get(lastIntent) || 0) + 1);
            byStatus.set(verificationStatus, (byStatus.get(verificationStatus) || 0) + 1);

            if (verificationStatus === "NONE") sinVerificar += 1;

            return {
                waId: c.waId,
                verificationStatus,
                lastStage,
                lastIntent,
                lastUserInteractionAt: new Date(c.lastUserInteractionAt).toISOString(),
                createdAt: new Date(c.createdAt).toISOString(),
                updatedAt: new Date(c.updatedAt).toISOString()
            };
        });

        const resp: ProspectStatsResponse = {
            range: {
                from: from ? from.toISOString() : null,
                to: to ? endOfDay(to).toISOString() : null
            },
            totals: { prospects: conversations.length, sinVerificar },
            counts: {
                byLastStage: toSortedCounts(byLastStage, ["start", "ASESOR"]),
                byLastIntent: Array.from(byLastIntent.entries())
                    .sort((a, b) => {
                        const preferred = ["SALUDO", "REQUISITOS", "MONTOS_PLAZOS", "EXPLICACION", "SOLICITUD", "CONFIANZA", "ASESOR", "UNKNOWN"];
                        const ai = preferred.indexOf(a[0]);
                        const bi = preferred.indexOf(b[0]);
                        if (ai !== -1 || bi !== -1) {
                            if (ai === -1) return 1;
                            if (bi === -1) return -1;
                            return ai - bi;
                        }
                        return a[0].localeCompare(b[0]);
                    })
                    .map(([key, count]) => ({ key, label: intentLabel(key), count })),
                byVerificationStatus: Array.from(byStatus.entries())
                    .sort((a, b) => a[0].localeCompare(b[0]))
                    .map(([key, count]) => ({ key, label: verificationLabel(key), count }))
            },
            items
        };

        return res.status(200).json(resp);
    } catch (error) {
        console.error("Error fetching prospects stats:", error);
        return res.status(500).json({ message: "Error fetching prospects stats" });
    }
};
