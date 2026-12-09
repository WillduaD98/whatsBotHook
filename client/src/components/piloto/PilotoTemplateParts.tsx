// Partes de la ventana "🔥 Piloto": los botones para elegir la plantilla con su ayuda, y los datos que pide.
import React from 'react';
import { optionButtonStyle } from '../../lib/modalStyles';
import { BENEFICIO_MAX, PILOTO_TEMPLATES } from '../../lib/pilotoTemplates';
import type { PilotoTemplateField, PilotoTemplatePartProps } from '../../types/piloto.types';
import { LabeledInput } from '../chat/LabeledInput';

/** Un botón por plantilla y la ayuda de la elegida. */
export const PilotoTemplatePicker: React.FC<PilotoTemplatePartProps> = ({ state }) => (
  <>
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
      {PILOTO_TEMPLATES.map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => state.selectTemplate({ id: option.id })}
          disabled={state.sending}
          style={optionButtonStyle({ active: option.id === state.template.id })}
        >
          {option.label}
        </button>
      ))}
    </div>
    <div style={{ fontSize: '0.85em', color: '#667' }}>
      <code>{state.template.id}</code> · {state.template.ayuda} Nombre, nivel y límite salen del CSV de Créditos; la racha se calcula sola con los pagos.
    </div>
  </>
);

/** Monto, fecha y beneficio, solo los que pide la plantilla elegida. */
export const PilotoTemplateFields: React.FC<PilotoTemplatePartProps> = ({ state }) => {
  const { values, sending } = state;
  const fields: readonly PilotoTemplateField[] = state.template.campos;
  const beneficioLength = values.beneficio.trim().length;
  return (
    <>
      {fields.includes('monto') && (
        <LabeledInput label='Monto del pago (el "$" lo pone el sistema)' value={values.monto} placeholder="750" disabled={sending}
          onChange={(e) => state.updateValues({ monto: e.target.value })} />
      )}
      {fields.includes('fecha') && (
        <LabeledInput label="Fecha de vencimiento (texto tal cual lo verá el cliente)" value={values.fecha} placeholder="vie 30 oct" disabled={sending}
          onChange={(e) => state.updateValues({ fecha: e.target.value })} />
      )}
      {fields.includes('beneficio') && (
        <LabeledInput
          label={`Beneficio que puede desbloquear (una línea, máx. ${BENEFICIO_MAX} caracteres · ${beneficioLength}/${BENEFICIO_MAX})`}
          value={values.beneficio} placeholder="un límite más alto en tu próximo crédito" disabled={sending} maxLength={BENEFICIO_MAX}
          onChange={(e) => state.updateValues({ beneficio: e.target.value })} />
      )}
    </>
  );
};
