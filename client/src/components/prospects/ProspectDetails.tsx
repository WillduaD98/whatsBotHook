// Datos de una solicitud: quién es, de dónde viene y su negocio, con el estimado de la calculadora.
import React from 'react';
import { kindStyle } from '../../lib/coverage';
import { formatPesos } from '../../lib/pilotoPanel';
import { flagsLabel, openDaysLabel, placeLabel } from '../../lib/prospect';
import type { ProspectDetailsProps } from '../../types/prospect.types';

/** Nombre, teléfono, campaña, lugar, cobertura, marcas, negocio, días, monto, plazo y pago estimado. */
export const ProspectDetails: React.FC<ProspectDetailsProps> = ({ prospect }) => (
  <div className="stats-subtitle" style={{ display: 'grid', gap: '4px' }}>
    <div><strong>{prospect.fullName ?? 'Sin nombre'}</strong> · {prospect.waId}</div>
    <div>Campaña: {prospect.campaignKeyword ?? '—'} · {placeLabel({ prospect })}</div>
    <div>
      Cobertura: {prospect.coverageKind ? kindStyle({ kind: prospect.coverageKind }).label : '—'} · Marcas: {flagsLabel({ prospect })}
    </div>
    <div>Vende: {prospect.businessDescription ?? '—'} · Abre: {openDaysLabel({ prospect })}</div>
    <div>
      Monto: {prospect.amount === null ? '—' : formatPesos({ monto: prospect.amount })} · Plazo:{' '}
      {prospect.termWeeks === null ? '—' : `${prospect.termWeeks} semanas`} · Pago estimado:{' '}
      {prospect.weeklyPayment === null ? '—' : formatPesos({ monto: prospect.weeklyPayment })}
    </div>
  </div>
);
