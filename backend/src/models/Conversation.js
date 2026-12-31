const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],
    isGroup: {
      type: Boolean,
      default: false,
    },
    groupName: {
      type: String,
      trim: true,
      maxlength: [80, "Group name cannot exceed 80 characters"],
      default: "",
    },
    groupDescription: {
      type: String,
      trim: true,
      maxlength: [200, "Group description cannot exceed 200 characters"],
      default: "",
    },
    groupAdmin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    groupAvatar: {
      type: String,
      default: "",
    },
    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    unreadCounts: {
      type: Map,
      of: Number,
      default: {},
    },
    memberJoinedAt: {
      type: Map,
      of: Date,
      default: {},
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        if (ret.unreadCounts instanceof Map) {
          ret.unreadCounts = Object.fromEntries(ret.unreadCounts);
        }
        if (ret.memberJoinedAt instanceof Map) {
          ret.memberJoinedAt = Object.fromEntries(ret.memberJoinedAt);
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

conversationSchema.index({ participants: 1, updatedAt: -1 });

module.exports = mongoose.model("Conversation", conversationSchema);
