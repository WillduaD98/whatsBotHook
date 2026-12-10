// Estado de entrega del último recordatorio de un crédito en la Cartera (spec-40): "Recordatorio · Entregado · fecha"
// en gris, o "⚠ No entregado · code: título · fecha" en rojo para que se vea el número malo sin abrir el chat. Lo usan
// la tarjeta (celular) y la tabla (escritorio).
import React from 'react';
import { lastReminderLabel } from '../../lib/portfolio';
import type { PortfolioLastReminderProps } from '../../types/portfolio.types';

/** La línea, o nada si el crédito no tiene un recordatorio mandado desde la Cartera. */
export const PortfolioLastReminder: React.FC<PortfolioLastReminderProps> = ({ row, className }) => {
  const label = lastReminderLabel({ row });
  if (!label) return null;
  const failed = row.lastReminder?.status === 'failed';
  return <span className={`${className} tw:text-xs ${failed ? 'tw:text-danger' : 'tw:text-muted'}`}>{label}</span>;
};
