// Sección "Buscar créditos" del panel: formulario por número de crédito (el servidor también busca por número de
// cliente, spec-56 E1c), tabla de resultados con su número de cliente y total encontrado.
import React from 'react';
import { CLIENT_NUMBER_LABEL, CREDIT_NUMBER_LABEL, clientNumberCell } from '../../lib/contactName';
import { CREDIT_SEARCH_LABEL } from '../../lib/credit';
import type { CreditsSearchSectionProps, CreditsTableProps } from '../../types/credit.types';

/** Tabla con los campos que el panel muestra de cada crédito. */
const CreditsTable: React.FC<CreditsTableProps> = ({ credits }) => (
  <div className="stats-table__wrap" style={{ marginTop: '12px' }}>
    <table className="stats-table">
      <thead>
        <tr>
          <th>{CREDIT_NUMBER_LABEL}</th>
          <th>{CLIENT_NUMBER_LABEL}</th>
          <th>Nombre</th>
          <th>CLABE</th>
          <th>Número de concepto</th>
          <th style={{ width: '80px' }}>Activo</th>
        </tr>
      </thead>
      <tbody>
        {credits.map((credit) => (
          <tr key={credit.id}>
            <td>{credit.numeroCredito}</td>
            <td>{clientNumberCell({ clientNumber: credit.numeroCliente })}</td>
            <td>{credit.nombre}</td>
            <td>{credit.clabe}</td>
            <td>{credit.referencia}</td>
            <td>{credit.activo ? 'Sí' : 'No'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** Búsqueda por número de crédito (vacío = los últimos cargados) con sus resultados. */
export const CreditsSearchSection: React.FC<CreditsSearchSectionProps> = ({ search }) => {
  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void search.runSearch({ numeroCredito: search.query });
  };

  return (
    <div className="stats-section">
      <div className="stats-section__title">Buscar créditos</div>

      <form onSubmit={onSubmit}>
        <div className="stats-filters" style={{ gridTemplateColumns: '1fr auto' }}>
          <div className="stats-filter">
            <label className="stats-label">{CREDIT_SEARCH_LABEL}</label>
            <input
              className="stats-input"
              type="text"
              value={search.query}
              onChange={(e) => search.setQuery(e.target.value)}
              placeholder="Déjalo vacío para ver los últimos cargados"
              disabled={search.loading}
            />
          </div>
          <div className="stats-filter stats-filter--apply">
            <label className="stats-label" style={{ visibility: 'hidden' }}>Buscar</label>
            <button type="submit" className="stats-button" disabled={search.loading}>
              {search.loading ? 'Buscando...' : 'Buscar'}
            </button>
          </div>
        </div>
      </form>

      {search.error && <div className="stats-error" style={{ marginTop: '12px' }}>{search.error}</div>}
      <CreditsTable credits={search.results} />
      <div className="stats-subtitle" style={{ marginTop: '8px' }}>Total encontrados: {search.total}</div>
    </div>
  );
};
