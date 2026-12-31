const User = require("../models/User");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const { verifyToken } = require("../utils/generateToken");
const {
  createAndEmitMessage,
  markConversationAsRead,
} = require("../controllers/messageController");

/**
 * Mark any pending "sent" messages addressed to `userId` as "delivered" when user comes online.
 */
const markPendingMessagesDelivered = async (userId, io) => {
  const userIdStr = userId.toString();
  const pending = await Message.find({
    receiver: userId,
    status: "sent",
    "deliveredTo.user": { $ne: userId },
  }).select("_id conversationId sender");

  if (pending.length === 0) return;

  const now = new Date();
  await Message.updateMany(
    { _id: { $in: pending.map((m) => m._id) } },
    {
      $set: { status: "delivered" },
      $push: { deliveredTo: { user: userId, at: now } },
    }
  );

  // Group by conversation + sender to emit concise updates
  const grouped = new Map();
  pending.forEach((m) => {
    const key = `${m.conversationId.toString()}:${m.sender.toString()}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        conversationId: m.conversationId.toString(),
        senderId: m.sender.toString(),
        messageIds: [],
      });
    }
    grouped.get(key).messageIds.push(m._id.toString());
  });

  grouped.forEach(({ conversationId, senderId, messageIds }) => {
    io.to(`user:${senderId}`).emit("messages:delivered", {
      conversationId,
      recipientId: userIdStr,
      messageIds,
      deliveredAt: now.toISOString(),
    });
  });
};

const setupSocket = (io, onlineUsers) => {
  // JWT authentication middleware for Socket.IO handshake
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || "").replace(/^Bearer\s+/i, "");

      if (!token) {
        return next(new Error("Authentication token required"));
      }

      const decoded = verifyToken(token);
      const user = await User.findById(decoded.id).select("-password");
      if (!user) {
        return next(new Error("User not found"));
      }

      socket.user = user;
      next();
    } catch (error) {
      return next(new Error("Invalid or expired authentication token"));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.user._id.toString();

    // Track multi-tab socket IDs per user
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    const userSockets = onlineUsers.get(userId);
    const wasOffline = userSockets.size === 0;
    userSockets.add(socket.id);

    // Join user's personal room for direct notifications
    socket.join(`user:${userId}`);

    if (wasOffline) {
      await User.findByIdAndUpdate(userId, { isOnline: true });
      socket.broadcast.emit("user:status", {
        userId,
        isOnline: true,
        lastSeen: null,
      });

      // Upgrade queued "sent" messages to "delivered"
      markPendingMessagesDelivered(userId, io).catch((err) => {
        console.error("[Socket] Failed marking messages delivered:", err.message);
      });
    }

    // Send the full snapshot of online user IDs to the newly connected socket
    socket.emit("users:online", { userIds: Array.from(onlineUsers.keys()) });

    // Join a conversation room
    socket.on("conversation:join", ({ conversationId }) => {
      if (conversationId) {
        socket.join(`conv:${conversationId}`);
      }
    });

    socket.on("conversation:leave", ({ conversationId }) => {
      if (conversationId) {
        socket.leave(`conv:${conversationId}`);
      }
    });

    // Real-time text messaging
    socket.on("message:send", async (payload, callback) => {
      try {
        const { conversationId, text } = payload || {};
        if (!conversationId || !text || !text.trim()) {
          if (typeof callback === "function") {
            callback({ ok: false, error: "Conversation ID and message text are required." });
          }
          return;
        }

        const result = await createAndEmitMessage({
          conversationId,
          senderId: userId,
          text,
          messageType: "text",
          io,
          onlineUsers,
        });

        if (typeof callback === "function") {
          callback({ ok: true, ...result });
        }
      } catch (error) {
        if (typeof callback === "function") {
          callback({ ok: false, error: error.message || "Failed to send message." });
        }
      }
    });

    // Typing indicators
    socket.on("typing:start", async ({ conversationId }) => {
      if (!conversationId) return;
      try {
        const conv = await Conversation.findById(conversationId).select("participants");
        if (!conv) return;
        conv.participants.forEach((pid) => {
          const pidStr = pid.toString();
          if (pidStr !== userId) {
            io.to(`user:${pidStr}`).emit("typing:start", {
              conversationId,
              userId,
              userName: socket.user.name,
            });
          }
        });
      } catch (err) {
        console.error("[Socket] typing:start error:", err.message);
      }
    });

    socket.on("typing:stop", async ({ conversationId }) => {
      if (!conversationId) return;
      try {
        const conv = await Conversation.findById(conversationId).select("participants");
        if (!conv) return;
        conv.participants.forEach((pid) => {
          const pidStr = pid.toString();
          if (pidStr !== userId) {
            io.to(`user:${pidStr}`).emit("typing:stop", {
              conversationId,
              userId,
            });
          }
        });
      } catch (err) {
        console.error("[Socket] typing:stop error:", err.message);
      }
    });

    // Read receipts
    socket.on("messages:read", async ({ conversationId }) => {
      if (!conversationId) return;
      try {
        await markConversationAsRead({
          conversationId,
          userId,
          io,
          onlineUsers,
        });
      } catch (err) {
        console.error("[Socket] messages:read error:", err.message);
      }
    });

    // Disconnect handling
    socket.on("disconnect", async () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
          const lastSeen = new Date();
          await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen });
          io.emit("user:status", {
            userId,
            isOnline: false,
            lastSeen: lastSeen.toISOString(),
          });
        }
      }
    });
  });
};

module.exports = setupSocket;
