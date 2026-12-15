// Lectura de lo que manda el panel del piloto (puro, sin BD): convierte la ruta y el body de "enviar plantilla" en la
// entrada del service, y revisa el formato de la imagen de nivel (spec-55) que sube el operador. La forma del body se valida
// con Zod (`schemas/pilotoTemplate.schema.ts`): un campo que no es texto → PilotoError DATOS_INVALIDOS (400). El nombre
// de plantilla inválido sale como PilotoError (400) desde `parsePilotoTemplateName`. Las claves del body (`plantilla`,
// `monto`, `fecha`, `beneficio`) son el contrato con el panel y no cambian.
import { PilotoError } from "../errors/PilotoErrores.js";
import { pilotoTemplateRequestSchema } from "../schemas/pilotoTemplate.schema.js";
import { HOOK_IMAGE_FORMATS } from "../shared/pilotoTemplates.constants.js";
import type {
  HookImageMimeType,
  PilotoTemplateRequestInput,
  SendPilotoTemplateInput,
  UploadedImage,
  UploadedImageInput
} from "../types/piloto.types.js";
import { parsePilotoTemplateName } from "./pilotoTemplate.mapper.js";

/** Cliente y plantilla a enviar: textos tal cual o vacíos si faltan; waId recortado; la plantilla se valida contra la lista del piloto. */
export function toSendPilotoTemplateInput(input: PilotoTemplateRequestInput): SendPilotoTemplateInput {
  const parsed = pilotoTemplateRequestSchema.safeParse(input);
  if (!parsed.success) throw new PilotoError({ pilotoCode: "DATOS_INVALIDOS" });
  const { waId, body } = parsed.data;
  return {
    waId: (waId ?? "").trim(),
    template: {
      name: parsePilotoTemplateName({ rawName: body.plantilla ?? "" }),
      amount: body.monto ?? "",
      dueDate: body.fecha ?? "",
      benefit: body.beneficio ?? ""
    }
  };
}

/**
 * Type guard de frontera (§2): el mimetype que declara el archivo subido por el panel es uno de los formatos que Meta
 * acepta en el encabezado del gancho (una llave propia de `HOOK_IMAGE_FORMATS`). Solo cuentan las llaves propias, así
 * que una clave heredada de objeto ("constructor", "toString") no pasa.
 */
export function isHookImageMimeType(value: unknown): value is HookImageMimeType {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(HOOK_IMAGE_FORMATS, value);
}

/**
 * La imagen de nivel que subió el panel (spec-55): sus bytes y su formato. El middleware ya revisó tamaño y contenido
 * real; si no vino el archivo o su formato no es JPG/PNG → 400 DATOS_INVALIDOS.
 */
export function toUploadedImage(input: UploadedImageInput): UploadedImage {
  const { file } = input;
  const mimeType = file?.mimetype.toLowerCase() ?? "";
  if (!file || !isHookImageMimeType(mimeType)) throw new PilotoError({ pilotoCode: "DATOS_INVALIDOS" });
  return { buffer: file.buffer, mimeType };
}
