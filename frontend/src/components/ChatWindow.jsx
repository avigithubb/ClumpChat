import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Send,
  Paperclip,
  Smile,
  X,
  FileText,
  ChevronDown,
  Loader2,
  Info,
  Download,
} from "lucide-react";
import Avatar from "./Avatar";
import MessageBubble from "./MessageBubble";
import EmojiPicker from "./EmojiPicker";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import {
  formatDateDivider,
  formatFileSize,
  formatLastSeen,
  getOtherParticipant,
} from "../utils/formatters";

const ChatWindow = ({
  conversation,
  messages = [],
  loadingMessages = false,
  typingUsers = [],
  onSendMessage,
  onDeleteMessage,
  onTypingStart,
  onTypingStop,
  onBack,
  onOpenProfile,
  onOpenGroupInfo,
  className = "",
}) => {
  const { user: currentUser } = useAuth();
  const { onlineUserIds, lastSeenMap } = useSocket();

  const [text, setText] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const [sending, setSending] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [sendError, setSendError] = useState("");

  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const inputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);

  const other = getOtherParticipant(conversation, currentUser?._id);
  const title = conversation?.isGroup
    ? conversation.groupName
    : other?.username || other?.name || "Unknown User";
  const isOnline = conversation?.isGroup
    ? false
    : Boolean(other && onlineUserIds.has(other._id));

  const subtitle = useMemo(() => {
    if (typingUsers.length > 0) {
      return conversation?.isGroup
        ? `${typingUsers.join(", ")} ${typingUsers.length === 1 ? "is" : "are"} typing...`
        : "typing...";
    }
    if (conversation?.isGroup) {
      const onlineCount = (conversation.participants || []).filter(
        (p) => p._id === currentUser?._id || onlineUserIds.has(p._id)
      ).length;
      return `${conversation.participants?.length || 0} members · ${onlineCount} online`;
    }
    if (isOnline) return "online";
    return formatLastSeen(lastSeenMap[other?._id] || other?.lastSeen);
  }, [conversation, typingUsers, currentUser?._id, onlineUserIds, isOnline, lastSeenMap, other]);

  // Clear composer & typing state when switching conversations
  useEffect(() => {
    setText("");
    setSelectedFile(null);
    setFilePreviewUrl("");
    setShowEmoji(false);
    setSendError("");
    isTypingRef.current = false;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  }, [conversation?._id]);

  // Revoke object URL preview on unmount/change
  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    };
  }, [filePreviewUrl]);

  // Auto-scroll to latest message when conversation loads or new messages arrive
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distanceFromBottom < 220 || messages.length <= 20) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, typingUsers.length]);

  useEffect(() => {
    if (!loadingMessages) {
      messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
    }
  }, [conversation?._id, loadingMessages]);

  const handleScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const distance =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    setShowScrollBtn(distance > 260);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const emitTypingStop = () => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingStop?.();
    }
  };

  const handleTextChange = (e) => {
    const nextValue = e.target.value;
    setText(nextValue);

    if (nextValue.trim()) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        onTypingStart?.();
      }
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(emitTypingStop, 1800);
    } else {
      emitTypingStop();
    }
  };

  const handleEmojiSelect = (emoji) => {
    setText((prev) => `${prev}${emoji}`);
    inputRef.current?.focus();
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSendError("");

    if (file.size > 10 * 1024 * 1024) {
      setSendError("File size must be 10 MB or smaller.");
      e.target.value = "";
      return;
    }

    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setSelectedFile(file);
    if (file.type.startsWith("image/")) {
      setFilePreviewUrl(URL.createObjectURL(file));
    } else {
      setFilePreviewUrl("");
    }
    e.target.value = "";
  };

  const clearSelectedFile = () => {
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setSelectedFile(null);
    setFilePreviewUrl("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if ((!text.trim() && !selectedFile) || sending) return;

    emitTypingStop();
    setSendError("");
    setSending(true);
    try {
      await onSendMessage({ text: text.trim(), file: selectedFile });
      setText("");
      clearSelectedFile();
      setShowEmoji(false);
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      inputRef.current?.focus();
    } catch (err) {
      setSendError(err?.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  // Group messages with date dividers
  const timelineItems = useMemo(() => {
    const items = [];
    let lastDateKey = "";
    let prevSenderId = "";

    messages.forEach((msg) => {
      const dateObj = new Date(msg.createdAt);
      const dateKey = `${dateObj.getFullYear()}-${dateObj.getMonth()}-${dateObj.getDate()}`;
      if (dateKey !== lastDateKey) {
        items.push({ type: "date", key: `date-${dateKey}`, label: formatDateDivider(msg.createdAt) });
        lastDateKey = dateKey;
        prevSenderId = "";
      }

      const senderId = msg.sender?._id || msg.sender || "";
      const showSenderName =
        conversation?.isGroup &&
        msg.messageType !== "system" &&
        senderId !== prevSenderId;

      items.push({
        type: "message",
        key: msg._id,
        message: msg,
        showSenderName,
      });

      prevSenderId = msg.messageType === "system" ? "" : senderId;
    });

    return items;
  }, [messages, conversation?.isGroup]);

  return (
    <section className={`chat-window ${className}`}>
      <header className="chat-header">
        <div className="chat-header-left">
          <button
            type="button"
            className="icon-btn mobile-back-btn"
            onClick={onBack}
            aria-label="Back to chats"
          >
            <ArrowLeft size={20} />
          </button>

          <button
            type="button"
            className="chat-header-identity"
            onClick={() =>
              conversation.isGroup ? onOpenGroupInfo?.(conversation) : onOpenProfile?.(other)
            }
          >
            <Avatar
              name={title}
              src={conversation.isGroup ? conversation.groupAvatar : other?.avatar}
              size={42}
              isOnline={isOnline}
              showStatus={!conversation.isGroup}
              isGroup={conversation.isGroup}
            />
            <div className="chat-header-text">
              <span className="chat-header-name">{title}</span>
              <span
                className={`chat-header-status ${
                  typingUsers.length > 0 ? "typing" : isOnline ? "online" : ""
                }`}
              >
                {subtitle}
              </span>
            </div>
          </button>
        </div>

        <div className="chat-header-right">
          <button
            type="button"
            className="icon-btn"
            onClick={() =>
              conversation.isGroup ? onOpenGroupInfo?.(conversation) : onOpenProfile?.(other)
            }
            title={conversation.isGroup ? "Group info" : "Contact info"}
            aria-label={conversation.isGroup ? "Group info" : "Contact info"}
          >
            <Info size={19} />
          </button>
        </div>
      </header>

      <div
        className="messages-container"
        ref={messagesContainerRef}
        onScroll={handleScroll}
      >
        {loadingMessages ? (
          <div className="messages-loading">
            <Loader2 size={24} className="spin" />
            <span>Loading conversation...</span>
          </div>
        ) : timelineItems.length === 0 ? (
          <div className="chat-start-banner">
            <Avatar
              name={title}
              src={conversation.isGroup ? conversation.groupAvatar : other?.avatar}
              size={64}
              isGroup={conversation.isGroup}
            />
            <h4>{title}</h4>
            <p>
              {conversation.isGroup
                ? "Group created. Send the first message to kick things off!"
                : `Say hello to ${title}! Messages are synced in real time.`}
            </p>
          </div>
        ) : (
          timelineItems.map((item) => {
            if (item.type === "date") {
              return (
                <div key={item.key} className="date-divider">
                  <span>{item.label}</span>
                </div>
              );
            }

            const msg = item.message;
            const senderId = msg.sender?._id || msg.sender;
            const isMine = senderId === currentUser?._id;

            return (
              <MessageBubble
                key={item.key}
                message={msg}
                isMine={isMine}
                isGroup={conversation.isGroup}
                showSenderName={item.showSenderName}
                onDelete={onDeleteMessage}
                onPreviewImage={setLightboxImage}
              />
            );
          })
        )}

        {typingUsers.length > 0 && (
          <div className="typing-indicator-row">
            <div className="typing-bubble">
              <span className="typing-dots">
                <i />
                <i />
                <i />
              </span>
              <span className="typing-label">
                {conversation.isGroup ? `${typingUsers[0]} is typing` : "typing"}
              </span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {showScrollBtn && (
        <button
          type="button"
          className="scroll-bottom-btn"
          onClick={scrollToBottom}
          aria-label="Scroll to latest message"
        >
          <ChevronDown size={20} />
        </button>
      )}

      {selectedFile && (
        <div className="attachment-preview-bar">
          {filePreviewUrl ? (
            <img src={filePreviewUrl} alt="Upload preview" className="attachment-thumb" />
          ) : (
            <div className="attachment-file-icon">
              <FileText size={20} />
            </div>
          )}
          <div className="attachment-meta">
            <span className="attachment-name">{selectedFile.name}</span>
            <span className="attachment-size">{formatFileSize(selectedFile.size)}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={clearSelectedFile}
            aria-label="Remove attachment"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {sendError && (
        <div className="composer-error" role="alert">
          <span>{sendError}</span>
          <button type="button" onClick={() => setSendError("")} aria-label="Dismiss error">
            <X size={14} />
          </button>
        </div>
      )}

      <footer className="chat-composer-wrapper">
        {showEmoji && (
          <EmojiPicker
            onSelect={handleEmojiSelect}
            onClose={() => setShowEmoji(false)}
          />
        )}

        <form className="chat-composer" onSubmit={handleSubmit}>
          <button
            type="button"
            className={`icon-btn ${showEmoji ? "active" : ""}`}
            onClick={() => setShowEmoji((prev) => !prev)}
            title="Insert emoji"
            aria-label="Insert emoji"
          >
            <Smile size={21} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Attach image or file"
            aria-label="Attach image or file"
          >
            <Paperclip size={20} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            hidden
            onChange={handleFileChange}
            accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.mp3,.mp4,.wav"
          />

          <textarea
            ref={inputRef}
            className="composer-input"
            rows={1}
            placeholder="Type a message"
            value={text}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            maxLength={4000}
            aria-label="Message input"
          />

          <button
            type="submit"
            className="send-btn"
            disabled={(!text.trim() && !selectedFile) || sending}
            title="Send message"
            aria-label="Send message"
          >
            {sending ? <Loader2 size={18} className="spin" /> : <Send size={18} />}
          </button>
        </form>
      </footer>

      {lightboxImage && (
        <div
          className="lightbox-backdrop"
          onClick={() => setLightboxImage(null)}
          role="presentation"
        >
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <div className="lightbox-toolbar">
              <span>{lightboxImage.name}</span>
              <div>
                <a
                  href={lightboxImage.url}
                  download={lightboxImage.name}
                  className="icon-btn"
                  title="Download image"
                >
                  <Download size={19} />
                </a>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setLightboxImage(null)}
                  aria-label="Close preview"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <img src={lightboxImage.url} alt={lightboxImage.name} />
          </div>
        </div>
      )}
    </section>
  );
};

export default ChatWindow;
