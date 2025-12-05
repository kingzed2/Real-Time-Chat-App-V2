import { useEffect, useState } from "react";
import { getStreamToken } from "../lib/api";
import streamClient from "../lib/streamClient";
import useAuthUser from "../hooks/useAuthUser";
import { useNavigate } from "react-router";

// streamClient dạng đơn thể xử lý khoá API nội bộ

export default function ConversationsList() {
  const { authUser } = useAuthUser();
  const [client, setClient] = useState(null);
  const [channels, setChannels] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;
    let chatClient = null;

    const init = async () => {
      if (!authUser) return;
      try {
        const tokenRes = await getStreamToken();
        if (!tokenRes?.token) return;

        
        const client = await streamClient.ensureConnected(authUser, tokenRes.token);
        chatClient = client;

        
        const chanIterator = client.queryChannels({ members: { $in: [authUser._id] } }, { last_message_at: -1 }, { limit: 50 });

        if (!isMounted) return;
        const fetched = await chanIterator;

        // ánh xạ thành các object đơn giản để hiển thị UI
        const mapped = fetched
            .map((c) => ({
            id: c.id,
            channel: c,
            members: Object.keys(c.state.members || {}).filter((m) => m !== authUser._id),
            lastMessage:
              (c.state.messages && c.state.messages.length > 0 && c.state.messages[c.state.messages.length - 1]) || null,
          }))
          // lọc bỏ các kênh đã bị ẩn cho người dùng hiện tại (ẩn chỉ ẩn cuộc trò chuyện, không xoá tin nhắn)
          .filter((item) => {
            try {
              const currentMember = item.channel?.state?.members?.[String(authUser._id)];
              return !(currentMember && currentMember.hidden);
            } catch (e) {
              return true;
            }
          });

        setChannels(mapped);
  
        setClient(streamClient.getClient());

        // lắng nghe tin nhắn mới để sắp xếp lại, và phản ứng với ẩn/cập nhật kênh để UI đồng bộ
        const clientInst = streamClient.getClient();
        const onMessageNew = (event) => {
          const chId = event.channel.id;
          setChannels((prev) => {
            const idx = prev.findIndex((p) => p.id === chId);
            let newArr = [...prev];
            if (idx !== -1) {
       
              const item = { ...newArr[idx], lastMessage: event.message };
              newArr.splice(idx, 1);
              newArr.unshift(item);
            } else {
            
              newArr.unshift({ id: chId, channel: event.channel, members: Object.keys(event.channel.state.members || {}).filter((m) => m !== authUser._id), lastMessage: event.message });
            }
            return newArr;
          });
        };

        const onChannelHidden = (event) => {
          const chId = event.channel?.id || event.cid;
          if (!chId) return;
          setChannels((prev) => prev.filter((p) => p.id !== chId));
        };

        const onChannelUpdated = (event) => {
          const ch = event.channel;
          if (!ch) return;
          const chId = ch.id;
          setChannels((prev) => {
          
            try {
              const currentMember = ch.state?.members?.[String(authUser._id)];
              if (currentMember && currentMember.hidden) {
                return prev.filter((p) => p.id !== chId);
              }
            } catch (e) {}
           
            const idx = prev.findIndex((p) => p.id === chId);
            if (idx === -1) {
              return prev;
            }
            const newArr = [...prev];
            newArr[idx] = {
              id: chId,
              channel: ch,
              members: Object.keys(ch.state.members || {}).filter((m) => m !== authUser._id),
              lastMessage: (ch.state.messages && ch.state.messages.length > 0 && ch.state.messages[ch.state.messages.length - 1]) || null,
            };
            return newArr;
          });
        };

        clientInst.on("message.new", onMessageNew);
        clientInst.on("channel.hidden", onChannelHidden);
        clientInst.on("channel.updated", onChannelUpdated);
        clientInst.on("channel.visible", onChannelUpdated);
      } catch (error) {
        console.warn("ConversationsList init error:", error);
      }
     
    };

    init();

    return () => {
      isMounted = false;
      try {
        const clientInst = streamClient.getClient();
        clientInst.off && clientInst.off("message.new");
        clientInst.off && clientInst.off("channel.hidden");
        clientInst.off && clientInst.off("channel.updated");
        clientInst.off && clientInst.off("channel.visible");
      } catch (e) {}
     
    };
  }, [authUser]);

  if (!authUser) return null;

  const currentUserId = client?.userID || authUser._id;

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">Conversations</h3>
      <div className="space-y-2">
        {channels.length === 0 && <p className="text-sm opacity-70">No conversations yet</p>}
        {channels.map((c) => {
          const otherId = c.members[0] || "";
          const memberObj = c.channel?.state?.members ? c.channel.state.members[otherId] : null;
          const userObj = memberObj ? memberObj.user : null;
          const displayName = userObj?.name || userObj?.fullName || otherId;
          const avatar = userObj?.image || userObj?.profilePic || null;
          const preview = c.lastMessage ? c.lastMessage.text || "(attachment)" : "No messages";

          return (
            <div
              key={c.id}
              className="p-3 bg-base-200 rounded-md cursor-pointer hover:bg-base-300"
              onClick={async () => {
                try {
                 
                  if (c.channel && typeof c.channel.markRead === "function") {
                    await c.channel.markRead();
                  }
                } catch (e) {
                  console.debug("markRead failed:", e);
                }
                navigate(`/chat/${otherId}`);
              }}
            >
              <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        {avatar ? (
                          <img src={avatar} alt={displayName} className="w-8 h-8 rounded-full" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-base-300" />
                        )}
                        {/* badge chưa đọc cho cuộc trò chuyện này (cho người dùng hiện tại) */}
                        {(() => {
                          try {
                            const unread = c.channel?.state?.members?.[currentUserId]?.unread_count || 0;
                            if (unread > 0) {
                              return (
                                <span className="absolute -top-1 -right-1 bg-red-600 text-white text-xs font-semibold rounded-full h-5 w-5 flex items-center justify-center">
                                  {unread > 9 ? "9+" : unread}
                                </span>
                              );
                            }
                          } catch (e) {
                            return null;
                          }
                          return null;
                        })()}
                      </div>
                      <div className="font-medium">{displayName}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-xs opacity-60">{c.lastMessage ? new Date(c.lastMessage.created_at).toLocaleTimeString() : ""}</div>
                        {(() => {
                      try {
                        const unread = c.channel?.state?.members?.[currentUserId]?.unread_count || 0;
                        if (unread > 0) {
                          return (
                            <span className="bg-red-600 text-white text-xs font-semibold rounded-full h-5 min-w-[20px] px-1 flex items-center justify-center">
                              {unread > 9 ? "9+" : unread}
                            </span>
                          );
                        }
                      } catch (e) {
                        return null;
                      }
                      return null;
                    })()}
                    </div>
                  </div>
              <div className="text-sm opacity-70 truncate">{preview}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
