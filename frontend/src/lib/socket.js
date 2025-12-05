import { io } from "socket.io-client";

let socket = null;

export function initSocket(userId) {
  if (socket) return socket;

  // Cho phép cấu hình URL backend qua biến môi trường Vite, nếu không có thì mặc định về localhost:5001
  const backendUrl = import.meta.env.VITE_BACKEND_URL || "http://localhost:5001";
  console.log("Initializing socket, backendUrl=", backendUrl);

  socket = io(backendUrl, {
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnectionAttempts: 5,
  });

  socket.on("connect", () => {
    if (userId) socket.emit("identify", userId);
  });

  socket.on("connect_error", (err) => {
    // Ghi log gỡ lỗi hữu ích khi kết nối bị từ chối
    console.warn("Socket connect_error:", err && err.message ? err.message : err);
  });

  socket.on("reconnect_attempt", (attempt) => {
    console.log(`Socket reconnect attempt ${attempt}`);
  });

  socket.on("reconnect_failed", () => {
    console.warn("Socket reconnect failed");
  });

  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
