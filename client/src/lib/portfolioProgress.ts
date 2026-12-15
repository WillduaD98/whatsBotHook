// Textos del avance y la racha de un renglón de la Cartera (spec-42): "Pago 6 de 8 · faltan $1,200.00" (el pago que
// toca = realizados + 1; sin saldo en el CSV, sin "faltan"), "Liquidado · 8 de 8" cuando ya no le faltan pagos, y
// "🔥 Racha 3" con la racha del perfil del piloto, y su nivel con su recompensa del catálogo (spec-55 E3a). Sin avance o
// sin perfil, no se muestra nada.
import type { PortfolioRowInput } from '../types/portfolio.types';
import { formatPesos } from './pilotoPanel';

/** En qué pago va y cuánto falta, o `null` si el crédito no tiene avance (CSV sin esas columnas). */
export function progressLabel(input: PortfolioRowInput): string | null {
  const { progress } = input.row;
  if (!progress) return null;
  const { totalPayments, paymentsMade, remainingPayments, balance } = progress;
  if (remainingPayments === 0) return `Liquidado · ${paymentsMade} de ${totalPayments}`;
  const payment = `Pago ${paymentsMade + 1} de ${totalPayments}`;
  return balance === null ? payment : `${payment} · faltan ${formatPesos({ monto: balance })}`;
}

/** "🔥 Racha {n}" (también con 0), o `null` sin perfil del piloto (sin racha no hay 0). */
export function streakLabel(input: PortfolioRowInput): string | null {
  const { streak } = input.row;
  return streak === null ? null : `🔥 Racha ${streak}`;
}

/**
 * "🏅 Nivel {N} · {nombre}" con el nombre del catálogo, "🏅 Nivel {N}" si el nivel no está en él, o `null` sin perfil
 * del piloto (textos aprobados por WD, spec-55 E3a).
 */
export function levelLabel(input: PortfolioRowInput): string | null {
  const { level, levelName } = input.row;
  if (level === null) return null;
  return levelName === null ? `🏅 Nivel ${level}` : `🏅 Nivel ${level} · ${levelName}`;
}

/** "🎁 {recompensa}" del nivel, o `null` si no tiene recompensa (vacía o el nivel no está en el catálogo). */
export function rewardLabel(input: PortfolioRowInput): string | null {
  const { levelReward } = input.row;
  return levelReward ? `🎁 ${levelReward}` : null;
}

/**
 * El avance, la racha, el nivel y su recompensa en una línea ("Pago 6 de 8 · faltan $1,200.00 · 🔥 Racha 3 · 🏅 Nivel 2
 * · Plata · 🎁 Tasa preferente"), o `null` si no hay ninguno.
 */
export function progressLine(input: PortfolioRowInput): string | null {
  const parts = [progressLabel(input), streakLabel(input), levelLabel(input), rewardLabel(input)].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}
