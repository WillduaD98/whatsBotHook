// Etapa y estado de verificación del chat abierto, con los selectores del panel de acciones del asesor.
import { useEffect, useState } from 'react';
import { runChatAction } from '../../lib/chatAction';
import { updateConversation } from '../../lib/conversation';
import type { ConversationControlsState, OpenChatInput, SelectValueInput } from '../../types/chat.types';

/**
 * Toma la etapa y el estado de la conversación (se vuelven a tomar si cambia) y los cambia en el servidor; el valor
 * en pantalla solo cambia si el servidor lo aceptó. Mismos avisos que antes si falla.
 */
export function useConversationControls(input: OpenChatInput): ConversationControlsState {
  const { conversation, authToken, onUnauthorized } = input;
  const [stage, setStage] = useState(conversation.stage || 'start');
  const [verificationStatus, setVerificationStatus] = useState(conversation.verificationStatus || 'NONE');

  useEffect(() => {
    setStage(conversation.stage);
    setVerificationStatus(conversation.verificationStatus || 'NONE');
  }, [conversation]);

  const changeStage = async (change: SelectValueInput) => {
    const result = await runChatAction({
      request: () => updateConversation({ authToken, waId: conversation.waId, patch: { stage: change.value } }),
      onUnauthorized,
      serverErrorMessage: 'Error al actualizar el estado en el servidor',
      connectionErrorMessage: 'Error de conexión al actualizar estado'
    });
    if (result) setStage(change.value);
  };

  const changeVerificationStatus = async (change: SelectValueInput) => {
    const result = await runChatAction({
      request: () => updateConversation({ authToken, waId: conversation.waId, patch: { verificationStatus: change.value } }),
      onUnauthorized,
      serverErrorMessage: 'Error al actualizar el estatus de verificación',
      connectionErrorMessage: 'Error de conexión al actualizar estatus'
    });
    if (result) setVerificationStatus(change.value);
  };

  return { stage, verificationStatus, changeStage, changeVerificationStatus };
}
