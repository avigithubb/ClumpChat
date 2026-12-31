import { useMemo, useState } from "react";
import {
  Search,
  Users,
  MessageSquarePlus,
  LogOut,
  Sun,
  Moon,
  X,
  Wifi,
  WifiOff,
  CheckCheck,
  Check,
} from "lucide-react";
import Avatar from "./Avatar";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useSocket } from "../context/SocketContext";
import {
  formatLastSeen,
  formatSidebarTime,
  getConversationPreview,
  getOtherParticipant,
} from "../utils/formatters";

const Sidebar = ({
  conversations = [],
  allUsers = [],
  activeConversationId = null,
  searchQuery = "",
  onSearchChange,
  onSelectConversation,
  onStartDirectChat,
  onOpenMyProfile,
  onOpenNewGroup,
  typingMap = {},
  loadingUsers = false,
  className = "",
}) => {
  const { user: currentUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { connected, onlineUserIds, lastSeenMap } = useSocket();
  const [tab, setTab] = useState("chats"); // "chats" | "users"

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + Number(c.unreadCount || 0), 0),
    [conversations]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      if (conv.isGroup) {
        return (conv.groupName || "").toLowerCase().includes(q);
      }
      const other = getOtherParticipant(conv, currentUser?._id);
      return (
        other?.username?.toLowerCase().includes(q) ||
        other?.name?.toLowerCase().includes(q) ||
        other?.email?.toLowerCase().includes(q)
      );
    });
  }, [conversations, searchQuery, currentUser?._id]);

  const onlineUsersCount = useMemo(() => {
    return allUsers.filter((u) => onlineUserIds.has(u._id)).length;
  }, [allUsers, onlineUserIds]);

  return (
    <aside className={`sidebar ${className}`}>
      <header className="sidebar-header">
        <button
          type="button"
          className="sidebar-me-btn"
          onClick={onOpenMyProfile}
          title="Open profile"
        >
          <Avatar
            name={currentUser?.name}
            src={currentUser?.avatar}
            size={40}
            isOnline={connected}
            showStatus
          />
          <div className="sidebar-me-info">
            <span className="sidebar-me-name">{currentUser?.name}</span>
            <span className={`connection-label ${connected ? "ok" : "warn"}`}>
              {connected ? (
                <>
                  <Wifi size={11} /> Online
                </>
              ) : (
                <>
                  <WifiOff size={11} /> Reconnecting...
                </>
              )}
            </span>
          </div>
        </button>

        <div className="sidebar-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenNewGroup}
            title="New group chat"
            aria-label="New group chat"
          >
            <MessageSquarePlus size={19} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            className="icon-btn danger"
            onClick={logout}
            title="Logout"
            aria-label="Logout"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <div className="sidebar-search">
        <div className="search-box">
          <Search size={16} />
          <input
            type="text"
            placeholder="Search users by name or email..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search users or chats"
          />
          {searchQuery && (
            <button
              type="button"
              className="clear-search-btn"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="sidebar-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "chats"}
          className={`sidebar-tab ${tab === "chats" ? "active" : ""}`}
          onClick={() => setTab("chats")}
        >
          Chats
          {totalUnread > 0 && <span className="tab-badge">{totalUnread}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "users"}
          className={`sidebar-tab ${tab === "users" ? "active" : ""}`}
          onClick={() => setTab("users")}
        >
          <Users size={14} />
          All Users
          <span className="tab-count">{allUsers.length}</span>
        </button>
      </div>

      <div className="sidebar-list">
        {tab === "chats" ? (
          <>
            {filteredConversations.length === 0 ? (
              <div className="sidebar-empty">
                <p>
                  {searchQuery
                    ? "No matching chats found."
                    : "No conversations yet. Switch to All Users to start chatting!"}
                </p>
                {!searchQuery && allUsers.length > 0 && (
                  <button
                    type="button"
                    className="btn-secondary small"
                    onClick={() => setTab("users")}
                  >
                    Browse Users ({allUsers.length})
                  </button>
                )}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isActive = conv._id === activeConversationId;
                const other = getOtherParticipant(conv, currentUser?._id);
                const title = conv.isGroup
                  ? conv.groupName
                  : other?.username || other?.name || "Unknown User";
                const isOnline = conv.isGroup
                  ? false
                  : Boolean(other && onlineUserIds.has(other._id));
                const typingUsers = typingMap[conv._id] || [];
                const isTyping = typingUsers.length > 0;
                const preview = isTyping
                  ? conv.isGroup
                    ? `${typingUsers[0]} is typing...`
                    : "typing..."
                  : getConversationPreview(conv, currentUser?._id);
                const last = conv.lastMessage;
                const isLastMine =
                  last &&
                  !last.deleted &&
                  last.messageType !== "system" &&
                  (last.sender?._id === currentUser?._id || last.sender === currentUser?._id);

                return (
                  <button
                    key={conv._id}
                    type="button"
                    className={`chat-list-item ${isActive ? "active" : ""}`}
                    onClick={() => onSelectConversation(conv)}
                  >
                    <Avatar
                      name={title}
                      src={conv.isGroup ? conv.groupAvatar : other?.avatar}
                      size={46}
                      isOnline={isOnline}
                      showStatus={!conv.isGroup}
                      isGroup={conv.isGroup}
                    />
                    <div className="chat-item-body">
                      <div className="chat-item-top">
                        <span className="chat-item-title">{title}</span>
                        <span
                          className={`chat-item-time ${conv.unreadCount > 0 ? "unread" : ""}`}
                        >
                          {formatSidebarTime(conv.lastMessage?.createdAt || conv.updatedAt)}
                        </span>
                      </div>
                      <div className="chat-item-bottom">
                        <span className={`chat-item-preview ${isTyping ? "typing" : ""}`}>
                          {!isTyping && isLastMine && (
                            <span className="preview-tick">
                              {last.status === "read" ? (
                                <CheckCheck size={14} className="tick tick-read" />
                              ) : last.status === "delivered" ? (
                                <CheckCheck size={14} className="tick tick-delivered" />
                              ) : (
                                <Check size={14} className="tick tick-sent" />
                              )}
                            </span>
                          )}
                          <span className="truncate">{preview}</span>
                        </span>
                        {conv.unreadCount > 0 && (
                          <span className="unread-badge">
                            {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}

            {/* Show user search shortcuts right inside Chats tab when searching */}
            {searchQuery.trim() && allUsers.length > 0 && (
              <div className="search-users-section">
                <div className="section-label">People matching &ldquo;{searchQuery.trim()}&rdquo;</div>
                {allUsers.map((u) => {
                  const online = onlineUserIds.has(u._id);
                  return (
                    <button
                      key={u._id}
                      type="button"
                      className="chat-list-item"
                      onClick={() => onStartDirectChat(u)}
                    >
                      <Avatar name={u.name} src={u.avatar} size={40} isOnline={online} showStatus />
                      <div className="chat-item-body">
                        <span className="chat-item-title">{u.name}</span>
                        <span className="chat-item-preview">{u.email}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="users-summary-bar">
              <span>{allUsers.length} registered user{allUsers.length === 1 ? "" : "s"}</span>
              <span className="online-count-pill">
                <span className="dot" /> {onlineUsersCount} online
              </span>
            </div>

            {loadingUsers ? (
              <div className="sidebar-empty">
                <p>Loading users...</p>
              </div>
            ) : allUsers.length === 0 ? (
              <div className="sidebar-empty">
                <p>
                  {searchQuery
                    ? "No users match your search."
                    : "No other users registered yet. Open another browser tab to register a second user!"}
                </p>
              </div>
            ) : (
              allUsers.map((u) => {
                const online = onlineUserIds.has(u._id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    className="chat-list-item"
                    onClick={() => onStartDirectChat(u)}
                  >
                    <Avatar name={u.name} src={u.avatar} size={44} isOnline={online} showStatus />
                    <div className="chat-item-body">
                      <div className="chat-item-top">
                        <span className="chat-item-title">{u.name}</span>
                        <span className={`user-presence-text ${online ? "online" : ""}`}>
                          {online ? "online" : formatLastSeen(lastSeenMap[u._id] || u.lastSeen)}
                        </span>
                      </div>
                      <div className="chat-item-bottom">
                        <span className="chat-item-preview truncate">{u.email}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
