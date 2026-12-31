const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const { populateConversation, formatConversationForUser } = require("./chatController");

/**
 * Helper used by both REST controller and Socket.IO handler to create and broadcast a message.
 */
const createAndEmitMessage = async ({
  conversationId,
  senderId,
  text = "",
  messageType = "text",
  fileData = null,
  io = null,
  onlineUsers = new Map(),
}) => {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    const err = new Error("Conversation not found.");
    err.statusCode = 404;
    throw err;
  }

  const isParticipant = conversation.participants.some(
    (p) => p.toString() === senderId.toString()
  );
  if (!isParticipant) {
    const err = new Error("You are not a participant of this conversation.");
    err.statusCode = 403;
    throw err;
  }

  const otherParticipants = conversation.participants
    .map((p) => p.toString())
    .filter((id) => id !== senderId.toString());

  const receiver = conversation.isGroup ? null : otherParticipants[0] || null;

  const onlineRecipients = otherParticipants.filter((id) => onlineUsers.has(id));
  const deliveredTo = onlineRecipients.map((user) => ({ user, at: new Date() }));

  let status = "sent";
  if (conversation.isGroup) {
    if (onlineRecipients.length > 0 && onlineRecipients.length === otherParticipants.length) {
      status = "delivered";
    }
  } else if (onlineRecipients.length > 0) {
    status = "delivered";
  }

  const message = await Message.create({
    conversationId: conversation._id,
    sender: senderId,
    receiver,
    text: text.trim(),
    messageType,
    fileUrl: fileData?.fileUrl || "",
    fileName: fileData?.fileName || "",
    fileSize: fileData?.fileSize || 0,
    fileMimeType: fileData?.fileMimeType || "",
    status,
    deliveredTo,
    readBy: [],
  });

  // Update conversation metadata & increment unread counts for recipients
  conversation.lastMessage = message._id;
  otherParticipants.forEach((pid) => {
    const current = Number(conversation.unreadCounts.get(pid) || 0);
    conversation.unreadCounts.set(pid, current + 1);
  });
  await conversation.save();

  const populatedMessage = await Message.findById(message._id)
    .populate("sender", "name username email avatar")
    .populate("receiver", "name username email avatar");

  const populatedConv = await populateConversation(Conversation.findById(conversation._id));

  if (io) {
    conversation.participants.forEach((pid) => {
      const pidStr = pid.toString();
      const formattedConv = formatConversationForUser(populatedConv, pidStr, onlineUsers);
      io.to(`user:${pidStr}`).emit("message:new", {
        message: populatedMessage.toJSON(),
        conversation: formattedConv,
      });
      io.to(`user:${pidStr}`).emit("conversation:updated", {
        conversation: formattedConv,
      });
    });
  }

  return {
    message: populatedMessage.toJSON(),
    conversation: formatConversationForUser(populatedConv, senderId.toString(), onlineUsers),
  };
};

/**
 * Helper to mark unread messages in a conversation as read by userId.
 */
const markConversationAsRead = async ({
  conversationId,
  userId,
  io = null,
  onlineUsers = new Map(),
}) => {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    return null;
  }

  const userIdStr = userId.toString();
  if (!conversation.participants.some((p) => p.toString() === userIdStr)) {
    return null;
  }

  const now = new Date();
  const unreadMessages = await Message.find({
    conversationId,
    sender: { $ne: userId },
    messageType: { $ne: "system" },
    "readBy.user": { $ne: userId },
  }).select("_id sender status readBy deliveredTo");

  const updatedIds = [];

  if (unreadMessages.length > 0) {
    const bulkOps = unreadMessages.map((msg) => {
      updatedIds.push(msg._id.toString());
      const hasDelivered = msg.deliveredTo.some((d) => d.user.toString() === userIdStr);
      const update = {
        $push: { readBy: { user: userId, at: now } },
        $set: { status: "read" },
      };
      if (!hasDelivered) {
        update.$push.deliveredTo = { user: userId, at: now };
      }
      return {
        updateOne: {
          filter: { _id: msg._id },
          update,
        },
      };
    });

    await Message.bulkWrite(bulkOps);
  }

  conversation.unreadCounts.set(userIdStr, 0);
  await conversation.save();

  const populatedConv = await populateConversation(Conversation.findById(conversation._id));

  if (io) {
    if (updatedIds.length > 0) {
      conversation.participants.forEach((pid) => {
        io.to(`user:${pid.toString()}`).emit("messages:read", {
          conversationId: conversationId.toString(),
          readerId: userIdStr,
          messageIds: updatedIds,
          readAt: now.toISOString(),
        });
      });
    }

    io.to(`user:${userIdStr}`).emit("conversation:updated", {
      conversation: formatConversationForUser(populatedConv, userIdStr, onlineUsers),
    });
  }

  return {
    messageIds: updatedIds,
    conversation: formatConversationForUser(populatedConv, userIdStr, onlineUsers),
  };
};

/**
 * @route   GET /api/messages/:conversationId
 * @desc    Fetch chat history for a conversation
 * @access  Private
 */
const getMessages = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 200);
    const before = req.query.before;

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === req.user._id.toString()
    );
    if (!isParticipant) {
      return res.status(403).json({ message: "Access denied to this conversation." });
    }

    const query = { conversationId };
    const createdAtFilter = {};

    if (conversation.isGroup) {
      const joinedAt = conversation.memberJoinedAt?.get(req.user._id.toString());
      if (joinedAt) {
        createdAtFilter.$gte = new Date(joinedAt);
      }
    }

    if (before) {
      createdAtFilter.$lt = new Date(before);
    }

    if (Object.keys(createdAtFilter).length > 0) {
      query.createdAt = createdAtFilter;
    }

    const messages = await Message.find(query)
      .populate("sender", "name email avatar")
      .populate("receiver", "name email avatar")
      .sort({ createdAt: -1 })
      .limit(limit);

    // Return chronologically
    messages.reverse();

    res.json({ messages });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/messages
 * @desc    Send a text message or message with uploaded image/file
 * @access  Private
 */
const sendMessage = async (req, res, next) => {
  try {
    const { conversationId, text = "" } = req.body;
    const file = req.file;

    if (!file && !text.trim()) {
      return res.status(400).json({ message: "Message text or file attachment is required." });
    }

    let messageType = "text";
    let fileData = null;

    if (file) {
      const isImage = (file.mimetype || "").startsWith("image/");
      messageType = isImage ? "image" : "file";
      fileData = {
        fileUrl: `/uploads/${file.filename}`,
        fileName: file.originalname,
        fileSize: file.size,
        fileMimeType: file.mimetype,
      };
    }

    const io = req.app.get("io");
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    const result = await createAndEmitMessage({
      conversationId,
      senderId: req.user._id,
      text,
      messageType,
      fileData,
      io,
      onlineUsers,
    });

    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/messages/:conversationId/read
 * @desc    Mark all messages in a conversation as read
 * @access  Private
 */
const markAsRead = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const io = req.app.get("io");
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    const result = await markConversationAsRead({
      conversationId,
      userId: req.user._id,
      io,
      onlineUsers,
    });

    if (!result) {
      return res.status(404).json({ message: "Conversation not found or access denied." });
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * @route   DELETE /api/messages/:messageId
 * @desc    Soft-delete a message sent by current user
 * @access  Private
 */
const deleteMessage = async (req, res, next) => {
  try {
    const { messageId } = req.params;
    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({ message: "Message not found." });
    }

    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You can only delete your own messages." });
    }

    if (message.messageType === "system") {
      return res.status(400).json({ message: "System messages cannot be deleted." });
    }

    message.deleted = true;
    message.deletedAt = new Date();
    message.text = "";
    message.fileUrl = "";
    message.fileName = "";
    message.fileSize = 0;
    message.fileMimeType = "";
    message.messageType = "text";
    await message.save();

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name email avatar")
      .populate("receiver", "name email avatar");

    const conversation = await Conversation.findById(message.conversationId);
    const io = req.app.get("io");
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    if (io && conversation) {
      const populatedConv = await populateConversation(
        Conversation.findById(conversation._id)
      );

      conversation.participants.forEach((pid) => {
        const pidStr = pid.toString();
        io.to(`user:${pidStr}`).emit("message:deleted", {
          messageId: message._id.toString(),
          conversationId: message.conversationId.toString(),
          message: populatedMessage.toJSON(),
        });
        io.to(`user:${pidStr}`).emit("conversation:updated", {
          conversation: formatConversationForUser(populatedConv, pidStr, onlineUsers),
        });
      });
    }

    res.json({ message: populatedMessage.toJSON() });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMessages,
  sendMessage,
  markAsRead,
  deleteMessage,
  createAndEmitMessage,
  markConversationAsRead,
};
