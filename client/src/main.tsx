// Entrada del panel: monta la app y carga una sola vez los estilos globales y las letras de las pantallas nuevas
// (Inter y Space Grotesk, servidas desde el propio panel: no se le pide nada a Google, spec-14).
import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import App from './App';
import './index.css';

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}