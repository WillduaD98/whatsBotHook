// Sección "Citas de renovación" de la pantalla 🔥 Piloto: filtro por estado, tabla y total.
import React from 'react';
import { CITA_STATUS_OPTIONS } from '../../lib/citaStatus';
import { localDateTime } from '../../lib/chatDates';
import { citaStatusLabel, formatFechaCita, formatPesos, toCitaStatusFilter } from '../../lib/pilotoPanel';
import type { CitaRowProps, CitasSectionProps } from '../../types/piloto.types';

/** Columnas de la tabla, en su orden. */
const CITA_COLUMNS = ['Fecha de visita', 'Cliente', 'Crédito', 'Monto', 'Plazo', 'Cuota estimada', 'Estado', 'Agendada'] as const;

/** Una cita: sin fecha o sin nombre muestra "—" (igual que antes). */
const CitaRow: React.FC<CitaRowProps> = ({ cita }) => (
  <tr>
    <td>{formatFechaCita({ date: cita.fechaCita })}</td>
    <td>
      <div>{cita.nombre || '—'}</div>
      <div style={{ fontSize: '0.85em', color: '#667' }}>{cita.waId}</div>
    </td>
    <td>{cita.numeroCredito}</td>
    <td>{formatPesos({ monto: cita.monto })}</td>
    <td>{cita.plazoSemanas} semanas</td>
    <td>{formatPesos({ monto: cita.cuotaSemanal })}/semana</td>
    <td>{citaStatusLabel({ status: cita.status })}</td>
    <td>{localDateTime({ date: cita.createdAt })}</td>
  </tr>
);

/** Filtro de estado, el error, la tabla (o "No hay citas con este estado") y el total. */
export const CitasSection: React.FC<CitasSectionProps> = ({ state }) => (
  <div className="stats-section">
    <div className="stats-section__title">Citas de renovación</div>
    <div className="stats-filters" style={{ gridTemplateColumns: '1fr' }}>
      <div className="stats-filter">
        <label className="stats-label">Estado</label>
        <select className="stats-input" value={state.status} disabled={state.loading}
          onChange={(e) => state.setStatus({ status: toCitaStatusFilter({ value: e.target.value }) })}>
          {CITA_STATUS_OPTIONS.map((option) => <option key={option.value || 'todas'} value={option.value}>{option.label}</option>)}
        </select>
      </div>
    </div>
    {state.error && <div className="stats-error" style={{ marginTop: '12px' }}>{state.error}</div>}
    <div className="stats-table__wrap" style={{ marginTop: '12px' }}>
      <table className="stats-table">
        <thead><tr>{CITA_COLUMNS.map((column) => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>
          {state.citas.map((cita) => <CitaRow key={cita.id} cita={cita} />)}
          {!state.loading && state.citas.length === 0 && (
            <tr><td colSpan={8} style={{ textAlign: 'center', color: '#667' }}>No hay citas con este estado</td></tr>
          )}
        </tbody>
      </table>
    </div>
    <div className="stats-subtitle" style={{ marginTop: '8px' }}>Total: {state.citas.length}</div>
  </div>
);
