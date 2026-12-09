// Frontera falsa de la limpieza de prospectos inactivos (spec-34) fuera de la BD: la bandera del env
// (`prospectPurgeEnabled`, apagada por defecto como en producción) y el borrado de archivos en disco de media.service
// (el borrado real de archivos lo cubre media.deleteFiles.test.ts). Los `vi.mock` están en setup/prospectPurge.setup.ts.
// Este archivo NO importa código de la app.
import { vi } from 'vitest';

/** El env que leen la limpieza y su barrido: solo la bandera. */
export const purgeEnv = { prospectPurgeEnabled: false };

/** Módulo falso de config/env.ts. */
export const fakeEnvModule = { env: purgeEnv };

/** `deleteMediaFiles` falso: registra qué archivos se pidieron borrar. */
export const purgeMedia = { deleteMediaFiles: vi.fn((): Promise<void> => Promise.resolve()) };

/** Módulo falso de services/media.service.ts (solo el borrado de archivos). */
export const fakeMediaModule = { deleteMediaFiles: purgeMedia.deleteMediaFiles };

/** Cada caso arranca con la bandera apagada y el borrado de archivos sin fallas. */
export function resetPurgeMocks(): void {
  purgeEnv.prospectPurgeEnabled = false;
  purgeMedia.deleteMediaFiles.mockReset();
  purgeMedia.deleteMediaFiles.mockImplementation(() => Promise.resolve());
}
