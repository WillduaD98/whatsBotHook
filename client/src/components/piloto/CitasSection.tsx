// Sección "Citas de renovación" de la pantalla 🔥 Piloto: filtro por estado, tabla (con el selector "Estado" de cada
// cita, spec-55 E3a, con "Capturar crédito nuevo" al renovar, spec-55 E3b-3, y "Reagendar" en las abiertas, spec-55
// E3c, con el aviso de cómo le fue) y total.
import React from 'react';
import { CITA_STATUS_OPTIONS, isCitaOpen } from '../../lib/citaStatus';
import { localDateTime } from '../../lib/chatDates';
import { CREDIT_NUMBER_LABEL } from '../../lib/contactName';
import { FUNNEL_RESCHEDULE_BUTTON } from '../../lib/funnelContact';
import { formatFechaCita, formatPesos, toCitaStatusFilter } from '../../lib/pilotoPanel';
import type { CitaRowProps, CitasSectionProps } from '../../types/piloto.types';
import { PanelNoticeBanner } from '../funnel/PanelNoticeBanner';
import { CitaRescheduleDialog } from './CitaRescheduleDialog';
import { CitaStatusCell } from './CitaStatusCell';
import { RenewalCaptureDialog } from './RenewalCaptureDialog';

/** Columnas de la tabla, en su orden. */
const CITA_COLUMNS = ['Fecha de visita', 'Cliente', CREDIT_NUMBER_LABEL, 'Monto', 'Plazo', 'Cuota estimada', 'Estado', 'Agendada'] as const;

/** Fecha de la visita y, si la cita sigue abierta, el botón "Reagendar" (spec-55 E3c). */
const CitaDateCell: React.FC<CitaRowProps> = ({ cita, state }) => (
  <td>
    <div>{formatFechaCita({ date: cita.fechaCita })}</div>
    {isCitaOpen(cita) && (
      <button className="stats-button" disabled={state.saving} onClick={() => state.reschedule.open({ cita })}>
        {FUNNEL_RESCHEDULE_BUTTON}
      </button>
    )}
  </td>
);

/** Una cita: sin fecha o sin nombre muestra "—" (igual que antes). */
const CitaRow: React.FC<CitaRowProps> = ({ cita, state }) => (
  <tr>
    <CitaDateCell cita={cita} state={state} />
    <td>
      <div>{cita.nombre || '—'}</div>
      <div style={{ fontSize: '0.85em', color: '#667' }}>{cita.waId}</div>
    </td>
    <td>{cita.numeroCredito}</td>
    <td>{formatPesos({ monto: cita.monto })}</td>
    <td>{cita.plazoSemanas} semanas</td>
    <td>{formatPesos({ monto: cita.cuotaSemanal })}/semana</td>
    <td><CitaStatusCell cita={cita} state={state} /></td>
    <td>{localDateTime({ date: cita.createdAt })}</td>
  </tr>
);

/** Filtro de estado, el error, la tabla (o "No hay citas con este estado") y el total. */
export const CitasSection: React.FC<CitasSectionProps> = ({ state }) => (
  <div className="stats-section">
    <div className="stats-section__title">Citas de renovación</div>
    <PanelNoticeBanner notice={state.reschedule} />
    <CitaRescheduleDialog reschedule={state.reschedule} />
    <RenewalCaptureDialog capture={state.capture} />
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
          {state.citas.map((cita) => <CitaRow key={cita.id} cita={cita} state={state} />)}
          {!state.loading && state.citas.length === 0 && (
            <tr><td colSpan={8} style={{ textAlign: 'center', color: '#667' }}>No hay citas con este estado</td></tr>
          )}
        </tbody>
      </table>
    </div>
    <div className="stats-subtitle" style={{ marginTop: '8px' }}>Total: {state.citas.length}</div>
  </div>
);
