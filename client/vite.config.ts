// Configuración de Vite del panel: plugins de React y de Tailwind (solo lo usan las pantallas nuevas, spec-14), de
// dónde lee las variables de entorno (el .env del servidor) y el servidor de desarrollo (puerto 3000, abre el
// navegador al arrancar).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Un solo .env para servidor y panel (spec-10, WD 2026-12-04): el panel lee server/.env. Vite solo pasa al
  // bundle las variables con prefijo VITE_; los secretos del servidor no entran.
  envDir: '../server',
  server: {
    port: 3000,
    open: true
  }
});
