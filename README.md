# ClumpChat — Real-Time Chat Application

A full-stack WhatsApp-inspired real-time messaging platform built with **React.js**, **Node.js**, **Express.js**, **MongoDB**, **Socket.IO**, and **JWT** authentication.

## Features

- **Authentication**: Register, Login, Logout, bcrypt password hashing (`bcryptjs`), JWT REST & Socket.IO middleware.
- **User Management**: View all registered users, live search by name or email, view/edit user profiles, real-time online/offline presence & last seen timestamps.
- **Real-Time Messaging**: Instant 1-to-1 chats, persistent MongoDB chat history, message timestamps, separate sender/receiver bubbles, live typing indicators, delivery & read receipts (single/double/blue ticks).
- **Bonus Features Included**: Group Chats (create, edit, add/remove members, leave), Image & File Sharing (Multer + inline image preview & lightbox), Soft Message Deletion, Built-in Emoji Picker, and Server-Tracked Unread Message Counters (with browser tab count).
- **Responsive UI**: Split-pane desktop layout, smooth slide-in mobile navigation, Dark & Light themes, auto-scroll with jump-to-bottom button.

## Quick Start

### 1. Prerequisites
- Node.js 18+ (tested on Node v24)
- MongoDB running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas connection string

### 2. Configure Environment
Environment templates are provided at `backend/.env.example` and `frontend/.env.example`.  
Local defaults are pre-configured in `backend/.env` and `frontend/.env`.

### 3. Install Dependencies
```bash
npm run install:all
```

### 4. (Optional) Seed Demo Users & Chats
```bash
npm run seed
```
Demo accounts (all use password `password123`):
- `aarav@clumpchat.dev`
- `maya@clumpchat.dev`
- `rohan@clumpchat.dev`
- `sophia@clumpchat.dev`

### 5. Run the App
In two terminals:
```bash
# Terminal 1 — Backend API + Socket.IO server (http://localhost:5000)
npm run dev:backend

# Terminal 2 — React Vite dev server (http://localhost:5173)
npm run dev:frontend
```

Open `http://localhost:5173` in two browser windows (or an incognito tab) to test real-time messaging, online status, typing indicators, and read receipts between users.

## Documentation

For complete architectural details, database schemas, REST API reference, Socket.IO event contracts, security model, and **Sources & References**, see [DOCUMENTATION.md](./DOCUMENTATION.md).
