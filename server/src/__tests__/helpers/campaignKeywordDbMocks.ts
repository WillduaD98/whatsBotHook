// BD falsa del catálogo de palabras de campaña (spec-06): los modelos CampaignKeyword y CampaignTouch. La comparten
// los tests del service y de las rutas (proyecto vitest "campanas"); los `vi.mock` están en
// setup/campaignKeyword.setup.ts. Este archivo NO importa código de la app: el setup lo carga dentro de `vi.hoisted`
// y los tests lo importan, así todos usan la misma instancia de cada `vi.fn`.
import { vi } from 'vitest';

/**
 * Un `vi.fn` por lectura/escritura de Mongo. Las consultas encadenadas de Mongoose terminan cada una en su propio
 * `lean()` para que cada caso diga qué devuelve cada lectura: `find()` sin filtro es el listado del panel
 * (`.sort().lean()` → `listLean`); con filtro, el catálogo del bot (`.lean()` → `activeLean`). La cadena es la
 * implementación del `vi.fn`, y `mockReset` (vitest 3) la restaura.
 */
export const campaignKeywordDb = {
  listLean: vi.fn(),
  activeLean: vi.fn(),
  byIdLean: vi.fn(),
  updatedLean: vi.fn(),
  updateOne: vi.fn(),
  aggregate: vi.fn(),
  sort: vi.fn(() => ({ lean: campaignKeywordDb.listLean })),
  find: vi.fn(() => ({ sort: campaignKeywordDb.sort, lean: campaignKeywordDb.activeLean })),
  findById: vi.fn(() => ({ lean: campaignKeywordDb.byIdLean, orFail: () => ({ lean: campaignKeywordDb.byIdLean }) })),
  findOneAndUpdate: vi.fn(() => ({ lean: campaignKeywordDb.updatedLean }))
};

/** Módulo falso de models/CampaignKeyword.ts: solo las operaciones que usa el service. */
export const fakeCampaignKeywordModule = {
  CampaignKeywordModel: {
    find: campaignKeywordDb.find,
    updateOne: campaignKeywordDb.updateOne,
    findById: campaignKeywordDb.findById,
    findOneAndUpdate: campaignKeywordDb.findOneAndUpdate
  }
};

/** Módulo falso de models/CampaignTouch.ts: solo el aggregate del conteo de prospectos. */
export const fakeCampaignTouchModule = { CampaignTouch: { aggregate: campaignKeywordDb.aggregate } };

/** Cada caso arranca con la BD vacía: ningún conteo de prospectos y las cadenas de consulta restauradas. */
export function resetCampaignKeywordDb(): void {
  for (const fake of Object.values(campaignKeywordDb)) fake.mockReset();
  campaignKeywordDb.aggregate.mockResolvedValue([]);
}
