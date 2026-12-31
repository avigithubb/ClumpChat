const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");

const populateConversation = (query) => {
  return query
    .populate("participants", "name username email avatar bio isOnline lastSeen")
    .populate("groupAdmin", "name username email avatar")
    .populate({
      path: "lastMessage",
      populate: {
        path: "sender",
        select: "name username email avatar",
      },
    });
};

const formatConversationForUser = (conv, currentUserId, onlineUsers) => {
  const obj = conv.toJSON ? conv.toJSON() : { ...conv };
  if (obj.unreadCounts instanceof Map) {
    obj.unreadCounts = Object.fromEntries(obj.unreadCounts);
  }
  if (obj.memberJoinedAt instanceof Map) {
    obj.memberJoinedAt = Object.fromEntries(obj.memberJoinedAt);
  }

  const unreadCount = Number(obj.unreadCounts?.[currentUserId] || 0);

  // Hide lastMessage preview from group members who joined after it was sent
  let lastMessage = obj.lastMessage;
  if (obj.isGroup && lastMessage?.createdAt) {
    const joinedAtRaw = obj.memberJoinedAt?.[currentUserId];
    if (joinedAtRaw && new Date(lastMessage.createdAt) < new Date(joinedAtRaw)) {
      lastMessage = null;
    }
  }

  const participants = (obj.participants || []).map((p) => ({
    ...p,
    isOnline: onlineUsers ? onlineUsers.has(p._id.toString()) : Boolean(p.isOnline),
  }));

  return {
    ...obj,
    participants,
    lastMessage,
    unreadCount,
  };
};

/**
 * @route   GET /api/chats
 * @desc    List all conversations (1-to-1 and groups) for current user
 * @access  Private
 */
const getConversations = async (req, res, next) => {
  try {
    const userId = req.user._id.toString();
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    const conversations = await populateConversation(
      Conversation.find({ participants: req.user._id }).sort({ updatedAt: -1 })
    );

    const formatted = conversations.map((conv) =>
      formatConversationForUser(conv, userId, onlineUsers)
    );

    res.json({ conversations: formatted });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/chats/direct
 * @desc    Get or create a 1-to-1 conversation with another user
 * @access  Private
 */
const getOrCreateDirectChat = async (req, res, next) => {
  try {
    const { recipientId } = req.body;
    const currentUserId = req.user._id.toString();
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    if (recipientId === currentUserId) {
      return res.status(400).json({ message: "Cannot start a conversation with yourself." });
    }

    const recipient = await User.findById(recipientId).select("-password");
    if (!recipient) {
      return res.status(404).json({ message: "Recipient user not found." });
    }

    let conversation = await populateConversation(
      Conversation.findOne({
        isGroup: false,
        participants: { $all: [req.user._id, recipientId], $size: 2 },
      })
    );

    if (!conversation) {
      const created = await Conversation.create({
        isGroup: false,
        participants: [req.user._id, recipientId],
        unreadCounts: {
          [currentUserId]: 0,
          [recipientId]: 0,
        },
      });
      conversation = await populateConversation(Conversation.findById(created._id));
    }

    res.json({
      conversation: formatConversationForUser(conversation, currentUserId, onlineUsers),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/chats/group
 * @desc    Create a new group chat
 * @access  Private
 */
const createGroupChat = async (req, res, next) => {
  try {
    const { groupName, groupDescription = "", memberIds = [] } = req.body;
    const currentUserId = req.user._id.toString();
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    const uniqueIds = Array.from(
      new Set([currentUserId, ...memberIds.map((id) => id.toString())])
    );

    if (uniqueIds.length < 3) {
      return res
        .status(400)
        .json({ message: "A group chat requires at least 2 other members." });
    }

    const validUsers = await User.find({ _id: { $in: uniqueIds } }).select("_id");
    if (validUsers.length !== uniqueIds.length) {
      return res.status(400).json({ message: "One or more selected users do not exist." });
    }

    const now = new Date();
    const unreadCounts = {};
    const memberJoinedAt = {};
    uniqueIds.forEach((id) => {
      unreadCounts[id] = 0;
      memberJoinedAt[id] = now;
    });

    const created = await Conversation.create({
      isGroup: true,
      groupName: groupName.trim(),
      groupDescription: groupDescription.trim(),
      groupAdmin: req.user._id,
      participants: uniqueIds,
      unreadCounts,
      memberJoinedAt,
    });

    const systemMsg = await Message.create({
      conversationId: created._id,
      sender: req.user._id,
      text: `${req.user.name} created group "${groupName.trim()}"`,
      messageType: "system",
      status: "read",
    });

    created.lastMessage = systemMsg._id;
    await created.save();

    const conversation = await populateConversation(Conversation.findById(created._id));
    const io = req.app.get("io");

    if (io) {
      uniqueIds.forEach((pid) => {
        const formatted = formatConversationForUser(conversation, pid, onlineUsers);
        io.to(`user:${pid}`).emit("conversation:new", { conversation: formatted });
      });
    }

    res.status(201).json({
      conversation: formatConversationForUser(conversation, currentUserId, onlineUsers),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   PUT /api/chats/group/:conversationId
 * @desc    Update group name or description (admin only)
 * @access  Private
 */
const updateGroupChat = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { groupName, groupDescription } = req.body;
    const currentUserId = req.user._id.toString();
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    const conversation = await Conversation.findById(conversationId);
    if (!conversation || !conversation.isGroup) {
      return res.status(404).json({ message: "Group chat not found." });
    }

    if (conversation.groupAdmin.toString() !== currentUserId) {
      return res.status(403).json({ message: "Only the group admin can update group info." });
    }

    if (typeof groupName === "string" && groupName.trim()) {
      conversation.groupName = groupName.trim();
    }
    if (typeof groupDescription === "string") {
      conversation.groupDescription = groupDescription.trim();
    }
    await conversation.save();

    const populated = await populateConversation(Conversation.findById(conversation._id));
    const io = req.app.get("io");

    if (io) {
      conversation.participants.forEach((pid) => {
        const formatted = formatConversationForUser(populated, pid.toString(), onlineUsers);
        io.to(`user:${pid.toString()}`).emit("conversation:updated", { conversation: formatted });
      });
    }

    res.json({
      conversation: formatConversationForUser(populated, currentUserId, onlineUsers),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/chats/group/:conversationId/members
 * @desc    Add member(s) to group chat (admin only)
 * @access  Private
 */
const addGroupMember = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { memberId } = req.body;
    const currentUserId = req.user._id.toString();
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    const conversation = await Conversation.findById(conversationId);
    if (!conversation || !conversation.isGroup) {
      return res.status(404).json({ message: "Group chat not found." });
    }
    if (conversation.groupAdmin.toString() !== currentUserId) {
      return res.status(403).json({ message: "Only the group admin can add members." });
    }

    const userToAdd = await User.findById(memberId).select("-password");
    if (!userToAdd) {
      return res.status(404).json({ message: "User not found." });
    }

    if (conversation.participants.some((p) => p.toString() === memberId)) {
      return res.status(400).json({ message: "User is already a member of this group." });
    }

    const joinedAt = new Date();
    conversation.participants.push(memberId);
    conversation.unreadCounts.set(memberId, 0);
    conversation.memberJoinedAt.set(memberId, joinedAt);

    const systemMsg = await Message.create({
      conversationId: conversation._id,
      sender: req.user._id,
      text: `${req.user.name} added ${userToAdd.name}`,
      messageType: "system",
      status: "read",
    });

    conversation.lastMessage = systemMsg._id;
    await conversation.save();

    const populated = await populateConversation(Conversation.findById(conversation._id));
    const populatedMsg = await Message.findById(systemMsg._id).populate(
      "sender",
      "name email avatar"
    );
    const io = req.app.get("io");

    if (io) {
      conversation.participants.forEach((pid) => {
        const pidStr = pid.toString();
        const formatted = formatConversationForUser(populated, pidStr, onlineUsers);
        io.to(`user:${pidStr}`).emit(
          pidStr === memberId ? "conversation:new" : "conversation:updated",
          { conversation: formatted }
        );
        io.to(`user:${pidStr}`).emit("message:new", {
          message: populatedMsg.toJSON(),
          conversation: formatted,
        });
      });
    }

    res.json({
      conversation: formatConversationForUser(populated, currentUserId, onlineUsers),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   DELETE /api/chats/group/:conversationId/members/:memberId
 * @desc    Remove a member from group (admin) or leave group (self)
 * @access  Private
 */
const removeGroupMember = async (req, res, next) => {
  try {
    const { conversationId, memberId } = req.params;
    const currentUserId = req.user._id.toString();
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    const conversation = await Conversation.findById(conversationId);
    if (!conversation || !conversation.isGroup) {
      return res.status(404).json({ message: "Group chat not found." });
    }

    const isAdmin = conversation.groupAdmin.toString() === currentUserId;
    const isSelf = memberId === currentUserId;
    if (!isAdmin && !isSelf) {
      return res.status(403).json({ message: "Not authorized to remove this member." });
    }

    const removedUser = await User.findById(memberId).select("name");
    if (!removedUser) {
      return res.status(404).json({ message: "Member not found." });
    }

    conversation.participants = conversation.participants.filter(
      (p) => p.toString() !== memberId
    );
    conversation.unreadCounts.delete(memberId);
    conversation.memberJoinedAt.delete(memberId);

    // Transfer admin if admin left and members remain
    if (
      conversation.groupAdmin.toString() === memberId &&
      conversation.participants.length > 0
    ) {
      conversation.groupAdmin = conversation.participants[0];
    }

    const systemMsg = await Message.create({
      conversationId: conversation._id,
      sender: req.user._id,
      text: isSelf
        ? `${removedUser.name} left the group`
        : `${req.user.name} removed ${removedUser.name}`,
      messageType: "system",
      status: "read",
    });

    conversation.lastMessage = systemMsg._id;
    await conversation.save();

    const populated = await populateConversation(Conversation.findById(conversation._id));
    const populatedMsg = await Message.findById(systemMsg._id).populate(
      "sender",
      "name email avatar"
    );
    const io = req.app.get("io");

    if (io) {
      io.to(`user:${memberId}`).emit("conversation:removed", { conversationId });
      conversation.participants.forEach((pid) => {
        const pidStr = pid.toString();
        const formatted = formatConversationForUser(populated, pidStr, onlineUsers);
        io.to(`user:${pidStr}`).emit("conversation:updated", { conversation: formatted });
        io.to(`user:${pidStr}`).emit("message:new", {
          message: populatedMsg.toJSON(),
          conversation: formatted,
        });
      });
    }

    res.json({
      message: isSelf ? "You left the group." : "Member removed from group.",
      conversation: isSelf
        ? null
        : formatConversationForUser(populated, currentUserId, onlineUsers),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   PUT /api/chats/group/:conversationId/avatar
 * @desc    Upload or change group profile picture (admin only)
 * @access  Private
 */
const updateGroupAvatar = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const currentUserId = req.user._id.toString();
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    if (!req.file) {
      return res.status(400).json({ message: "Please select an image file to upload." });
    }

    if (!(req.file.mimetype || "").startsWith("image/")) {
      return res.status(400).json({ message: "Group picture must be an image file." });
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation || !conversation.isGroup) {
      return res.status(404).json({ message: "Group chat not found." });
    }

    if (conversation.groupAdmin.toString() !== currentUserId) {
      return res
        .status(403)
        .json({ message: "Only the group admin can change the group picture." });
    }

    conversation.groupAvatar = `/uploads/${req.file.filename}`;
    await conversation.save();

    const populated = await populateConversation(Conversation.findById(conversation._id));
    const io = req.app.get("io");

    if (io) {
      conversation.participants.forEach((pid) => {
        const formatted = formatConversationForUser(populated, pid.toString(), onlineUsers);
        io.to(`user:${pid.toString()}`).emit("conversation:updated", {
          conversation: formatted,
        });
      });
    }

    res.json({
      conversation: formatConversationForUser(populated, currentUserId, onlineUsers),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   PUT /api/chats/group/:conversationId/admin
 * @desc    Assign/transfer group admin role to another member (admin only)
 * @access  Private
 */
const transferGroupAdmin = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { memberId } = req.body;
    const currentUserId = req.user._id.toString();
    const onlineUsers = req.app.get("onlineUsers") || new Map();

    const conversation = await Conversation.findById(conversationId);
    if (!conversation || !conversation.isGroup) {
      return res.status(404).json({ message: "Group chat not found." });
    }

    if (conversation.groupAdmin.toString() !== currentUserId) {
      return res.status(403).json({ message: "Only the group admin can assign a new admin." });
    }

    if (memberId === currentUserId) {
      return res.status(400).json({ message: "You are already the group admin." });
    }

    const isMember = conversation.participants.some((p) => p.toString() === memberId);
    if (!isMember) {
      return res.status(400).json({ message: "Selected user is not a member of this group." });
    }

    const newAdmin = await User.findById(memberId).select("name");
    if (!newAdmin) {
      return res.status(404).json({ message: "User not found." });
    }

    conversation.groupAdmin = memberId;

    const systemMsg = await Message.create({
      conversationId: conversation._id,
      sender: req.user._id,
      text: `${req.user.name} made ${newAdmin.name} the group admin`,
      messageType: "system",
      status: "read",
    });

    conversation.lastMessage = systemMsg._id;
    await conversation.save();

    const populated = await populateConversation(Conversation.findById(conversation._id));
    const populatedMsg = await Message.findById(systemMsg._id).populate(
      "sender",
      "name username email avatar"
    );
    const io = req.app.get("io");

    if (io) {
      conversation.participants.forEach((pid) => {
        const pidStr = pid.toString();
        const formatted = formatConversationForUser(populated, pidStr, onlineUsers);
        io.to(`user:${pidStr}`).emit("conversation:updated", { conversation: formatted });
        io.to(`user:${pidStr}`).emit("message:new", {
          message: populatedMsg.toJSON(),
          conversation: formatted,
        });
      });
    }

    res.json({
      conversation: formatConversationForUser(populated, currentUserId, onlineUsers),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getConversations,
  getOrCreateDirectChat,
  createGroupChat,
  updateGroupChat,
  updateGroupAvatar,
  transferGroupAdmin,
  addGroupMember,
  removeGroupMember,
  populateConversation,
  formatConversationForUser,
};
