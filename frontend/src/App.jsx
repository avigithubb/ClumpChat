import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "./context/AuthContext";
import { useSocket } from "./context/SocketContext";
import api, { extractErrorMessage } from "./api/client";
import AuthPage from "./components/AuthPage";
import Sidebar from "./components/Sidebar";
import ChatWindow from "./components/ChatWindow";
import EmptyState from "./components/EmptyState";
import ProfileModal from "./components/ProfileModal";
import GroupModal from "./components/GroupModal";

const sortConversations = (list) => {
  return [...list].sort((a, b) => {
    const tA = new Date(a.lastMessage?.createdAt || a.updatedAt || 0).getTime();
    const tB = new Date(b.lastMessage?.createdAt || b.updatedAt || 0).getTime();
    return tB - tA;
  });
};

const ChatDashboard = () => {
  const { user: currentUser } = useAuth();
  const { socket, onlineUserIds, lastSeenMap } = useSocket();

  const [conversations, setConversations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [typingMap, setTypingMap] = useState({}); // { [conversationId]: [{ userId, userName }] }

  const [profileModal, setProfileModal] = useState(null); // { user } | { isSelf: true }
  const [groupModal, setGroupModal] = useState(null); // { mode: "create"|"info", conversation }
  const [toast, setToast] = useState("");

  const activeConvIdRef = useRef(activeConvId);
  activeConvIdRef.current = activeConvId;

  const activeConversation = useMemo(
    () => conversations.find((c) => c._id === activeConvId) || null,
    [conversations, activeConvId]
  );

  // Update browser tab title with total unread message count
  useEffect(() => {
    const totalUnread = conversations.reduce((sum, c) => sum + Number(c.unreadCount || 0), 0);
    document.title =
      totalUnread > 0 ? `(${totalUnread}) ClumpChat` : "ClumpChat — Real-Time Messaging";
  }, [conversations]);

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => setToast(""), 3200);
  }, []);

  // Load initial conversations
  const fetchConversations = useCallback(async () => {
    try {
      const { data } = await api.get("/chats");
      setConversations(sortConversations(data.conversations || []));
    } catch (err) {
      showToast(extractErrorMessage(err, "Failed to load conversations."));
    }
  }, [showToast]);

  // Load registered users (with live debounced search)
  const fetchUsers = useCallback(async (query = "") => {
    setLoadingUsers(true);
    try {
      const { data } = await api.get("/users", {
        params: query.trim() ? { search: query.trim() } : {},
      });
      setAllUsers(data.users || []);
    } catch (err) {
      console.error("Failed to fetch users:", err);
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers(searchQuery);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, fetchUsers]);

  // Upsert conversation helper
  const upsertConversation = useCallback((incoming) => {
    if (!incoming?._id) return;
    setConversations((prev) => {
      const exists = prev.some((c) => c._id === incoming._id);
      const next = exists
        ? prev.map((c) => (c._id === incoming._id ? { ...c, ...incoming } : c))
        : [incoming, ...prev];
      return sortConversations(next);
    });
  }, []);

  // Open conversation & load chat history
  const selectConversation = useCallback(
    async (conv) => {
      if (!conv?._id) return;
      setActiveConvId(conv._id);
      setLoadingMessages(true);

      try {
        const { data } = await api.get(`/messages/${conv._id}`);
        setMessages(data.messages || []);

        // Reset unread counter & send read receipt
        if (conv.unreadCount > 0 || (data.messages || []).length > 0) {
          socket?.emit("messages:read", { conversationId: conv._id });
          api.post(`/messages/${conv._id}/read`).catch(() => {});
          setConversations((prev) =>
            prev.map((c) => (c._id === conv._id ? { ...c, unreadCount: 0 } : c))
          );
        }
      } catch (err) {
        showToast(extractErrorMessage(err, "Failed to load messages."));
      } finally {
        setLoadingMessages(false);
      }
    },
    [socket, showToast]
  );

  // Start or open a 1-to-1 conversation with a user
  const handleStartDirectChat = useCallback(
    async (targetUser) => {
      try {
        const { data } = await api.post("/chats/direct", { recipientId: targetUser._id });
        upsertConversation(data.conversation);
        selectConversation(data.conversation);
      } catch (err) {
        showToast(extractErrorMessage(err, "Unable to start chat."));
      }
    },
    [upsertConversation, selectConversation, showToast]
  );

  // Send message (Socket.IO for fast text, REST multipart for files/images)
  const handleSendMessage = useCallback(
    async ({ text, file }) => {
      if (!activeConvId) return;

      if (file) {
        const formData = new FormData();
        formData.append("conversationId", activeConvId);
        if (text) formData.append("text", text);
        formData.append("file", file);

        const { data } = await api.post("/messages", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        setMessages((prev) =>
          prev.some((m) => m._id === data.message._id) ? prev : [...prev, data.message]
        );
        upsertConversation(data.conversation);
        return;
      }

      if (socket && socket.connected) {
        await new Promise((resolve, reject) => {
          socket.emit(
            "message:send",
            { conversationId: activeConvId, text },
            (ack) => {
              if (!ack?.ok) {
                return reject(new Error(ack?.error || "Failed to send message."));
              }
              setMessages((prev) =>
                prev.some((m) => m._id === ack.message._id) ? prev : [...prev, ack.message]
              );
              upsertConversation(ack.conversation);
              resolve(ack);
            }
          );
        });
      } else {
        const { data } = await api.post("/messages", {
          conversationId: activeConvId,
          text,
        });
        setMessages((prev) =>
          prev.some((m) => m._id === data.message._id) ? prev : [...prev, data.message]
        );
        upsertConversation(data.conversation);
      }
    },
    [activeConvId, socket, upsertConversation]
  );

  const handleDeleteMessage = useCallback(
    async (messageId) => {
      try {
        const { data } = await api.delete(`/messages/${messageId}`);
        setMessages((prev) =>
          prev.map((m) => (m._id === messageId ? data.message : m))
        );
      } catch (err) {
        showToast(extractErrorMessage(err, "Failed to delete message."));
      }
    },
    [showToast]
  );

  const handleTypingStart = useCallback(() => {
    if (activeConvId && socket?.connected) {
      socket.emit("typing:start", { conversationId: activeConvId });
    }
  }, [activeConvId, socket]);

  const handleTypingStop = useCallback(() => {
    if (activeConvId && socket?.connected) {
      socket.emit("typing:stop", { conversationId: activeConvId });
    }
  }, [activeConvId, socket]);

  // Subscribe to Socket.IO real-time events
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = ({ message, conversation }) => {
      if (conversation) {
        upsertConversation(conversation);
      }

      const convId = message.conversationId;
      if (convId === activeConvIdRef.current) {
        setMessages((prev) =>
          prev.some((m) => m._id === message._id) ? prev : [...prev, message]
        );

        const senderId = message.sender?._id || message.sender;
        if (senderId !== currentUser?._id && message.messageType !== "system") {
          socket.emit("messages:read", { conversationId: convId });
          setConversations((prev) =>
            prev.map((c) => (c._id === convId ? { ...c, unreadCount: 0 } : c))
          );
        }
      }
    };

    const handleConversationNew = ({ conversation }) => {
      upsertConversation(conversation);
    };

    const handleConversationUpdated = ({ conversation }) => {
      if (!conversation) return;
      upsertConversation({
        ...conversation,
        unreadCount:
          conversation._id === activeConvIdRef.current ? 0 : conversation.unreadCount,
      });
    };

    const handleConversationRemoved = ({ conversationId }) => {
      setConversations((prev) => prev.filter((c) => c._id !== conversationId));
      if (activeConvIdRef.current === conversationId) {
        setActiveConvId(null);
        setMessages([]);
      }
    };

    const handleMessagesDelivered = ({ conversationId, messageIds }) => {
      if (conversationId === activeConvIdRef.current) {
        const idSet = new Set(messageIds);
        setMessages((prev) =>
          prev.map((m) =>
            idSet.has(m._id) && m.status === "sent" ? { ...m, status: "delivered" } : m
          )
        );
      }
      setConversations((prev) =>
        prev.map((c) => {
          if (c._id === conversationId && c.lastMessage && messageIds.includes(c.lastMessage._id)) {
            return {
              ...c,
              lastMessage:
                c.lastMessage.status === "sent"
                  ? { ...c.lastMessage, status: "delivered" }
                  : c.lastMessage,
            };
          }
          return c;
        })
      );
    };

    const handleMessagesRead = ({ conversationId, messageIds }) => {
      if (conversationId === activeConvIdRef.current) {
        const idSet = new Set(messageIds);
        setMessages((prev) =>
          prev.map((m) => (idSet.has(m._id) ? { ...m, status: "read" } : m))
        );
      }
      setConversations((prev) =>
        prev.map((c) => {
          if (c._id === conversationId && c.lastMessage && messageIds.includes(c.lastMessage._id)) {
            return { ...c, lastMessage: { ...c.lastMessage, status: "read" } };
          }
          return c;
        })
      );
    };

    const handleMessageDeleted = ({ messageId, conversationId, message }) => {
      if (conversationId === activeConvIdRef.current) {
        setMessages((prev) => prev.map((m) => (m._id === messageId ? message : m)));
      }
    };

    const handleTypingStartEvent = ({ conversationId, userId, userName }) => {
      setTypingMap((prev) => {
        const list = prev[conversationId] || [];
        if (list.some((item) => item.userId === userId)) return prev;
        return {
          ...prev,
          [conversationId]: [...list, { userId, userName }],
        };
      });
    };

    const handleTypingStopEvent = ({ conversationId, userId }) => {
      setTypingMap((prev) => {
        const list = prev[conversationId] || [];
        const next = list.filter((item) => item.userId !== userId);
        return { ...prev, [conversationId]: next };
      });
    };

    const handleUserUpdated = ({ user: updatedUser }) => {
      setAllUsers((prev) =>
        prev.map((u) => (u._id === updatedUser._id ? { ...u, ...updatedUser } : u))
      );
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          participants: (c.participants || []).map((p) =>
            p._id === updatedUser._id ? { ...p, ...updatedUser } : p
          ),
        }))
      );
    };

    socket.on("message:new", handleNewMessage);
    socket.on("conversation:new", handleConversationNew);
    socket.on("conversation:updated", handleConversationUpdated);
    socket.on("conversation:removed", handleConversationRemoved);
    socket.on("messages:delivered", handleMessagesDelivered);
    socket.on("messages:read", handleMessagesRead);
    socket.on("message:deleted", handleMessageDeleted);
    socket.on("typing:start", handleTypingStartEvent);
    socket.on("typing:stop", handleTypingStopEvent);
    socket.on("user:updated", handleUserUpdated);

    return () => {
      socket.off("message:new", handleNewMessage);
      socket.off("conversation:new", handleConversationNew);
      socket.off("conversation:updated", handleConversationUpdated);
      socket.off("conversation:removed", handleConversationRemoved);
      socket.off("messages:delivered", handleMessagesDelivered);
      socket.off("messages:read", handleMessagesRead);
      socket.off("message:deleted", handleMessageDeleted);
      socket.off("typing:start", handleTypingStartEvent);
      socket.off("typing:stop", handleTypingStopEvent);
      socket.off("user:updated", handleUserUpdated);
    };
  }, [socket, currentUser?._id, upsertConversation]);

  const formattedTypingMap = useMemo(() => {
    const out = {};
    Object.entries(typingMap).forEach(([convId, list]) => {
      out[convId] = list.map((item) => item.userName || "Someone");
    });
    return out;
  }, [typingMap]);

  return (
    <div className={`app-shell ${activeConversation ? "chat-open" : ""}`}>
      <Sidebar
        conversations={conversations}
        allUsers={allUsers}
        activeConversationId={activeConvId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectConversation={selectConversation}
        onStartDirectChat={handleStartDirectChat}
        onOpenMyProfile={() => setProfileModal({ isSelf: true })}
        onOpenNewGroup={() => setGroupModal({ mode: "create" })}
        typingMap={formattedTypingMap}
        loadingUsers={loadingUsers}
        className="pane-sidebar"
      />

      <main className="pane-main">
        {activeConversation ? (
          <ChatWindow
            conversation={activeConversation}
            messages={messages}
            loadingMessages={loadingMessages}
            typingUsers={formattedTypingMap[activeConversation._id] || []}
            onSendMessage={handleSendMessage}
            onDeleteMessage={handleDeleteMessage}
            onTypingStart={handleTypingStart}
            onTypingStop={handleTypingStop}
            onBack={() => setActiveConvId(null)}
            onOpenProfile={(u) => setProfileModal({ user: u })}
            onOpenGroupInfo={(conv) =>
              setGroupModal({ mode: "info", conversation: conv })
            }
          />
        ) : (
          <EmptyState onNewGroup={() => setGroupModal({ mode: "create" })} />
        )}
      </main>

      {profileModal && (
        <ProfileModal
          profileUser={profileModal.isSelf ? currentUser : profileModal.user}
          isOnline={
            profileModal.isSelf
              ? true
              : Boolean(profileModal.user && onlineUserIds.has(profileModal.user._id))
          }
          lastSeen={
            profileModal.user
              ? lastSeenMap[profileModal.user._id] || profileModal.user.lastSeen
              : null
          }
          onClose={() => setProfileModal(null)}
        />
      )}

      {groupModal && (
        <GroupModal
          mode={groupModal.mode}
          conversation={
            groupModal.mode === "info"
              ? activeConversation || groupModal.conversation
              : null
          }
          allUsers={allUsers}
          onClose={() => setGroupModal(null)}
          onGroupCreated={(conv) => {
            upsertConversation(conv);
            selectConversation(conv);
            showToast(`Group "${conv.groupName}" created!`);
          }}
          onGroupUpdated={(conv) => {
            upsertConversation(conv);
          }}
          onGroupLeft={(convId) => {
            setConversations((prev) => prev.filter((c) => c._id !== convId));
            if (activeConvId === convId) {
              setActiveConvId(null);
              setMessages([]);
            }
            showToast("You left the group.");
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
};

function App() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="splash-screen">
        <Loader2 size={32} className="spin" />
        <p>Connecting to ClumpChat...</p>
      </div>
    );
  }

  return isAuthenticated ? <ChatDashboard /> : <AuthPage />;
}

export default App;
