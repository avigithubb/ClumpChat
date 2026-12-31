const path = require("path");
const http = require("http");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const { Server } = require("socket.io");
require("dotenv").config();

const connectDB = require("./config/db");
const setupSocket = require("./socket/socketHandler");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const chatRoutes = require("./routes/chatRoutes");
const messageRoutes = require("./routes/messageRoutes");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const { uploadDir } = require("./middleware/uploadMiddleware");

const app = express();
const server = http.createServer(app);

const allowedOrigins = Array.from(
  new Set([
    "http://localhost:5173",
    "https://clumpchat-frontend.onrender.com",
    ...(process.env.CLIENT_URL || "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
  ])
);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV === "development") {
      return callback(null, true);
    }
    return callback(new Error("Not allowed by CORS"));
  },
  credentials: true,
};

// Socket.IO server attached to the same HTTP server
const io = new Server(server, {
  cors: corsOptions,
  pingTimeout: 60000,
});

// Track active socket connections per userId: Map<string, Set<string>>
const onlineUsers = new Map();
app.set("io", io);
app.set("onlineUsers", onlineUsers);

setupSocket(io, onlineUsers);

// Security & HTTP middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(cors(corsOptions));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

// Serve uploaded images/files
app.use("/uploads", express.static(uploadDir));

// Health endpoint
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "ClumpChat API",
    onlineUsersCount: onlineUsers.size,
    timestamp: new Date().toISOString(),
  });
});

// REST API routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/chats", chatRoutes);
app.use("/api/messages", messageRoutes);

// Error handling middleware
app.use(notFound);
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 5000;

const startServer = async () => {
  try {
    await connectDB();
    server.listen(PORT, () => {
      console.log(`[Server] ClumpChat listening on http://localhost:${PORT}`);
      console.log(`[Server] Uploads directory: ${path.resolve(uploadDir)}`);
    });
  } catch (error) {
    console.error("[Server] Failed to start:", error.message);
    process.exit(1);
  }
};

startServer();
