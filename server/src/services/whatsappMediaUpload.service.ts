// Subida de archivos a WhatsApp (`/media` de Graph) para mandarlos después en una plantilla: arma el cuerpo multipart
// a mano y lee el mediaId de la respuesta con su schema (§17). Sirve para imagen o video: manda el mimeType que le
// pasen. Un error de Meta o de red sube tal cual (falla nuestra, §9).
import axios from "axios";
import { env } from "../config/env.js";
import { whatsappMediaUploadResponseSchema } from "../schemas/whatsappMediaUpload.schema.js";
import { WHATSAPP_UPLOAD_TIMEOUT_MS } from "../shared/limits.constants.js";
import type { MediaUploadInput, MultipartBody, MultipartBodyInput, UploadedMedia } from "../types/whatsapp.types.js";
import { stripDoubleQuotes } from "../utils/normalize.js";

/** Cuerpo multipart con un separador único por subida. */
function createMultipartFormData(input: MultipartBodyInput): MultipartBody {
  const boundary = `----whatsbot-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const chunks = input.parts.flatMap((part) => [
    Buffer.from(`--${boundary}\r\n${part.headers}\r\n\r\n`, "utf8"),
    part.content,
    Buffer.from("\r\n", "utf8")
  ]);
  chunks.push(Buffer.from(`--${boundary}--\r\n`, "utf8"));
  return { body: Buffer.concat(chunks), boundary };
}

/**
 * Sube un archivo a Meta y devuelve su mediaId. Aunque se llama "Image", sirve para imagen o video. Si Meta responde
 * sin `id`, falla ruidosamente (el schema no pasa) en vez de mandar después una plantilla sin archivo.
 */
export async function uploadImageMedia(input: MediaUploadInput): Promise<UploadedMedia> {
  const senderId = input.senderPhoneNumberId ?? env.PHONE_NUMBER_ID;
  const url = `https://graph.facebook.com/${env.GRAPH_VERSION}/${senderId}/media`;
  const { body, boundary } = createMultipartFormData({
    parts: [
      { headers: `Content-Disposition: form-data; name="messaging_product"`, content: Buffer.from("whatsapp", "utf8") },
      {
        headers:
          `Content-Disposition: form-data; name="file"; filename="${stripDoubleQuotes({ text: input.filename })}"\r\n` +
          `Content-Type: ${input.mimeType}`,
        content: input.buffer
      }
    ]
  });
  const response = await axios.post<unknown>(url, body, {
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_TOKEN}`,
      "Content-Type": `multipart/form-data; boundary=${boundary}`,
      "Content-Length": body.length
    },
    timeout: WHATSAPP_UPLOAD_TIMEOUT_MS,
    maxBodyLength: Infinity
  });
  return whatsappMediaUploadResponseSchema.parse(response.data);
}
