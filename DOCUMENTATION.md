# ClumpChat — Project Documentation & Sources

> Full-stack, WhatsApp-style Real-Time Chat Application built with **React.js**, **Node.js**, **Express.js**, **MongoDB**, **Socket.IO**, and **JWT**.

---

## Table of Contents

- [Part I — Work Implemented](#part-i--work-implemented)
  1. [Project Overview & Requirement Coverage](#1-project-overview--requirement-coverage)
  2. [System Architecture](#2-system-architecture)
  3. [Directory Structure](#3-directory-structure)
  4. [Database Schemas (MongoDB / Mongoose)](#4-database-schemas-mongodb--mongoose)
  5. [Authentication & Security Implementation](#5-authentication--security-implementation)
  6. [REST API Reference](#6-rest-api-reference)
  7. [Socket.IO Real-Time Protocol](#7-socketio-real-time-protocol)
  8. [Frontend Architecture & UI/UX](#8-frontend-architecture--uiux)
  9. [Bonus Features Implemented](#9-bonus-features-implemented)
  10. [Error Handling & Input Validation](#10-error-handling--input-validation)
  11. [Setup, Configuration & Running Locally](#11-setup-configuration--running-locally)
- [Part II — Sources & References](#part-ii--sources--references)
  1. [Core Frameworks & Runtime Documentation](#1-core-frameworks--runtime-documentation)
  2. [Database & ODM Documentation](#2-database--odm-documentation)
  3. [Real-Time Communication](#3-real-time-communication)
  4. [Authentication, Cryptography & Security Standards](#4-authentication-cryptography--security-standards)
  5. [Middleware, HTTP Client, Validation & Tooling](#5-middleware-http-client-validation--tooling)
  6. [UI Design, Accessibility & Web Platform References](#6-ui-design-accessibility--web-platform-references)

---

# Part I — Work Implemented

## 1. Project Overview & Requirement Coverage

**ClumpChat** is a real-time web messaging application modeled after WhatsApp Web. It enables registered users to authenticate securely, discover and search other users, observe live online/offline presence, exchange persistent one-to-one and group messages with delivery/read receipts, share images and files, use emojis, delete messages, and track unread message counts across sessions.

### Specification Compliance Matrix

| Category | Requirement | Status | Implementation |
| --- | --- | --- | --- |
| **Tech Stack** | React.js (Frontend) | Implemented | React 18 + Vite 6 (`frontend/`) |
| | Node.js + Express.js (Backend) | Implemented | Express 4 HTTP server (`backend/src/server.js`) |
| | MongoDB (Database) | Implemented | MongoDB with Mongoose 8 schemas & indexes |
| | Socket.IO (Real-Time) | Implemented | `socket.io` 4.8 & `socket.io-client` 4.8 |
| | JWT (Authentication) | Implemented | `jsonwebtoken` 9.0 for REST & Socket handshakes |
| **A. Auth** | Registration (Name, Email, Password) | Implemented | `POST /api/auth/register` + `AuthPage.jsx` |
| | User Login | Implemented | `POST /api/auth/login` + `AuthPage.jsx` |
| | JWT-based authentication | Implemented | Bearer header (`authMiddleware.js`) & `socket.handshake.auth.token` |
| | Logout functionality | Implemented | `POST /api/auth/logout`, clears token & sets user offline |
| | Password hashing (bcrypt) | Implemented | `bcryptjs` salted hashing (10 rounds) in `User` pre-save hook |
| **B. Users** | Display all registered users | Implemented | `GET /api/users` + Sidebar **All Users** tab |
| | Search users by name or email | Implemented | Live debounced regex query (`?search=`) with regex escaping |
| | Display user profile info | Implemented | `ProfileModal.jsx` (edit own profile, inspect peer profile) |
| | Online/offline user status | Implemented | Multi-tab `Map<userId, Set<socketId>>` + `lastSeen` timestamp |
| **C. Chat** | One-to-one messaging | Implemented | `POST /api/chats/direct` + dedicated conversation thread |
| | Send & receive in real time | Implemented | Socket.IO `message:send` / `message:new` + REST multipart fallback |
| | Display chat history | Implemented | `GET /api/messages/:conversationId` persisted in MongoDB |
| | Show message timestamps | Implemented | Formatted per-message time + Today/Yesterday/Date dividers |
| | Sender & receiver separately | Implemented | Right-aligned outgoing accent bubbles; left-aligned incoming bubbles |
| | Typing indicator | Implemented | `typing:start` / `typing:stop` with animated 3-dot bubble & debounce |
| | Delivery / read status | Implemented | Single grey tick (`sent`), double grey (`delivered`), double blue (`read`) |
| **D. UI** | Responsive desktop & mobile | Implemented | Split-pane grid on desktop; sliding drawer view on `<720px` |
| | Sidebar displaying users/chats | Implemented | `Sidebar.jsx` with **Chats** & **All Users** tabs, badges & status dots |
| | Chat window displaying messages | Implemented | `ChatWindow.jsx` with `MessageBubble.jsx` & image lightbox |
| | Message input & Send button | Implemented | Auto-submitting Enter-to-send textarea (Shift+Enter for newline) |
| | Auto-scroll to latest message | Implemented | Auto-scroll on load/new messages + jump-to-bottom button |
| **Backend** | REST APIs, MongoDB, JWT middleware | Implemented | Modular routes, controllers, models, and middleware |
| | Proper schemas | Implemented | `User`, `Conversation`, and `Message` Mongoose schemas |
| | API error handling & validation | Implemented | `express-validator` + centralized `errorMiddleware.js` |
| **Bonus** | Group Chat | Implemented | Create, update info, add/remove members, leave group, system messages |
| | Image / File Sharing | Implemented | Multer disk storage, MIME/size allowlist, inline preview, lightbox, download card |
| | Message Deletion | Implemented | Soft delete synced in real time (`This message was deleted`) |
| | Emoji Support | Implemented | Categorized built-in `EmojiPicker.jsx` popover |
| | Unread Message Counter | Implemented | Per-user server `Map` counter, sidebar badges, and browser tab title count |

---

## 2. System Architecture

```text
+--------------------------------------+
|         React.js Client (Vite)       |
|  AuthContext | SocketContext | Theme |
|  Sidebar | ChatWindow | Modals       |
+------------+-----------------+-------+
             |                 |
    REST API | (Axios + JWT)   | WebSocket (Socket.IO + JWT)
    /api/*   |                 | /socket.io
             v                 v
+--------------------------------------+
|     Node.js + Express HTTP Server    |
|  helmet | cors | morgan | multer     |
|  REST Routes     | SocketHandler     |
|  authMiddleware  | socket JWT auth   |
|  errorMiddleware | onlineUsers Map   |
+-------------------+------------------+
                    |
                    | Mongoose ODM
                    v
+--------------------------------------+
|               MongoDB                |
|  users | conversations | messages    |
+--------------------------------------+
        Local Disk: backend/uploads/
```

### Architectural Highlights
- **Single-Port Backend**: Express and Socket.IO share the same Node `http.Server` instance so HTTP requests and WebSocket upgrades coexist cleanly on port `5000`.
- **Unified Message Pipeline**: Both the Socket.IO `message:send` event and the REST `POST /api/messages` endpoint (used for multipart image/file uploads) invoke the shared `createAndEmitMessage` helper. This guarantees identical validation, MongoDB persistence, online delivery detection, unread count incrementing, and real-time broadcast behavior.
- **Multi-Tab Presence Tracking**: Instead of storing a single `socketId` per user, the server maintains `Map<userId, Set<socketId>>`. A user only flips to **offline** when their final open tab disconnects (or when they explicitly log out).
- **Offline-to-Online Delivery Upgrade**: When a user reconnects, `markPendingMessagesDelivered` automatically finds messages sent to them with `status: "sent"`, upgrades them to `"delivered"`, and notifies the original senders via `messages:delivered`.
- **Vite Dev Proxy**: During local development, Vite proxies `/api`, `/uploads`, and `/socket.io` (with WebSocket upgrade support) directly to `http://localhost:5000`.

---

## 3. Directory Structure

```text
clumpCoder/
├── package.json                        # Root helper scripts
├── .gitignore                          # Excludes node_modules, .env, uploads, dist
├── README.md                           # Quickstart guide
├── DOCUMENTATION.md                    # This detailed report & sources document
├── backend/
│   ├── package.json
│   ├── .env.example
│   ├── .env
│   ├── uploads/                        # Uploaded images/files (runtime)
│   └── src/
│       ├── server.js                   # Express + HTTP + Socket.IO entrypoint
│       ├── seed.js                     # Optional demo users & sample chats script
│       ├── config/
│       │   └── db.js                   # Mongoose MongoDB connection helper
│       ├── models/
│       │   ├── User.js                 # User schema + bcrypt pre-save hook
│       │   ├── Conversation.js         # 1-to-1 & group conversation schema
│       │   └── Message.js              # Message schema w/ media, receipts, soft delete
│       ├── middleware/
│       │   ├── authMiddleware.js       # JWT Bearer verification middleware
│       │   ├── errorMiddleware.js      # 404 & centralized error handler
│       │   └── uploadMiddleware.js     # Multer storage, MIME/extension filter, size limit
│       ├── controllers/
│       │   ├── authController.js       # register, login, logout, getMe, updateProfile
│       │   ├── userController.js       # list/search users, get profile
│       │   ├── chatController.js       # direct & group CRUD, member management
│       │   └── messageController.js    # history, send/upload, mark read, soft delete
│       ├── routes/
│       │   ├── authRoutes.js
│       │   ├── userRoutes.js
│       │   ├── chatRoutes.js
│       │   └── messageRoutes.js
│       ├── socket/
│       │   └── socketHandler.js        # Socket.IO JWT auth, presence, events
│       └── utils/
│           ├── generateToken.js        # JWT sign/verify utilities
│           └── validators.js           # express-validator responder & regex escape
└── frontend/
    ├── package.json
    ├── vite.config.js                  # React plugin + API/uploads/WS proxy
    ├── index.html
    ├── .env.example
    ├── .env
    └── src/
        ├── main.jsx                    # Provider tree root
        ├── App.jsx                     # Auth gate, dashboard state & socket listeners
        ├── index.css                   # Responsive Dark/Light WhatsApp-inspired theme
        ├── api/
        │   └── client.js               # Axios instance, JWT interceptor, error helper
        ├── context/
        │   ├── ThemeContext.jsx        # Light/Dark theme persistence
        │   ├── AuthContext.jsx         # User session, login/register/logout/profile
        │   └── SocketContext.jsx       # Socket.IO lifecycle & onlineUsers state
        ├── components/
        │   ├── AuthPage.jsx            # Login & Registration split card
        │   ├── Sidebar.jsx             # Profile header, search, Chats/All Users tabs
        │   ├── ChatWindow.jsx          # Header, timeline, typing bubble, composer, lightbox
        │   ├── MessageBubble.jsx       # Outgoing/incoming bubbles, ticks, media, delete
        │   ├── EmojiPicker.jsx         # Categorized emoji popover
        │   ├── ProfileModal.jsx        # Edit own profile / inspect contact info
        │   ├── GroupModal.jsx          # Create group & manage group members
        │   ├── EmptyState.jsx          # Placeholder when no chat is active
        │   └── Avatar.jsx              # Image or deterministic initials avatar + status dot
        └── utils/
            └── formatters.js           # Timestamps, last seen, file size, initials, previews
```

---

## 4. Database Schemas (MongoDB / Mongoose)

### 4.1 `User` Schema (`backend/src/models/User.js`)
| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `name` | `String` | Required, trimmed, 2–60 chars, indexed |
| `email` | `String` | Required, unique, lowercase, trimmed, regex validated |
| `password` | `String` | Required, min 6 chars, `select: false`, hashed via `bcryptjs` |
| `avatar` | `String` | Optional URL; client renders colored initials fallback |
| `bio` | `String` | Default `"Hey there! I am using ClumpChat."`, max 160 chars |
| `isOnline` | `Boolean` | Default `false`, updated on connect/disconnect/logout |
| `lastSeen` | `Date` | Default `Date.now`, updated on disconnect/logout |
| `createdAt` / `updatedAt` | `Date` | Auto-managed via Mongoose `timestamps: true` |

### 4.2 `Conversation` Schema (`backend/src/models/Conversation.js`)
Supports both 1-to-1 and group chats cleanly in one collection:
| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `participants` | `[ObjectId]` | References `User`, indexed with `updatedAt: -1` |
| `isGroup` | `Boolean` | `false` for 1-to-1 direct chats, `true` for groups |
| `groupName` | `String` | Trimmed, max 80 chars |
| `groupDescription` | `String` | Trimmed, max 200 chars |
| `groupAdmin` | `ObjectId` | Reference to `User` (transfers automatically if admin leaves) |
| `groupAvatar` | `String` | Optional group avatar URL |
| `lastMessage` | `ObjectId` | Reference to latest `Message` for fast sidebar rendering |
| `unreadCounts` | `Map<String, Number>` | Per-user unread message count keyed by `userId` |

### 4.3 `Message` Schema (`backend/src/models/Message.js`)
| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `conversationId` | `ObjectId` | Required, ref `Conversation`, indexed with `createdAt: 1` |
| `sender` | `ObjectId` | Required, ref `User` |
| `receiver` | `ObjectId` | Ref `User` (`null` for group chats) |
| `text` | `String` | Trimmed, max 4000 chars |
| `messageType` | `String` | Enum: `text`, `image`, `file`, `system` |
| `fileUrl` / `fileName` / `fileSize` / `fileMimeType` | `String` / `Number` | Metadata for uploaded attachments |
| `status` | `String` | Enum: `sent`, `delivered`, `read` |
| `deliveredTo` | `[{ user, at }]` | Per-recipient delivery receipt array |
| `readBy` | `[{ user, at }]` | Per-recipient read receipt array |
| `deleted` / `deletedAt` | `Boolean` / `Date` | Soft-delete state synced to all participants |

---

## 5. Authentication & Security Implementation

1. **Password Hashing**: `User` schema pre-save hook checks `this.isModified("password")`, generates a salt with cost factor `10`, and hashes the plaintext password with `bcryptjs`. Password fields use `select: false` and are also stripped inside `toJSON` / `toObject` transforms so hashes are never returned in API responses.
2. **JWT Generation & Verification**: `generateToken.js` signs payloads containing `{ id: userId }` with `JWT_SECRET` and configurable expiration (`JWT_EXPIRES_IN`, default `7d`).
3. **REST Protection**: `authMiddleware.js` validates `Authorization: Bearer <token>`, checks user existence in MongoDB, and returns clean `401` responses for missing, malformed, or expired tokens.
4. **Socket.IO Authentication**: `io.use(...)` authenticates every incoming WebSocket handshake via `socket.handshake.auth.token` before granting connection or joining rooms.
5. **Client Session Handling**: Axios automatically attaches the JWT token to outgoing requests and listens for `401` responses (excluding login/register) to clear stale sessions cleanly and return to the login screen.
6. **HTTP & Upload Hardening**:
   - `helmet` sets secure HTTP headers (configured with `crossOriginResourcePolicy: "cross-origin"` so uploaded images load seamlessly across origins).
   - `cors` restricts origins via `CLIENT_URL` in production.
   - `escapeRegex` sanitizes user search strings to prevent ReDoS / regex injection.
   - `uploadMiddleware.js` enforces both a MIME-type and file-extension allowlist, randomizes saved filenames with `crypto.randomUUID()`, and enforces a configurable `MAX_FILE_SIZE_MB` limit (default 10 MB).

---

## 6. REST API Reference

Base URL: `http://localhost:5000/api`

### Health
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | API status, service name, and online user count |

### Authentication (`/api/auth`)
| Method | Endpoint | Auth | Body / Params | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | `{ name, email, password }` | Register user, hash password, return JWT + user |
| `POST` | `/auth/login` | Public | `{ email, password }` | Verify credentials, return JWT + user |
| `POST` | `/auth/logout` | JWT | — | Mark user offline, update `lastSeen`, broadcast status |
| `GET` | `/auth/me` | JWT | — | Verify session and return current user profile |
| `PUT` | `/auth/profile` | JWT | `{ name?, bio?, avatar? }` | Update own profile and emit `user:updated` |

### Users (`/api/users`)
| Method | Endpoint | Auth | Query / Params | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/users` | JWT | `?search=<term>` | List all other registered users (filtered by name/email) with live online status |
| `GET` | `/users/:id` | JWT | `:id` (Mongo ObjectId) | Get public profile information for a specific user |

### Conversations & Group Chats (`/api/chats`)
| Method | Endpoint | Auth | Body / Params | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/chats` | JWT | — | Fetch all 1-to-1 and group conversations sorted by latest activity with `unreadCount` |
| `POST` | `/chats/direct` | JWT | `{ recipientId }` | Find or create a 1-to-1 conversation |
| `POST` | `/chats/group` | JWT | `{ groupName, groupDescription?, memberIds[] }` | Create a group chat (min. 2 other members) |
| `PUT` | `/chats/group/:conversationId` | JWT (Admin) | `{ groupName?, groupDescription? }` | Update group name/description |
| `POST` | `/chats/group/:conversationId/members` | JWT (Admin) | `{ memberId }` | Add a user to the group chat |
| `DELETE` | `/chats/group/:conversationId/members/:memberId` | JWT | — | Remove member (admin) or leave group (self) |

### Messages (`/api/messages`)
| Method | Endpoint | Auth | Body / Query / Params | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/messages/:conversationId` | JWT | `?limit=100&before=<ISO>` | Fetch chronological chat history for a conversation |
| `POST` | `/messages` | JWT | JSON or `multipart/form-data` (`conversationId`, `text?`, `file?`) | Send text or image/file message |
| `POST` | `/messages/:conversationId/read` | JWT | — | Mark all unread messages in conversation as read |
| `DELETE` | `/messages/:messageId` | JWT (Sender) | — | Soft-delete own message & broadcast update |

---

## 7. Socket.IO Real-Time Protocol

Each authenticated socket automatically joins its personal room `user:<userId>` so new messages, unread counts, and group invites arrive even when the recipient is viewing a different chat.

### Client → Server Events
| Event | Payload | Description |
| --- | --- | --- |
| `conversation:join` | `{ conversationId }` | Join a conversation room |
| `conversation:leave` | `{ conversationId }` | Leave a conversation room |
| `message:send` | `{ conversationId, text }` + ack | Persist text message, update unread counts, emit `message:new` |
| `typing:start` | `{ conversationId }` | Broadcast typing indicator to other participants |
| `typing:stop` | `{ conversationId }` | Clear typing indicator for other participants |
| `messages:read` | `{ conversationId }` | Persist read receipts, reset unread counter, broadcast `messages:read` |

### Server → Client Events
| Event | Payload | Description |
| --- | --- | --- |
| `users:online` | `{ userIds[] }` | Snapshot of all online user IDs sent on connect |
| `user:status` | `{ userId, isOnline, lastSeen }` | Real-time online/offline presence transitions |
| `user:updated` | `{ user }` | Propagates profile name/bio edits to active clients |
| `message:new` | `{ message, conversation }` | Delivers new text, media, or system message in real time |
| `message:deleted` | `{ messageId, conversationId, message }` | Updates soft-deleted message across participants |
| `messages:delivered` | `{ conversationId, recipientId, messageIds[] }` | Upgrades single ticks to double grey ticks |
| `messages:read` | `{ conversationId, readerId, messageIds[], readAt }` | Upgrades ticks to double blue ticks |
| `conversation:new` | `{ conversation }` | Adds a newly created group chat to participants' sidebars |
| `conversation:updated` | `{ conversation }` | Updates sidebar order, last message preview, and unread badge |
| `conversation:removed` | `{ conversationId }` | Removes a group from sidebar after leaving or being removed |
| `typing:start` / `typing:stop` | `{ conversationId, userId, userName? }` | Drives live typing indicator in header, bubble & sidebar preview |

---

## 8. Frontend Architecture & UI/UX

- **State Management**: Clean React Context architecture split by responsibility (`ThemeContext`, `AuthContext`, `SocketContext`).
- **WhatsApp-Inspired Visual System**: CSS custom properties (`index.css`) power both **Dark** (default) and **Light** modes with emerald-teal accents (`#00a884` / `#008069`), blue read ticks (`#53bdeb`), subtle dotted chat canvas wallpaper, and Inter typography.
- **Responsive Layout**:
  - Desktop (`>720px`): Fixed-width sidebar (`360px` / `310px`) + flexible chat pane.
  - Mobile (`<=720px`): Full-screen sidebar sliding smoothly into the chat window with a dedicated back arrow button.
- **Auto-Scroll Intelligence**: Automatically scrolls to the newest message when opening a conversation or when near the bottom; if the user has scrolled up to read history, a floating chevron button lets them jump back down without interrupting reading.
- **Message Grouping**: Consecutive group messages from the same sender avoid repeated sender labels, and messages are segmented by `Today` / `Yesterday` / formatted date pills.

---

## 9. Bonus Features Implemented

1. **Group Chat**: Create groups with custom name, description, and member multi-select (`GroupModal.jsx`). Admins can edit group info, add new users, and remove members. Any member can leave a group; if the admin leaves, ownership transfers automatically. System events (`X created group...`, `X added Y`, `X left`) appear as centered pills.
2. **Image & File Sharing**: Paperclip picker supports images, PDF, Office docs, TXT/CSV, ZIP, and audio/video up to 10 MB. Images show an inline composer preview before sending, render inline inside chat bubbles, and open in a full-resolution lightbox with download button. Non-image files render as clean download cards showing filename and formatted size.
3. **Message Deletion**: Hovering (or tapping on mobile) any outgoing message reveals a delete icon. Deleting triggers a soft delete in MongoDB (`deleted: true`, clearing text/file fields) and replaces the bubble in real time with *"This message was deleted"* for all participants.
4. **Emoji Support**: Zero-dependency categorized emoji picker (`EmojiPicker.jsx`) with **Smileys**, **Hands & People**, and **Life & Work** tabs, click-outside & Escape close behavior, and instant insertion into the message box.
5. **Unread Message Counter**: Maintained accurately on the server in `Conversation.unreadCounts`. Incremented for every offline or background recipient on message creation, displayed as circular badges on individual chat rows and the **Chats** tab, reflected in the browser tab title (`(N) ClumpChat`), and reset automatically when opening or reading the chat.

---

## 10. Error Handling & Input Validation

- **Request Validation**: Every route validates params and bodies with `express-validator` (ObjectId checks, email format & normalization, password min length, group minimum member count, message length cap).
- **Centralized Error Middleware**: Normalizes Mongoose `CastError` (`400`), duplicate key `11000` (`409`), `ValidationError` (`400`), Multer `LIMIT_FILE_SIZE` (`400`), and JWT errors (`401`) into uniform JSON responses (`{ message, errors? }`).
- **Client Feedback**: Forms display inline validation alerts; failed actions display dismissible composer error bars or transient toast notifications.

---

## 11. Setup, Configuration & Running Locally

### Prerequisites
- Node.js 18+ (developed and tested on Node `v24.13.0`)
- MongoDB 6+/8+ running locally or a MongoDB Atlas URI

### Environment Variables
**Backend (`backend/.env`):**
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/clumpchat
JWT_SECRET=<your-strong-random-secret>
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
MAX_FILE_SIZE_MB=10
```

**Frontend (`frontend/.env`):**
```env
VITE_API_URL=
VITE_SOCKET_URL=
```
*(Leave empty in local dev to use the Vite proxy in `frontend/vite.config.js`; set to your deployed backend URL in production.)*

### Commands
```bash
# Install dependencies for both backend and frontend
npm run install:all

# Optional: seed 4 demo users, 1 direct chat, and 1 group chat
npm run seed

# Start backend server (http://localhost:5000)
npm run dev:backend

# Start frontend dev server (http://localhost:5173)
npm run dev:frontend

# Production build for frontend
npm run build:frontend
```

---

# Part II — Sources & References

All APIs, architectural patterns, protocols, and libraries used in ClumpChat are grounded in the following official documentation and open standards:

## 1. Core Frameworks & Runtime Documentation
- **React Official Documentation** — Hooks (`useState`, `useEffect`, `useRef`, `useMemo`, `useCallback`), Context API, and StrictMode:  
  https://react.dev/reference/react
- **Vite Official Documentation** — Project bundling, environment variables (`import.meta.env`), and dev server proxy configuration (`server.proxy` with WebSocket support):  
  https://vite.dev/guide/ and https://vite.dev/config/server-options.html#server-proxy
- **Node.js Documentation** — Built-in `http`, `path`, `fs`, and `crypto` modules, plus `--watch` mode:  
  https://nodejs.org/docs/latest/api/
- **Express.js 4.x Documentation** — Routing, middleware pipelines, error-handling middleware, and `express.static`:  
  https://expressjs.com/en/4x/api.html

## 2. Database & ODM Documentation
- **MongoDB Manual** — Data modeling, indexing, document updates, and local/Atlas connection URIs:  
  https://www.mongodb.com/docs/manual/
- **Mongoose 8.x Documentation** — Schemas, `Map` types, `populate()`, `bulkWrite()`, pre-save middleware hooks, `select: false`, `toJSON` transforms, and indexes:  
  https://mongoosejs.com/docs/guide.html

## 3. Real-Time Communication
- **Socket.IO Server Documentation (v4)** — Attaching to an HTTP server, middleware authentication (`io.use`), rooms (`socket.join`, `io.to`), acknowledgements, and disconnect handling:  
  https://socket.io/docs/v4/server-api/
- **Socket.IO Client Documentation (v4)** — Connection options (`auth`, `transports`, `reconnection`), event listeners, and React integration lifecycle:  
  https://socket.io/docs/v4/client-api/

## 4. Authentication, Cryptography & Security Standards
- **RFC 7519 — JSON Web Token (JWT)** — Standard specification for compact, URL-safe signed claims tokens:  
  https://datatracker.ietf.org/doc/html/rfc7519
- **node-jsonwebtoken (`jsonwebtoken`)** — `jwt.sign`, `jwt.verify`, and expiration/error semantics:  
  https://github.com/auth0/node-jsonwebtoken
- **bcryptjs** — Pure-JavaScript bcrypt adaptive password hashing (`genSalt`, `hash`, `compare`):  
  https://github.com/dcodeIO/bcrypt.js
- **Helmet** — Security-focused HTTP response headers middleware for Express:  
  https://helmetjs.github.io/
- **MDN Web Docs — CORS** — Cross-Origin Resource Sharing policy and credentialed requests:  
  https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS

## 5. Middleware, HTTP Client, Validation & Tooling
- **Multer** — Handling `multipart/form-data` file uploads, `diskStorage`, `fileFilter`, and size limits:  
  https://github.com/expressjs/multer
- **express-validator** — Declarative validation chains, email normalization, MongoId validation, and `validationResult`:  
  https://express-validator.github.io/docs/
- **Axios** — Request/response interceptors, `FormData` uploads, and error handling:  
  https://axios-http.com/docs/intro
- **dotenv** — Loading environment variables from `.env` files:  
  https://github.com/motdotla/dotenv
- **cors (Express middleware)** — Configurable CORS origin callbacks:  
  https://github.com/expressjs/cors
- **morgan** — HTTP request logger middleware for Node.js:  
  https://github.com/expressjs/morgan

## 6. UI Design, Accessibility & Web Platform References
- **Lucide React Icons** — Lightweight SVG icon components:  
  https://lucide.dev/guide/packages/lucide-react
- **Google Fonts — Inter** — Clean UI typeface:  
  https://fonts.google.com/specimen/Inter
- **MDN Web Docs — CSS Custom Properties & Responsive Media Queries** — Theming tokens (`data-theme`) and mobile-first responsive layouts:  
  https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties
- **MDN Web Docs — Web APIs (`URL.createObjectURL`, `localStorage`, `scrollIntoView`, `FormData`)**:  
  https://developer.mozilla.org/en-US/docs/Web/API
