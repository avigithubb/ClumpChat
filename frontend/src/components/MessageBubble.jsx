import { Check, CheckCheck, FileText, Download, Trash2, Ban } from "lucide-react";
import { formatFileSize, formatMessageTime, resolveAssetUrl } from "../utils/formatters";

const MessageStatusIcon = ({ status }) => {
  if (status === "read") {
    return <CheckCheck size={15} className="tick tick-read" aria-label="Read" />;
  }
  if (status === "delivered") {
    return <CheckCheck size={15} className="tick tick-delivered" aria-label="Delivered" />;
  }
  return <Check size={15} className="tick tick-sent" aria-label="Sent" />;
};

const MessageBubble = ({
  message,
  isMine,
  isGroup,
  showSenderName,
  onDelete,
  onPreviewImage,
}) => {
  if (message.messageType === "system") {
    let displayText = message.text;
    if (isMine && message.sender?.name && displayText.startsWith(`${message.sender.name} created group `)) {
      displayText = displayText.replace(`${message.sender.name} created group `, "You created group ");
    }
    return (
      <div className="system-message-row">
        <span className="system-message-pill">{displayText}</span>
      </div>
    );
  }

  const assetUrl = resolveAssetUrl(message.fileUrl);
  const canDelete = isMine && !message.deleted && message.messageType !== "system";

  return (
    <div className={`message-row ${isMine ? "outgoing" : "incoming"}`}>
      <div className={`message-bubble ${isMine ? "outgoing" : "incoming"} ${message.deleted ? "deleted" : ""}`}>
        {isGroup && !isMine && showSenderName && (message.sender?.username || message.sender?.name) && (
          <div className="message-sender-name">
            {message.sender?.username ? `@${message.sender.username}` : message.sender.name}
          </div>
        )}

        {message.deleted ? (
          <div className="deleted-text">
            <Ban size={13} />
            <span>This message was deleted</span>
          </div>
        ) : (
          <>
            {message.messageType === "image" && assetUrl && (
              <button
                type="button"
                className="message-image-btn"
                onClick={() => onPreviewImage?.({ url: assetUrl, name: message.fileName || "Image" })}
                aria-label="Preview image"
              >
                <img
                  src={assetUrl}
                  alt={message.fileName || "Shared image"}
                  className="message-image"
                  loading="lazy"
                />
              </button>
            )}

            {message.messageType === "file" && assetUrl && (
              <a
                href={assetUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={message.fileName || true}
                className="message-file-card"
              >
                <div className="file-card-icon">
                  <FileText size={20} />
                </div>
                <div className="file-card-meta">
                  <span className="file-card-name">{message.fileName || "Attachment"}</span>
                  <span className="file-card-size">{formatFileSize(message.fileSize)}</span>
                </div>
                <Download size={17} className="file-card-download" />
              </a>
            )}

            {message.text && <p className="message-text">{message.text}</p>}
          </>
        )}

        <div className="message-meta">
          <span className="message-time">{formatMessageTime(message.createdAt)}</span>
          {isMine && !message.deleted && <MessageStatusIcon status={message.status} />}
        </div>

        {canDelete && (
          <button
            type="button"
            className="message-delete-btn"
            onClick={() => onDelete(message._id)}
            title="Delete message"
            aria-label="Delete message"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
    </div>
  );
};

export default MessageBubble;
