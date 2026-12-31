export const getInitials = (name = "") => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const AVATAR_PALETTE = [
  "#0f766e",
  "#0369a1",
  "#4338ca",
  "#7e22ce",
  "#be185d",
  "#c2410c",
  "#15803d",
  "#b45309",
  "#1d4ed8",
  "#0e7490",
];

export const getAvatarColor = (seed = "") => {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
};

export const formatMessageTime = (isoDate) => {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

export const formatSidebarTime = (isoDate) => {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isSameDay) {
    return formatMessageTime(isoDate);
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) return "Yesterday";

  return date.toLocaleDateString([], { month: "short", day: "numeric" });
};

export const formatDateDivider = (isoDate) => {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  const now = new Date();

  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (isSameDay) return "Today";

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return "Yesterday";

  return date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
};

export const formatLastSeen = (isoDate) => {
  if (!isoDate) return "offline";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "offline";

  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return "last seen just now";
  if (diffMins < 60) return `last seen ${diffMins}m ago`;

  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isSameDay) {
    return `last seen today at ${formatMessageTime(isoDate)}`;
  }

  return `last seen ${date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  })} at ${formatMessageTime(isoDate)}`;
};

export const formatFileSize = (bytes = 0) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
};

export const resolveAssetUrl = (relativeOrAbsoluteUrl = "") => {
  if (!relativeOrAbsoluteUrl) return "";
  if (/^https?:\/\//i.test(relativeOrAbsoluteUrl)) return relativeOrAbsoluteUrl;
  const base = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
  return `${base}${relativeOrAbsoluteUrl}`;
};

export const getOtherParticipant = (conversation, currentUserId) => {
  if (!conversation || conversation.isGroup) return null;
  return (conversation.participants || []).find((p) => p._id !== currentUserId) || null;
};

export const getConversationPreview = (conversation, currentUserId) => {
  const last = conversation?.lastMessage;
  if (!last) return conversation?.isGroup ? "Group created" : "Start a conversation";
  if (last.deleted) return "This message was deleted";
  if (last.messageType === "system") return last.text;

  const isMine = last.sender?._id === currentUserId || last.sender === currentUserId;
  const prefix = isMine
    ? "You: "
    : conversation.isGroup && (last.sender?.username || last.sender?.name)
    ? `${last.sender?.username || last.sender.name.split(" ")[0]}: `
    : "";

  if (last.messageType === "image") {
    return `${prefix}${last.text ? `📷 ${last.text}` : "📷 Photo"}`;
  }
  if (last.messageType === "file") {
    return `${prefix}📎 ${last.fileName || "Attachment"}`;
  }
  return `${prefix}${last.text || ""}`;
};
