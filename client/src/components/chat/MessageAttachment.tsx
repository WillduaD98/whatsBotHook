// Lo que va arriba del texto de un mensaje: foto, plantilla con video o con imagen, documento, la etiqueta del
// recordatorio de pago, el link "Ver en mapa" de una ubicación (spec-28) o la nota de un archivo que no se guardó por
// el tope diario del número (spec-48). Los mensajes viejos de consejo_semanal_v1 se siguen mostrando (spec-08).
import React from 'react';
import { GOOGLE_MAPS_LINK_TEXT, googleMapsPointUrl } from '../../lib/googleMaps';
import { MEDIA_DAILY_QUOTA_NOTE, messageAttachmentKind } from '../../lib/message';
import type { MessageBubbleProps } from '../../types/chat.types';
import type { MessageAttachmentKind } from '../../types/message.types';
import { AuthedMedia } from '../AuthedMedia';
import { DownloadLink } from './DownloadLink';
import { ImageWithDownload } from './ImageWithDownload';

/** Caja con el nombre de la plantilla debajo de su header. */
const TEMPLATE_BOX_STYLE: React.CSSProperties = { marginTop: '8px', padding: '8px', border: '1px solid #e9edef', borderRadius: '8px', background: '#fff' };

/** Plantilla ejemplo_comprobante_pago: el video se reproduce aquí mismo. */
const TemplateVideo: React.FC<MessageBubbleProps> = ({ message, authToken, onUnauthorized }) => (
  <div className="message-media">
    <AuthedMedia mediaUrl={message.mediaUrl ?? ''} authToken={authToken} onUnauthorized={onUnauthorized}>
      {(url) => <video src={url} controls preload="metadata" style={{ maxWidth: '100%', borderRadius: '4px' }} />}
    </AuthedMedia>
    <div style={TEMPLATE_BOX_STYLE}><div style={{ fontWeight: 600 }}>Plantilla: ejemplo_comprobante_pago (es_MX)</div></div>
  </div>
);

/** Plantilla con header de imagen (consejo_semanal_v1, mensajes viejos). */
const TemplateImage: React.FC<MessageBubbleProps> = ({ message, authToken, onUnauthorized }) => (
  <div className="message-media">
    <ImageWithDownload mediaUrl={message.mediaUrl ?? ''} alt="Header de plantilla" date={message.createdAt} authToken={authToken} onUnauthorized={onUnauthorized} />
    <div style={TEMPLATE_BOX_STYLE}>
      <div style={{ fontWeight: 600 }}>Plantilla: consejo_semanal_v1 (es_MX)</div>
      <div className="stats-subtitle" style={{ marginTop: '4px' }}>Botón: “Recibir Consejo Semanal”</div>
      <div className="stats-subtitle" style={{ marginTop: '2px' }}>Footer: “Para dejar de recibirlos, responde 'Baja'.”</div>
    </div>
  </div>
);

/** Documento: su nombre (caption, texto o "Documento") y "Descargar 📄". */
const DocumentAttachment: React.FC<MessageBubbleProps> = ({ message, authToken, onUnauthorized }) => (
  <div className="message-media">
    <div style={{ padding: '10px', border: '1px solid #ddd', borderRadius: '6px', background: '#fff' }}>
      <div style={{ fontWeight: 600, marginBottom: '6px' }}>{message.caption || message.text || 'Documento'}</div>
      <AuthedMedia mediaUrl={message.mediaUrl ?? ''} authToken={authToken} onUnauthorized={onUnauthorized}>
        {(url) => (
          <DownloadLink url={url} mediaUrl={message.mediaUrl ?? ''} kind="documento" date={message.createdAt} caption={message.caption}>
            Descargar 📄
          </DownloadLink>
        )}
      </AuthedMedia>
    </div>
  </div>
);

/**
 * Ubicación que mandó el cliente (spec-28): el link "Ver en mapa" al punto exacto, en pestaña nueva. El texto
 * "📍 Ubicación compartida" lo pinta la burbuja, como cualquier texto.
 */
const LocationAttachment: React.FC<MessageBubbleProps> = ({ message }) => {
  if (message.location === null) return null;
  return (
    <div style={{ marginBottom: '6px' }}>
      <a href={googleMapsPointUrl({ point: message.location })} target="_blank" rel="noopener noreferrer">{GOOGLE_MAPS_LINK_TEXT}</a>
    </div>
  );
};

/** Foto con su botón de descarga. */
const ImageAttachment: React.FC<MessageBubbleProps> = ({ message, authToken, onUnauthorized }) => (
  <div className="message-media">
    <ImageWithDownload mediaUrl={message.mediaUrl ?? ''} alt={message.caption || 'Imagen'} date={message.createdAt} authToken={authToken} onUnauthorized={onUnauthorized} />
  </div>
);

/** Etiqueta de la plantilla del recordatorio de pago. */
const ReminderTemplateLabel: React.FC<MessageBubbleProps> = () => (
  <div style={{ marginBottom: '6px', fontSize: '0.8em', color: '#008069', fontWeight: 600 }}>💳 Recordatorio de pago (recordatorio_de_pago1)</div>
);

/** Nota de un archivo del cliente que no se guardó por el tope diario de su número (spec-48). */
const MediaRejectedNote: React.FC<MessageBubbleProps> = () => (
  <div style={{ marginBottom: '6px', fontSize: '0.8em', color: '#667781', fontStyle: 'italic' }}>{MEDIA_DAILY_QUOTA_NOTE}</div>
);

/** Sin nada arriba del texto. */
const NoAttachment: React.FC<MessageBubbleProps> = () => null;

/** La pieza de cada tipo de adjunto. */
const ATTACHMENT_PIECES: Readonly<Record<MessageAttachmentKind, React.FC<MessageBubbleProps>>> = {
  mediaRejected: MediaRejectedNote,
  image: ImageAttachment,
  templateVideo: TemplateVideo,
  templateImage: TemplateImage,
  document: DocumentAttachment,
  reminderTemplate: ReminderTemplateLabel,
  location: LocationAttachment,
  none: NoAttachment
};

/** La pieza que corresponde al mensaje (o nada). */
export const MessageAttachment: React.FC<MessageBubbleProps> = (props) => {
  const Piece = ATTACHMENT_PIECES[messageAttachmentKind({ message: props.message })];
  return <Piece {...props} />;
};
