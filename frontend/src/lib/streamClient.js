import { StreamChat } from "stream-chat";
import toast from "react-hot-toast";


function showBrowserNotification(title, body, icon) {
  try {
    if (typeof window === "undefined") return;
    if (window.Notification && Notification.permission === "granted") {
      new Notification(title, { body, icon });
    }
  } catch (e) {

  }
}

const STREAM_API_KEY = import.meta.env.VITE_STREAM_API_KEY;

let clientInstance = null;

export function getClient() {
  if (!clientInstance) {
    clientInstance = StreamChat.getInstance(STREAM_API_KEY);
  }
  return clientInstance;
}

export async function ensureConnected(user, token) {
  if (!user || !token) throw new Error("Missing user or token for Stream connect");

  const client = getClient();


  if (client.userID && client.userID !== String(user.id || user._id)) {
    try {
      await client.disconnectUser();
    } catch (e) {
      console.warn("Error disconnecting previous Stream user:", e);
    }
  }

  if (client.userID === String(user.id || user._id)) {
    return client;
  }

  await client.connectUser(
    {
      id: String(user.id || user._id),
      name: user.fullName || user.name || user.email,
      image: user.profilePic || user.image || null,
    },
    token
  );

  console.debug("streamClient: connected user", { userID: client.userID });

  
  try {
    if (!client._hasMessageListener) {
      console.debug("streamClient: registering message.new listener");
      client.on("message.new", (event) => {
        try {
          console.debug("streamClient: message.new event", event && { channel: event.channel, message: event.message });
          const msg = event.message;
          
          if (!msg) return;
          const fromId = msg.user?.id || msg.user?.user_id || msg.user?._id;
          
          console.debug("streamClient: incoming message from", fromId, "currentUserID", client.userID);
          if (String(fromId) === String(client.userID)) return;

          const sender = msg.user?.name || msg.user?.fullName || msg.user?.id || "Someone";
          const text = (msg.text || "").slice(0, 120);

       
          toast.success(`${sender}: ${text || "Sent a message"}`, { duration: 4000 });

         
          showBrowserNotification(`New message from ${sender}`, text || "You have a new message", msg.user?.image || undefined);
        } catch (e) {
          console.error("streamClient: error handling message.new", e);
        }
      });
      client._hasMessageListener = true;
    }
  } catch (e) {
    console.error("streamClient: đăng ký listener message.new thất bại", e);
  }

  return client;
}

export async function safeDisconnect() {
  try {
    if (clientInstance) {
      await clientInstance.disconnectUser();
      clientInstance = null;
    }
  } catch (e) {
    console.warn("Lỗi khi ngắt kết nối an toàn:", e);
  }
}

export default { getClient, ensureConnected, safeDisconnect };
