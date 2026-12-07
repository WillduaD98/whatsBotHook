// Preparación compartida de los tests que importan la app o sus módulos con config (spec-03c, proyecto vitest
// "app"): config/env.ts y auth.service exigen estas variables al importarse. Valores de prueba ANTES de cualquier
// import del archivo de test y dotenv neutralizado para que ningún test cargue el .env real (CLAUDE.md §14).
// Si un archivo necesita un valor particular que mueve su esperado (p.ej. un token marcado para revisar que no se
// filtra), lo sobreescribe en su propio archivo con un comentario de por qué: corre después de este setup.
import { vi } from 'vitest';

vi.hoisted(() => {
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/app-test';
  process.env.JWT_SECRET = 'test-jwt-secret-app';
  // auth.service arma la lista de usuarios al importarse (vía las rutas). Ningún test de este grupo hace login:
  // basta un usuario con hash de formato bcrypt ficticio para que el módulo cargue.
  process.env.AUTH_USERNAME = 'app-tester';
  process.env.AUTH_PASSWORD_HASH = `$2b$10$${'a'.repeat(53)}`;
});

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));
