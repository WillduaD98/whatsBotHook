// Ventana "🔥 Piloto": la plantilla elegida, los datos que pide y su envío al chat.
import { useState } from 'react';
import { missingPilotoFieldsMessage, PILOTO_TEMPLATES, sendPilotoTemplate } from '../../lib/pilotoTemplates';
import type { PilotoTemplateModalProps, PilotoTemplateOption, PilotoTemplateState, PilotoTemplateValues } from '../../types/piloto.types';

/** Plantilla que viene elegida al abrir (Hoy toca, día 0). */
const DEFAULT_TEMPLATE_ID: PilotoTemplateOption['id'] = 'due_date_action';

/**
 * Si falta un dato de la plantilla, lo avisa; si no, la manda, entrega el mensaje enviado y cierra. Si falla, muestra
 * el mensaje del servidor (o "Error al enviar la plantilla"). 401 → `onUnauthorized`.
 */
export function usePilotoTemplate(input: PilotoTemplateModalProps): PilotoTemplateState {
  const { waId, authToken, onUnauthorized, onClose, onSent } = input;
  const [templateId, setTemplateId] = useState(DEFAULT_TEMPLATE_ID);
  const [values, setValues] = useState<PilotoTemplateValues>({ monto: '', fecha: '', beneficio: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const template = PILOTO_TEMPLATES.find((option) => option.id === templateId) ?? PILOTO_TEMPLATES[0];

  const send = async () => {
    if (sending) return;
    const missing = missingPilotoFieldsMessage({ template, values });
    if (missing) return setError(missing);
    setSending(true);
    setError(null);
    try {
      const outcome = await sendPilotoTemplate({ authToken, waId, plantilla: template.id, values });
      if (outcome.status === 'unauthorized') return onUnauthorized();
      onSent(outcome.data);
      onClose();
    } catch (e: unknown) {
      setError((e instanceof Error && e.message) || 'Error al enviar la plantilla');
    } finally {
      setSending(false);
    }
  };

  return {
    template,
    selectTemplate: (selected) => setTemplateId(selected.id),
    values,
    updateValues: (changes) => setValues((current) => ({ ...current, ...changes })),
    sending,
    error,
    send
  };
}
