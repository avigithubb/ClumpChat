require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const User = require("./models/User");
const Conversation = require("./models/Conversation");
const Message = require("./models/Message");

const DEMO_USERS = [
  {
    name: "Aarav Sharma",
    username: "aarav",
    email: "aarav@clumpchat.dev",
    password: "password123",
    bio: "Full-stack builder & coffee enthusiast ☕",
  },
  {
    name: "Maya Patel",
    username: "maya",
    email: "maya@clumpchat.dev",
    password: "password123",
    bio: "UI/UX designer crafting crisp interfaces 🎨",
  },
  {
    name: "Rohan Verma",
    username: "rohan",
    email: "rohan@clumpchat.dev",
    password: "password123",
    bio: "Distributed systems & Node.js nerd 🚀",
  },
  {
    name: "Sophia Chen",
    username: "sophia",
    email: "sophia@clumpchat.dev",
    password: "password123",
    bio: "Always online for a good engineering chat.",
  },
];

const seed = async () => {
  try {
    await connectDB();
    const users = [];

    for (const u of DEMO_USERS) {
      let existing = await User.findOne({ email: u.email });
      if (!existing) {
        existing = await User.create(u);
        console.log(`[Seed] Created user: ${u.email}`);
      } else {
        console.log(`[Seed] Exists: ${u.email}`);
      }
      users.push(existing);
    }

    const [aarav, maya, rohan, sophia] = users;

    // Seed a direct chat between Aarav and Maya if not present
    let dm = await Conversation.findOne({
      isGroup: false,
      participants: { $all: [aarav._id, maya._id], $size: 2 },
    });

    if (!dm) {
      dm = await Conversation.create({
        isGroup: false,
        participants: [aarav._id, maya._id],
        unreadCounts: {
          [aarav._id.toString()]: 1,
          [maya._id.toString()]: 0,
        },
      });

      await Message.create({
        conversationId: dm._id,
        sender: aarav._id,
        receiver: maya._id,
        text: "Hey Maya! Have you tried the new ClumpChat real-time UI?",
        status: "read",
        deliveredTo: [{ user: maya._id, at: new Date() }],
        readBy: [{ user: maya._id, at: new Date() }],
      });

      const last = await Message.create({
        conversationId: dm._id,
        sender: maya._id,
        receiver: aarav._id,
        text: "Yes! The dark mode and typing indicators feel super smooth 😍",
        status: "delivered",
        deliveredTo: [{ user: aarav._id, at: new Date() }],
      });

      dm.lastMessage = last._id;
      await dm.save();
      console.log("[Seed] Created sample direct conversation");
    }

    // Seed a group chat if not present
    let group = await Conversation.findOne({
      isGroup: true,
      groupName: "ClumpChat Team",
    });

    if (!group) {
      group = await Conversation.create({
        isGroup: true,
        groupName: "ClumpChat Team",
        groupDescription: "Core engineering & design discussions",
        groupAdmin: aarav._id,
        participants: [aarav._id, maya._id, rohan._id, sophia._id],
        unreadCounts: {
          [aarav._id.toString()]: 0,
          [maya._id.toString()]: 0,
          [rohan._id.toString()]: 0,
          [sophia._id.toString()]: 0,
        },
      });

      const msg1 = await Message.create({
        conversationId: group._id,
        sender: aarav._id,
        text: "Aarav Sharma created group \"ClumpChat Team\"",
        messageType: "system",
        status: "read",
      });

      const msg2 = await Message.create({
        conversationId: group._id,
        sender: rohan._id,
        text: "Welcome everyone! Socket.IO presence and MongoDB persistence are live.",
        status: "delivered",
      });

      const msg3 = await Message.create({
        conversationId: group._id,
        sender: sophia._id,
        text: "Awesome work team! Feel free to drop images or files here too 🚀",
        status: "delivered",
      });

      group.lastMessage = msg3._id || msg2._id || msg1._id;
      await group.save();
      console.log("[Seed] Created sample group conversation");
    }

    console.log("\n[Seed] Done! Demo accounts (all use password: password123):");
    DEMO_USERS.forEach((u) => console.log(`  - ${u.email}`));
  } catch (error) {
    console.error("[Seed] Error:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

seed();
