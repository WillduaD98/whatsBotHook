// Panel de acciones del asesor (⚙️): etapa, estado de verificación y los botones de plantillas. El selector de
// suscripción y el botón "📩 Consejo semanal" se quitaron (spec-08).
import React from 'react';
import { CONVERSATION_STAGE_OPTIONS } from '../../lib/conversation';
import type { AdvisorActionButtonProps, AdvisorPanelProps } from '../../types/chat.types';

/** Estilo base de los selectores. */
const SELECT_STYLE: React.CSSProperties = { padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.9em' };

/** Botón de una acción del asesor (mismo estilo para todas). */
const AdvisorActionButton: React.FC<AdvisorActionButtonProps> = ({ title, onClick, children }) => (
  <button
    onClick={onClick}
    style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #ccc', background: '#fff', cursor: 'pointer', fontSize: '0.9em' }}
    title={title}
  >
    {children}
  </button>
);

/** Selectores de etapa y de verificación y los 3 botones de plantillas. */
export const AdvisorPanel: React.FC<AdvisorPanelProps> = ({ controls, onOpenReminder, onOpenProofVideo, onOpenPiloto }) => {
  return (
    <div className="advisor-panel">
      <div style={{ display: 'flex', gap: '10px', marginTop: '5px', flexWrap: 'wrap', alignItems: 'center' }}>
        <select value={controls.stage} onChange={(e) => controls.changeStage({ value: e.target.value })} style={SELECT_STYLE}>
          {CONVERSATION_STAGE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <select
          value={controls.verificationStatus}
          onChange={(e) => controls.changeVerificationStatus({ value: e.target.value })}
          style={SELECT_STYLE}
        >
          <option value="NONE">Sin Verificar</option>
        </select>
        <AdvisorActionButton title="Enviar plantilla recordatorio_de_pago1" onClick={onOpenReminder}>💳 Recordatorio de pago</AdvisorActionButton>
        <AdvisorActionButton title="Enviar plantilla ejemplo_comprobante_pago" onClick={onOpenProofVideo}>📹 Video comprobante</AdvisorActionButton>
        <AdvisorActionButton
          title="Enviar plantillas del piloto: faltan_dos_dias_pago_racha, streak_alert, due_date_action, prox_credito_gancho"
          onClick={onOpenPiloto}
        >
          🔥 Piloto
        </AdvisorActionButton>
      </div>
    </div>
  );
};
