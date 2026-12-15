// Conexión a la BD al arrancar (config/db.ts, connectDB), caracterización de spec-57 antes de cambiar su console por el
// logger (sin cambio de comportamiento): conecta una sola vez con la URI de la configuración (aquí la de prueba de
// setup/app.setup.ts) y, si Mongo no responde, el error sube tal cual (falla nuestra, §9: el arranque lo maneja). El
// formato del mensaje de "conectado" no se fija: es lo que cambia en spec-57.
import mongoose from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectDB } from '../config/db.js';

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('connectDB', () => {
  it('conecta una vez con la URI de la configuración', async () => {
    const connect = vi.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);
    await connectDB();
    expect(connect.mock.calls).toStrictEqual([['mongodb://127.0.0.1:1/app-test']]);
  });

  it('Mongo no responde → el mismo error sube', async () => {
    const down = new Error('connection refused');
    vi.spyOn(mongoose, 'connect').mockRejectedValue(down);
    await expect(connectDB()).rejects.toBe(down);
  });
});
