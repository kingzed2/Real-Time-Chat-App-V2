import express from "express";
import "dotenv/config";
import cookieParser from "cookie-parser";
import cors from "cors";
import http from "http";
import { Server as IOServer } from "socket.io";
import authRoutes from "./routes/auth.route.js";
import userRoutes from "./routes/user.router.js";
import chatRoutes from "./routes/chat.route.js";
import groupRoutes from "./routes/group.route.js";
import { connectDB } from "./lib/db.js";

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
})); 

app.use(express.json());
app.use(cookieParser());
 
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/groups", groupRoutes);


app.get("/", (req, res) => {
  res.status(200).json({ status: "ok", time: new Date().toISOString() });
});

const server = http.createServer(app);


const io = new IOServer(server, {
  cors: { origin: "http://localhost:5173", credentials: true },
});

// Bản đồ userId -> tập các socketId (hỗ trợ nhiều tab cùng user)
const onlineUsers = new Map();

io.on("connection", (socket) => {
  console.debug("Socket connected:", socket.id);
  socket.on("identify", (userId) => {
    if (!userId) return;
    const set = onlineUsers.get(userId) || new Set();
    set.add(socket.id);
    onlineUsers.set(userId, set);
    console.debug(`Socket ${socket.id} identified as user ${userId}`);
   
    socket.userId = userId;
  });

  socket.on("disconnect", () => {
    console.debug("Socket disconnected:", socket.id, "userId:", socket.userId);
    const { userId } = socket;
    if (!userId) return;
    const set = onlineUsers.get(userId);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) onlineUsers.delete(userId);
      else onlineUsers.set(userId, set);
    }
  });

  
  socket.on("join-group", ({ groupId }) => {
    try {
      if (!groupId) return;
      const room = `group:${groupId}`;
      socket.join(room);
      console.debug(`Socket ${socket.id} joined room ${room}`);
    
      socket.to(room).emit("group-member-joined", { groupId, userId: socket.userId });
    } catch (e) {
      console.error("join-group error:", e);
    }
  });

  socket.on("leave-group", ({ groupId }) => {
    try {
      if (!groupId) return;
      const room = `group:${groupId}`;
      socket.leave(room);
      console.debug(`Socket ${socket.id} left room ${room}`);
      socket.to(room).emit("group-member-left", { groupId, userId: socket.userId });
    } catch (e) {
      console.error("leave-group error:", e);
    }
  });

  socket.on("group-message", (payload) => {
    try {
      const { groupId, message } = payload || {};
      if (!groupId || !message) return;
      const room = `group:${groupId}`;
   
      const msg = { ...message, sender: socket.userId, sentAt: new Date().toISOString() };
      io.to(room).emit("group-message", { groupId, message: msg });
    } catch (e) {
      console.error("group-message error:", e);
    }
  });


  socket.on("group-call-start", (payload) => {
    try {
      const { groupId, meta } = payload || {};
      if (!groupId) return;
      const room = `group:${groupId}`;
      io.to(room).emit("group-call-start", { groupId, meta, from: socket.userId });
    } catch (e) {
      console.error("group-call-start error:", e);
    }
  });

  socket.on("group-call-end", (payload) => {
    try {
      const { groupId, reason } = payload || {};
      if (!groupId) return;
      const room = `group:${groupId}`;
      io.to(room).emit("group-call-end", { groupId, reason, from: socket.userId });
    } catch (e) {
      console.error("group-call-end error:", e);
    }
  });


  socket.on("group-call-signal", (payload) => {
    try {
      const { groupId, to, signal } = payload || {};
      if (!groupId || !to || !signal) return;
      const room = `group:${groupId}`;
     
      const online = onlineUsers.get(String(to));
      if (online) {
        online.forEach((sockId) => {
          io.to(sockId).emit("group-call-signal", { from: socket.userId, signal, groupId });
        });
      } else {
      
        io.to(room).emit("group-call-signal", { from: socket.userId, signal, groupId });
      }
    } catch (e) {
      console.error("group-call-signal error:", e);
    }
  });
});


app.set("io", io);
app.set("onlineUsers", onlineUsers);


connectDB().catch((err) => {
  console.error("Failed to connect to DB:", err && err.message ? err.message : err);
});


const HOST = process.env.HOST || "127.0.0.1";
server.listen(PORT, HOST, () => {
  console.log(`Server is running on ${HOST}:${PORT}`);
  console.debug(`Backend URL: http://${HOST}:${PORT}`);
  console.debug(`CORS origin configured: http://localhost:5173`);
});


process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});
