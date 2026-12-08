// Raíz del panel (spec-06 E3): se lee como índice. Sin sesión muestra el login; con sesión, la lista de chats, la
// pantalla de la ruta actual y el menú ☰. Las pantallas marcadas en la tabla (el Embudo, spec-14 A3) van a todo el
// ancho y sin la lista de chats; al salir de ellas todo vuelve a como estaba. La navegación, la sesión y su cierre automático viven en components/app/;
// la tabla de pantallas, en lib/routes.ts.
import { useCallback, useState } from 'react';
import { AdminScreen } from './components/app/AdminScreen';
import { LoginForm } from './components/app/LoginForm';
import { NavigationMenu } from './components/app/NavigationMenu';
import { useAuthSession } from './components/app/useAuthSession';
import { useNavigation } from './components/app/useNavigation';
import { useSessionTimeout } from './components/app/useSessionTimeout';
import { Sidebar } from './components/Sidebar';
import { CHATS_PATH, hidesChatList } from './lib/routes';
import type { ConversationDto } from './types/conversation.types';
import './index.css';

/** Panel del admin: login, chats y pantallas; cerrar sesión (o un 401) también cierra el chat abierto. */
function App() {
  const { path, navigate } = useNavigation();
  const [selectedConversation, setSelectedConversation] = useState<ConversationDto | null>(null);
  const { authToken, login, signOut } = useAuthSession({ path, navigate });

  const handleUnauthorized = useCallback(() => {
    setSelectedConversation(null);
    signOut();
  }, [signOut]);
  useSessionTimeout({ authToken, onExpire: handleUnauthorized });

  if (!authToken) return <LoginForm login={login} />;

  const hasSelection = selectedConversation !== null || path !== CHATS_PATH;
  const fullScreen = hidesChatList({ path });
  return (
    <div className={`app-container ${hasSelection ? 'has-selection' : ''} ${fullScreen ? 'tw:max-w-none' : ''}`}>
      {!fullScreen && (
        <Sidebar
          onSelectConversation={setSelectedConversation}
          selectedConversationId={selectedConversation?.id}
          authToken={authToken}
          onUnauthorized={handleUnauthorized}
          onLogout={handleUnauthorized}
        />
      )}
      <AdminScreen
        path={path}
        onNavigate={navigate}
        authToken={authToken}
        onUnauthorized={handleUnauthorized}
        selectedConversation={selectedConversation}
        onCloseConversation={() => setSelectedConversation(null)}
      />
      <NavigationMenu path={path} navigate={navigate} />
    </div>
  );
}

export default App;
