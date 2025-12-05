import { useEffect, useState } from "react";
import { useParams } from "react-router";
import useAuthUser from "../hooks/useAuthUser";
import { useQuery } from "@tanstack/react-query";
import { getStreamToken, getGroup, getRecommendedUsers, searchUsers, updateGroupMembers, updateGroupDetails, leaveGroup, transferGroupOwnership, deleteGroup } from "../lib/api";
import { getSocket } from "../lib/socket";

import {
  Channel,
  ChannelHeader,
  Chat,
  MessageInput,
  MessageList,
  Thread,
  Window,
} from "stream-chat-react";
import streamClient from "../lib/streamClient";
import toast from "react-hot-toast";
import ChatLoader from "../components/ChatLoader";
import CallButton from "../components/CallButton";
import AvatarPreview from "../components/AvatarPreview";

const STREAM_API_KEY = import.meta.env.VITE_STREAM_API_KEY;

const GroupChatPage = () => {
  const { channelId } = useParams();
  const { authUser } = useAuthUser();

  const [chatClient, setChatClient] = useState(null);
  const [channel, setChannel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [groupInfo, setGroupInfo] = useState(null);
  const [editName, setEditName] = useState("");
  const [selectedAvatarFile, setSelectedAvatarFile] = useState(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [newMemberInput, setNewMemberInput] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    if (groupInfo) {
      setEditName(groupInfo.name || "");
    }
  }, [groupInfo]);

  const { data: tokenData } = useQuery({
    queryKey: ["streamToken"],
    queryFn: getStreamToken,
    enabled: !!authUser,
  });

  useEffect(() => {
    let isMounted = true;
    let localClient = null;

    const initChat = async () => {
      if (!tokenData?.token || !authUser) {
        console.warn("Chat init skipped - missing tokenData or authUser", { tokenData, authUser });
        return;
      }

      try {
        console.debug("group chat tokenData:", tokenData);
        console.debug("group chat authUser:", authUser);

        const client = await streamClient.ensureConnected(authUser, tokenData?.token);
        localClient = client;

        const currChannel = client.channel("messaging", channelId);

        try {
          await currChannel.watch();
        } catch (watchErr) {
          console.warn("Channel watch failed, attempting to ensure channel via backend:", watchErr);
         
          try {
            await fetch(`${import.meta.env.VITE_BACKEND_URL?.replace(/\/$/, "") || ""}/api/groups/${channelId}/ensure-channel`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
            });
        
            await currChannel.watch();
          } catch (ensureErr) {
            console.error("Failed to ensure channel:", ensureErr);
            throw ensureErr;
          }
        }

       
        try {
          const res = await getGroup(channelId);
          if (isMounted) setGroupInfo(res?.group || null);
        } catch (e) {
          console.debug("Could not fetch group details:", e);
        }

        if (isMounted) {
          setChatClient(client);
          setChannel(currChannel);
        }

     
        try {
          const socket = getSocket();
          if (socket) {
            socket.emit("join-group", { groupId: channelId });

            socket.on("group-call-start", (payload) => {
              if (payload?.groupId === channelId) {
                import("react-hot-toast").then((t) => t.default.success("Group call started"));
              }
            });

            socket.on("group-message", (payload) => {
              if (payload?.groupId === channelId) {
                console.debug("socket group-message received:", payload);
              }
            });

            socket.on("group-updated", async (payload) => {
              try {
                if (payload?.groupId === channelId) {
              
                  try {
                    const fresh = await getGroup(channelId);
                    if (fresh?.group) setGroupInfo(fresh.group);
                
                    try {
                      if (channel && channel.watch) await channel.watch();
                    } catch (e) {
                      console.debug('Failed to refresh Stream channel after group-updated:', e);
                    }
                  } catch (e) {
                  
                    if (payload.group) setGroupInfo(payload.group);
                    try {
                      if (channel && channel.watch) await channel.watch();
                    } catch (ee) {}
                  }
                }
              } catch (e) {
                console.error("group-updated handler error:", e);
              }
            });

            socket.on("group-members-updated", async (payload) => {
              try {
                if (payload?.groupId === channelId) {
                  try {
                    const fresh = await getGroup(channelId);
                    if (fresh?.group) setGroupInfo(fresh.group);
                    try {
                      if (channel && channel.watch) await channel.watch();
                    } catch (e) {
                      console.debug('Failed to refresh Stream channel after members update:', e);
                    }
                  } catch (e) {
                    if (payload.group) setGroupInfo(payload.group);
                    try {
                      if (channel && channel.watch) await channel.watch();
                    } catch (ee) {}
                  }
                }
              } catch (e) {
                console.error("group-members-updated handler error:", e);
              }
            });

            socket.on("group-deleted", (payload) => {
              try {
                if (payload?.groupId === channelId) {
                  toast.success("Nhóm đã bị giải tán");
                  window.location.href = "/";
                }
              } catch (e) {
                console.error("group-deleted handler error:", e);
              }
            });

            socket.on("added-to-group", async (payload) => {
              try {
            
                if (!payload) return;
                if (String(payload.groupId) === String(channelId)) {
                  try {
                    const fresh = await getGroup(channelId);
                    if (fresh?.group) setGroupInfo(fresh.group);
                  } catch (e) {
                  
                    if (payload.group) setGroupInfo(payload.group);
                  }
                
                  const by = payload.by ? (payload.by === authUser?._id ? "Bạn" : "Một quản trị viên") : "Bạn";
                  toast.success(`${by} đã thêm bạn vào nhóm`);
                }
              } catch (e) {
                console.error("added-to-group handler error:", e);
              }
            });
          }
        } catch (e) {
          console.debug("Socket join-group failed:", e);
        }
      } catch (error) {
        console.error("Error initializing group chat:", error);
        toast.error("Could not connect to group chat. Please try again.");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    initChat();

      return () => {
      isMounted = false;
      try {
        
        const socket = getSocket();
        if (socket) {
          socket.emit("leave-group", { groupId: channelId });
          socket.off("group-call-start");
          socket.off("group-message");
          socket.off("group-updated");
          socket.off("group-members-updated");
          socket.off("group-deleted");
          socket.off("added-to-group");
        }
      } catch (e) {}
    };
 
  }, [tokenData, authUser, channelId]);

  const handleVideoCall = () => {
    if (!channel) {
      toast.error("Chat channel not ready. Cannot start call.");
      return;
    }

    const callUrl = `${window.location.origin}/call/${channel.id}`;

    channel
      .sendMessage({ text: `I've started a video call. Join me here: ${callUrl}` })
      .then(() => {
        toast.success("Video call link sent successfully!");
      })
      .catch(async (err) => {
        console.error("Failed to send video call message:", err);
        toast.error("Failed to send call link — copied to clipboard");
        try {
          await navigator.clipboard.writeText(callUrl);
        } catch (e) {}
      });
  };

  if (loading || !chatClient || !channel) return <ChatLoader />;

  const isOwner = groupInfo && String(groupInfo.owner) === String(authUser?._id);
  const sidebarClass = `flex-shrink-0 h-full transition-all duration-200 ease-in-out ${sidebarOpen ? "w-72 opacity-100 translate-x-0 pointer-events-auto" : "w-0 opacity-0 -translate-x-4 pointer-events-none"} border-l p-3 overflow-auto`;

  const handleAddMember = async () => {
    if (!newMemberInput) return toast.error("Nhập email hoặc userId để thêm");
    try {
      let resolvedId = null;
    
      if (/^[0-9a-fA-F]{24}$/.test(newMemberInput)) {
        resolvedId = newMemberInput;
      } else {
      
        try {
          const searchRes = await searchUsers(newMemberInput);
          const matches = (searchRes && searchRes.users) || [];
          if (matches.length === 1) resolvedId = matches[0]._id;
          else if (matches.length > 1) {
        
            const exact = matches.find((u) => String(u.email).toLowerCase() === String(newMemberInput).toLowerCase());
            resolvedId = (exact && exact._id) || matches[0]._id;
          }
        } catch (e) {
          console.warn("Could not search users to resolve identifier:", e);
        }
      }

      if (!resolvedId) return toast.error("Không tìm thấy user. Vui lòng nhập đúng email hoặc userId.");

      const res = await updateGroupMembers(channelId, { add: [resolvedId] });
      setGroupInfo(res.group || res?.group);
      setNewMemberInput("");
      toast.success("Đã thêm thành viên");
    } catch (e) {
      console.error(e);
      toast.error("Thêm thành viên thất bại");
    }
  };

  const handleKick = async (memberId) => {
    try {
      const res = await updateGroupMembers(channelId, { remove: [memberId] });
      setGroupInfo(res.group || res?.group);
      toast.success("Đã loại thành viên");
    } catch (e) {
      console.error(e);
      toast.error("Không thể loại thành viên");
    }
  };

  const handleTransfer = async (memberId) => {
    try {
      const res = await transferGroupOwnership(channelId, memberId);
      setGroupInfo(res.group || res?.group);
      toast.success("Đã chuyển quyền trưởng nhóm");
    } catch (e) {
      console.error(e);
      toast.error("Chuyển quyền thất bại");
    }
  };

  const handleSaveDetails = async () => {
    try {
      let avatarUrl = null;
     
      if (selectedAvatarFile) {
        const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
        const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
        if (!cloudName || !uploadPreset) return toast.error("Cloudinary chưa cấu hình. Thiết lập VITE_CLOUDINARY_CLOUD_NAME và VITE_CLOUDINARY_UPLOAD_PRESET.");
        try {
          setIsUploadingAvatar(true);
          const form = new FormData();
          form.append("file", selectedAvatarFile);
          form.append("upload_preset", uploadPreset);
          const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
            method: "POST",
            body: form,
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error?.message || "Upload failed");
          avatarUrl = data.secure_url;
        } catch (err) {
          console.error("Upload error", err);
          return toast.error(err?.message || "Upload thất bại");
        } finally {
          setIsUploadingAvatar(false);
        }
      }

      const payload = {};
      if (editName) payload.name = editName;
      if (avatarUrl) payload.metadata = { ...(groupInfo.metadata || {}), avatar: avatarUrl };
      const res = await updateGroupDetails(channelId, payload);
      setGroupInfo(res.group || res?.group);
      
      try {
        if (channel && channel.watch) await channel.watch();
      } catch (e) {
        console.debug('Failed to refresh Stream channel after saving details:', e);
      }
      toast.success("Cập nhật nhóm thành công");
  
      setSelectedAvatarFile(null);
    } catch (e) {
      console.error(e);
      toast.error("Cập nhật nhóm thất bại");
    }
  };

  const handleUploadAvatarOnly = async () => {
    if (!selectedAvatarFile) return toast.error("Chưa chọn file");
    try {
      const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
      const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
      if (!cloudName || !uploadPreset) return toast.error("Cloudinary chưa cấu hình. Thiết lập VITE_CLOUDINARY_CLOUD_NAME và VITE_CLOUDINARY_UPLOAD_PRESET.");
      setIsUploadingAvatar(true);
      const form = new FormData();
      form.append("file", selectedAvatarFile);
      form.append("upload_preset", uploadPreset);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || "Upload failed");
      const avatarUrl = data.secure_url;
      const payload = { metadata: { ...(groupInfo.metadata || {}), avatar: avatarUrl } };
      const upd = await updateGroupDetails(channelId, payload);
      setGroupInfo(upd.group || upd?.group);
      toast.success("Avatar nhóm đã được cập nhật");
      setSelectedAvatarFile(null);
    } catch (err) {
      console.error("Upload avatar only error", err);
      toast.error(err?.message || "Upload thất bại");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleLeaveOrDisband = async () => {
    try {
      if (isOwner) {
      
        await deleteGroup(channelId);
        toast.success("Đã giải tán nhóm");
        window.location.href = "/";
      } else {
        const res = await leaveGroup(channelId);
        toast.success("Bạn đã rời nhóm");
        window.location.href = "/groups";
      }
    } catch (e) {
      console.error(e);
      toast.error("Thao tác thất bại");
    }
  };

  return (
    <div className="h-[93vh]">
      <Chat client={chatClient}>
          <Channel channel={channel}>
            <div className="w-full relative flex h-full">
              <div className="flex-1">
                <CallButton handleVideoCall={handleVideoCall} />
                <Window>
                  <ChannelHeader />
                  <MessageList />
                  <div className="relative">
                    <MessageInput focus />
                  </div>
                </Window>
              </div>
              {/* removed redundant open-sidebar button to avoid overlap; use single persistent toggle */}

              <div className={`${sidebarClass} group relative`}>
                {/* docked toggle button: hidden by default, appears when hovering the sidebar; vertically centered */}
                <button
                  aria-label="Toggle sidebar"
                  title="Ẩn/Hiện sidebar"
                  onClick={() => setSidebarOpen((s) => !s)}
                  className={`absolute z-40 transition-all duration-150 ease-in-out transform rounded-full p-2 flex items-center justify-center bg-primary text-white shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible`}
                  style={{ left: '-28px', top: '50%', transform: 'translateY(-50%)' }}
                >
                  {sidebarOpen ? (
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                      <path fillRule="evenodd" d="M6.293 9.293a1 1 0 011.414 0L10 11.586l2.293-2.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                      <path d="M10 3a1 1 0 011 1v12a1 1 0 11-2 0V4a1 1 0 011-1z" />
                    </svg>
                  )}
                </button>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-semibold">Members</h4>
                </div>
                <div className="mb-3">
                  <input placeholder="Nhập userId hoặc email" className="input input-sm w-full" value={newMemberInput} onChange={(e) => setNewMemberInput(e.target.value)} />
                  <button className="btn btn-sm btn-primary mt-2 w-full" onClick={handleAddMember}>Thêm thành viên</button>
                </div>
                {groupInfo?.members?.length ? (
                  groupInfo.members.map((m) => (
                    <div key={m._id} className="flex items-center gap-2 p-2 rounded hover:bg-base-200">
                      <AvatarPreview user={m}>
                        <div className="w-8 h-8 rounded-full overflow-hidden">
                          <img src={m.profilePic} alt="" className="w-8 h-8 rounded-full object-cover" />
                        </div>
                      </AvatarPreview>
                      <div className="flex-1">
                        <div className="text-sm font-medium">{m.fullName || m.email}</div>
                        <div className="text-xs text-muted">{String(m._id) === String(groupInfo.owner) ? "Trưởng nhóm" : "Thành viên"}</div>
                      </div>
                      {isOwner && String(m._id) !== String(groupInfo.owner) && (
                        <div className="flex items-center gap-2">
                          <button className="btn btn-xs btn-warning" onClick={() => handleKick(m._id)}>Kick</button>
                          <button className="btn btn-xs btn-outline" onClick={() => handleTransfer(m._id)}>Nhường quyền</button>
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-muted">No members info</div>
                )}

                <div className="mt-4">
                  <h5 className="font-semibold">Cài đặt nhóm</h5>
                  <label className="label mt-2">Tên nhóm</label>
                  <input className="input input-sm w-full" value={editName} placeholder={groupInfo?.name || ""} onChange={(e) => setEditName(e.target.value)} />
                  <label className="label mt-2">Avatar nhóm (upload)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files && e.target.files[0];
                        setSelectedAvatarFile(f || null);
                      }}
                      className="file-input file-input-sm flex-1"
                    />
                    {selectedAvatarFile && isOwner && (
                      <button className="btn btn-sm btn-primary" onClick={handleUploadAvatarOnly} disabled={isUploadingAvatar}>
                        {isUploadingAvatar ? "Đang tải..." : "Lưu ảnh"}
                      </button>
                    )}
                    {selectedAvatarFile && (
                      <button className="btn btn-sm btn-ghost" onClick={() => setSelectedAvatarFile(null)}>Hủy</button>
                    )}
                  </div>
                  {selectedAvatarFile && (
                    <div className="text-sm mb-2">Chọn file: {selectedAvatarFile.name}</div>
                  )}
                  {isOwner ? (
                    <>
                      <button className="btn btn-sm btn-primary mt-2 w-full" onClick={handleSaveDetails} disabled={isUploadingAvatar}>{isUploadingAvatar ? "Đang lưu..." : "Lưu thay đổi"}</button>
                      <button className="btn btn-sm btn-error mt-2 w-full" onClick={handleLeaveOrDisband}>Giải tán nhóm</button>
                    </>
                  ) : (
                    <button className="btn btn-sm btn-ghost mt-2 w-full" onClick={handleLeaveOrDisband}>Rời nhóm</button>
                  )}
                </div>
              </div>
              {/* external toggle removed — using the sidebar-hover toggle instead */}
              {/* Peek strip: a thin hover area at the right edge so users can reveal the toggle when sidebar is closed */}
              <div
                className="absolute z-30 top-0 h-full"
                style={{ right: sidebarOpen ? '288px' : '0px', width: sidebarOpen ? '12px' : '28px' }}
              >
                <div className="group h-full w-full">
                  <button
                    aria-label="Reveal sidebar control"
                    title="Mở sidebar"
                    onClick={() => setSidebarOpen(true)}
                    className={`absolute left-0 transform -translate-x-1/2 rounded p-1 flex items-center justify-center transition-opacity duration-150 ${sidebarOpen ? 'opacity-0 invisible group-hover:opacity-100 group-hover:visible' : 'opacity-100 visible'}`}
                    style={{ top: '50%' }}
                  >
                    <div className={`w-4 h-14 rounded-l ${sidebarOpen ? 'bg-primary/80' : 'bg-primary'} shadow-md`}></div>
                  </button>
                </div>
              </div>
            </div>
            <Thread />
          </Channel>
        </Chat>
    </div>
  );
};

export default GroupChatPage;
