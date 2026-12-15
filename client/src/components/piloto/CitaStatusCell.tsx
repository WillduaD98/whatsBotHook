// Celda "Estado" de una cita de renovación (spec-55 E3a): un selector que guarda al cambiar. La primera vez a
// "Renovado" abre "Capturar crédito nuevo" (spec-55 E3b-3); volver a "Renovado" con el crédito ya capturado, o salir
// de él (mueven nivel y renovaciones del cliente), primero pide confirmar con "Aceptar" y "Cancelar".
import React, { useState } from 'react';
import { CITA_STATUS_CHOICES } from '../../lib/citaStatus';
import { CITA_STATUS_CHANGE_TEXTS, citaStatusChoiceAction, citaStatusConfirmText } from '../../lib/pilotoPanel';
import type { CitaRowProps, RenovacionCitaStatus } from '../../types/piloto.types';

/** El selector, o la confirmación del estado elegido mientras no se acepte o cancele. */
export const CitaStatusCell: React.FC<CitaRowProps> = ({ cita, state }) => {
  const [pending, setPending] = useState<RenovacionCitaStatus | null>(null);
  const save = (status: RenovacionCitaStatus) => {
    setPending(null);
    void state.changeStatus({ id: cita.id, status });
  };
  const choose = (chosen: RenovacionCitaStatus) => {
    const action = citaStatusChoiceAction({ cita, chosen });
    if (action === 'capture') state.capture.open({ cita });
    else if (action === 'confirm') setPending(chosen);
    else if (action === 'save') save(chosen);
  };

  if (pending) {
    return (
      <div>
        <div>{citaStatusConfirmText({ from: cita.status, to: pending })}</div>
        <button className="stats-button" disabled={state.saving} onClick={() => save(pending)}>{CITA_STATUS_CHANGE_TEXTS.accept}</button>
        <button className="stats-button" disabled={state.saving} onClick={() => setPending(null)}>{CITA_STATUS_CHANGE_TEXTS.cancel}</button>
      </div>
    );
  }
  return (
    <select className="stats-input" value={cita.status} disabled={state.saving}
      onChange={(e) => {
        const chosen = CITA_STATUS_CHOICES.find((choice) => choice.value === e.target.value)?.value;
        if (chosen) choose(chosen);
      }}>
      {CITA_STATUS_CHOICES.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
    </select>
  );
};
