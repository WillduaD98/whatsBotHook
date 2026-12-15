// Types del catálogo de niveles en la pantalla 🔥 Piloto (spec-55 E1): lo que manda el servidor, el formulario de un
// nivel, las llamadas y lo que entrega su hook a las secciones. Solo types (§25); funciones y textos en lib/.
import type { z } from 'zod';
import type { loyaltyLevelDtoSchema, loyaltyLevelListSchema } from '../schemas/loyaltyLevel.schema';
import type { ApiAccessInput, ApiOutcome } from './api.types';

/** Un nivel como lo manda el servidor (número, nombre, recompensa e imagen o `null`). */
export type LoyaltyLevelDto = z.output<typeof loyaltyLevelDtoSchema>;

/** Respuesta de la lista de niveles. */
export type LoyaltyLevelListDto = z.output<typeof loyaltyLevelListSchema>;

/** Lo que escribe la persona en el formulario de un nivel, como texto (el número se revisa al guardar). */
export type LoyaltyLevelForm = {
  number: string;
  name: string;
  reward: string;
};

/** Un nivel listo para mandar al servidor (ya revisado en el panel). */
export type LoyaltyLevelBody = {
  number: number;
  name: string;
  reward: string;
};

/** Resultado de revisar el formulario: el nivel listo o el texto de lo que hay que corregir. */
export type LoyaltyLevelFormCheck = { ok: true; body: LoyaltyLevelBody } | { ok: false; message: string };

/** Entrada de `checkLevelForm`: lo escrito en el formulario. */
export type LoyaltyLevelFormInput = {
  form: LoyaltyLevelForm;
};

/** Entrada de las llamadas que solo necesitan la sesión. */
export type LoyaltyLevelsRequestInput = Pick<ApiAccessInput, 'authToken'>;

/** Entrada de las llamadas sobre un nivel ya revisado (alta o edición). */
export type LoyaltyLevelSaveRequestInput = LoyaltyLevelsRequestInput & {
  body: LoyaltyLevelBody;
};

/** Entrada de las llamadas sobre un nivel por su número (borrar). */
export type LoyaltyLevelNumberRequestInput = LoyaltyLevelsRequestInput & {
  number: number;
};

/** Entrada de la subida de la imagen de un nivel: la sesión, el nivel y el archivo. */
export type LoyaltyLevelImageRequestInput = LoyaltyLevelNumberRequestInput & {
  imagen: File;
};

/** Entrada de las funciones sobre un nivel del catálogo (`levelFormOf`, `levelDeleteConfirmText`). */
export type LoyaltyLevelItemInput = {
  level: LoyaltyLevelDto;
};

/** Entrada de la subida desde una fila: el nivel y el archivo elegido. */
export type LevelImageUploadInput = {
  number: number;
  imagen: File;
};

/** Entrada de borrar desde una fila: el número del nivel. */
export type LevelRemoveInput = {
  number: number;
};

/** El catálogo como lo pide su hook: los niveles, si cargan, el error de la carga y cómo volver a pedirlo. */
export type LoyaltyLevelsList = {
  levels: LoyaltyLevelDto[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

/** Entrada del hook de acciones: qué hacer con un 401 y cómo recargar el catálogo al salir bien. */
export type LevelActionsHookInput = Pick<ApiAccessInput, 'onUnauthorized'> & {
  reload: () => Promise<void>;
};

/** Una acción sobre el catálogo: la llamada al servidor (su dato no se usa; al salir bien se recarga la lista). */
export type LevelActionInput = {
  call: () => Promise<ApiOutcome<unknown>>;
};

/** Lo que entrega el hook de acciones: si guarda, su error y cómo correr una acción (`true` = salió bien). */
export type LevelActionState = {
  saving: boolean;
  error: string | null;
  run: (action: LevelActionInput) => Promise<boolean>;
};

/** Lo que entrega `useLoyaltyLevels`: el catálogo, si carga o guarda, su error y las acciones (`true` = salió bien). */
export type LoyaltyLevelsState = {
  levels: LoyaltyLevelDto[];
  loading: boolean;
  saving: boolean;
  error: string | null;
  create: (body: LoyaltyLevelBody) => Promise<boolean>;
  update: (body: LoyaltyLevelBody) => Promise<boolean>;
  uploadImage: (input: LevelImageUploadInput) => Promise<boolean>;
  remove: (input: LevelRemoveInput) => Promise<boolean>;
};

/** Props de la sección de niveles. */
export type LevelsSectionProps = {
  state: LoyaltyLevelsState;
};

/** Props de una fila de la tabla de niveles: el nivel y el estado del hook. */
export type LevelRowProps = {
  level: LoyaltyLevelDto;
  state: LoyaltyLevelsState;
};

/** Props del formulario de un nivel: lo que trae al abrir, si es nuevo (se escribe el número), y qué hacer al cerrar. */
export type LevelFormProps = {
  initial: LoyaltyLevelForm;
  isNew: boolean;
  saving: boolean;
  onSave: (body: LoyaltyLevelBody) => Promise<boolean>;
  onClose: () => void;
};

/** Props de las acciones de una fila: el nivel, el estado del hook y qué hacer al tocar "Editar". */
export type LevelRowActionsProps = {
  level: LoyaltyLevelDto;
  state: LoyaltyLevelsState;
  onEdit: () => void;
};
