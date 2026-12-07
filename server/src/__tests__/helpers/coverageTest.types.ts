// Types de los tests de cobertura configurable (spec-10). Se derivan de la firma real de `classifyCoverage`, así el
// test sigue el contrato del mapper sin repetir la forma del círculo.
import type { Types } from 'mongoose';
import type { classifyCoverage } from '../../mappers/coverageClassify.mapper.js';
import type { CoverageChangeAction, CoverageEntity } from '../../types/coverage.types.js';
import type { coverageDb } from './coverageDbMocks.js';

/** Entrada de `classifyCoverage`: la ubicación del prospecto y los círculos con su `active` efectivo. */
export type ClassifyCoverageCaseInput = Parameters<typeof classifyCoverage>[0];

/** Un círculo de la lista que recibe `classifyCoverage`. */
export type CoverageCircleFixture = ClassifyCoverageCaseInput['circles'][number];

/** Ubicación (lat/lng) que se clasifica. */
export type CoverageLocationFixture = ClassifyCoverageCaseInput['location'];

/** Entrada de `savedAs` (BD falsa): el id con que queda guardado lo que se crea. */
export type SavedAsInput = {
  id: string;
};

/** Entrada de `expectChangeLogged`: lo que debe decir la entrada del registro de cambios. */
export type ChangeLoggedInput = {
  action: CoverageChangeAction;
  entity: CoverageEntity;
  entityId: string;
  summaryIncludes: string;
};

/** Entrada de `writeFilter`: el modelo falso (estado o ciudad) y qué escritura revisar (0 = la primera). */
export type WriteCallInput = {
  model: (typeof coverageDb)['state'];
  call: number;
};

/** Filtro de una escritura por id (`findOneAndUpdate`): el `_id` y, si es condicional, el `active` que debe tener. */
export type WriteByIdFilter = {
  _id: Types.ObjectId | string;
  active?: boolean;
};
