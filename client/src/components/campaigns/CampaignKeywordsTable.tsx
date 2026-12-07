// Tabla del catálogo de palabras de campaña: palabra, si está activa, prospectos que trajo, fecha de alta y el botón
// para activarla o desactivarla. No hay borrar (spec-06): una palabra que ya no se usa se desactiva.
import React from 'react';
import { formatCampaignDate } from '../../lib/campaign';
import type { CampaignKeywordRowProps, CampaignKeywordsTableProps } from '../../types/campaign.types';

/** Una palabra con su botón; mientras se actualiza, el botón queda deshabilitado. */
const CampaignKeywordRow: React.FC<CampaignKeywordRowProps> = ({ item, toggle }) => (
  <tr>
    <td><strong>{item.keyword}</strong></td>
    <td>{item.active ? 'Activa' : 'Inactiva'}</td>
    <td>{item.prospectCount}</td>
    <td>{formatCampaignDate({ iso: item.createdAt })}</td>
    <td>
      <button className="stats-button" disabled={toggle.updatingId === item.id} onClick={() => void toggle.toggle(item)}>
        {item.active ? 'Desactivar' : 'Activar'}
      </button>
    </td>
  </tr>
);

/** Tabla con un renglón por palabra; sin palabras muestra un aviso. */
export const CampaignKeywordsTable: React.FC<CampaignKeywordsTableProps> = ({ items, toggle }) => (
  <div className="stats-table__wrap" style={{ marginTop: '12px' }}>
    <table className="stats-table">
      <thead>
        <tr>
          <th>Palabra</th>
          <th style={{ width: '100px' }}>Estado</th>
          <th style={{ width: '110px' }}>Prospectos</th>
          <th style={{ width: '120px' }}>Fecha de alta</th>
          <th style={{ width: '130px' }}>Acciones</th>
        </tr>
      </thead>
      <tbody>
        {items.length === 0 ? (
          <tr>
            <td colSpan={5}>Todavía no hay palabras de campaña.</td>
          </tr>
        ) : (
          items.map((item) => <CampaignKeywordRow key={item.id} item={item} toggle={toggle} />)
        )}
      </tbody>
    </table>
  </div>
);
