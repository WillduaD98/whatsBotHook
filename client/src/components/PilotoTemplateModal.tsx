// Ventana para mandar a un chat una de las plantillas del piloto "droga del pago". Nombre, racha, nivel y límite los
// pone el servidor desde la BD (CSV de Créditos; la racha la calcula con los pagos, spec-33); aquí solo se captura lo que pide cada plantilla: monto, fecha y/o
// beneficio. El estado vive en components/piloto/usePilotoTemplate.
import React from 'react';
import type { PilotoTemplateModalProps } from '../types/piloto.types';
import { ModalActions, ModalShell } from './chat/ModalShell';
import { PilotoTemplateFields, PilotoTemplatePicker } from './piloto/PilotoTemplateParts';
import { usePilotoTemplate } from './piloto/usePilotoTemplate';

/** Plantillas, sus datos, el error y "Cancelar" / "Enviar". */
export const PilotoTemplateModal: React.FC<PilotoTemplateModalProps> = (props) => {
  const state = usePilotoTemplate(props);
  return (
    <ModalShell title="🔥 Piloto (plantilla)" busy={state.sending} onClose={props.onClose} scrollable>
      <div style={{ marginTop: '10px', display: 'grid', gap: '10px' }}>
        <PilotoTemplatePicker state={state} />
        <PilotoTemplateFields state={state} />
        {state.error && <div style={{ color: '#b00020', fontSize: '0.9em' }}>{state.error}</div>}
      </div>
      <ModalActions sending={state.sending} sendDisabled={state.sending} onCancel={props.onClose} onSend={state.send} />
    </ModalShell>
  );
};
