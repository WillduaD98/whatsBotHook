// Quién es el renglón de la Cartera: el nombre del CSV (o su teléfono si no trae), su número de cliente justo debajo
// (spec-56 E1c; nada si no tiene), su número de crédito, el teléfono
// ligado al crédito (spec-41), en qué pago va y su racha (spec-42) y, si a un pago ya cerrado le rechazaron un
// comprobante, el aviso de lo que falta (spec-18). Lo usan la tabla y las tarjetas.
import React from 'react';
import { clientNumberLabel, contactPhone, creditNumberLabel } from '../../lib/contactName';
import { portfolioRowName, shortfallLabel } from '../../lib/portfolio';
import { progressLine } from '../../lib/portfolioProgress';
import type { PortfolioCellProps } from '../../types/portfolio.types';

/** El nombre en negritas, su número de cliente, el crédito, el teléfono y el avance abajo en gris y el aviso en ámbar si falta algo. */
export const PortfolioClient: React.FC<PortfolioCellProps> = ({ row }) => {
  const shortfall = shortfallLabel({ row });
  const progress = progressLine({ row });
  const clientNumber = clientNumberLabel({ clientNumber: row.clientNumber });
  return (
    <div>
      <strong className="tw:block tw:font-semibold">{portfolioRowName({ row })}</strong>
      {clientNumber && <span className="tw:block tw:text-xs tw:font-medium tw:text-ink">{clientNumber}</span>}
      <span className="tw:block tw:text-xs tw:text-muted">{creditNumberLabel({ creditNumber: row.numeroCredito })}</span>
      <span className="tw:block tw:text-xs tw:text-muted">{row.waId ? `tel. ${contactPhone({ waId: row.waId })}` : 'Sin teléfono'}</span>
      {progress && <span className="tw:block tw:text-xs tw:font-medium tw:text-ink">{progress}</span>}
      {shortfall && <span className="tw:mt-1 tw:block tw:max-w-60 tw:text-xs tw:font-medium tw:text-warning">{shortfall}</span>}
    </div>
  );
};
