// Chat abierto (spec-08 1c): encabezado, panel de acciones del asesor, ventanas de plantillas, historial y caja de
// texto. Se lee como índice: el estado vive en los hooks de components/chat/.
import React, { useState } from 'react';
import type { OpenChatProps } from '../../types/chat.types';
import { PilotoTemplateModal } from '../PilotoTemplateModal';
import { AdvisorPanel } from './AdvisorPanel';
import { ChatHeader } from './ChatHeader';
import { ChatInput } from './ChatInput';
import { MessageList } from './MessageList';
import { PaymentReminderModal } from './PaymentReminderModal';
import { ProofVideoModal } from './ProofVideoModal';
import { useChatComposer } from './useChatComposer';
import { useChatScroll } from './useChatScroll';
import { useChatMessages } from './useChatMessages';
import { useConversationControls } from './useConversationControls';
import { usePaymentReminder } from './usePaymentReminder';
import { useProofVideo } from './useProofVideo';

/** El chat de una conversación, como lo ve el asesor. */
export const OpenChat: React.FC<OpenChatProps> = ({ conversation, authToken, onUnauthorized, onBack }) => {
  const chat = { conversation, authToken, onUnauthorized };
  const history = useChatMessages(chat);
  const { messages, loading, loadingOlder, addMessage } = history;
  const controls = useConversationControls(chat);
  const composer = useChatComposer({ ...chat, onSent: addMessage });
  const proofVideo = useProofVideo({ ...chat, onSent: addMessage });
  const reminder = usePaymentReminder({ ...chat, onSent: addMessage });
  const scroll = useChatScroll({ ...history, waId: conversation.waId });
  const [actionsOpen, setActionsOpen] = useState(false);
  const [pilotoOpen, setPilotoOpen] = useState(false);

  return (
    <div className="chat-window">
      <ChatHeader conversation={conversation} stage={controls.stage} onBack={onBack} onToggleActions={() => setActionsOpen((open) => !open)} />
      {actionsOpen && (
        <AdvisorPanel
          controls={controls}
          onOpenReminder={reminder.openModal}
          onOpenProofVideo={proofVideo.openModal}
          onOpenPiloto={() => setPilotoOpen(true)}
        />
      )}
      {pilotoOpen && (
        <PilotoTemplateModal
          waId={conversation.waId}
          authToken={authToken}
          onUnauthorized={onUnauthorized}
          onClose={() => setPilotoOpen(false)}
          onSent={addMessage}
        />
      )}
      {proofVideo.open && <ProofVideoModal waId={conversation.waId} state={proofVideo} />}
      {reminder.open && <PaymentReminderModal state={reminder} />}
      <MessageList
        messages={messages}
        loading={loading}
        loadingOlder={loadingOlder}
        containerRef={scroll.containerRef}
        onScroll={scroll.onScroll}
        authToken={authToken}
        onUnauthorized={onUnauthorized}
      />
      <ChatInput stage={controls.stage} composer={composer} />
    </div>
  );
};
