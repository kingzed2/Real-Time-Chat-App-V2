import { useEffect, useState } from "react";
import { useParams } from "react-router";
import useAuthUser from "../hooks/useAuthUser";
import { useQuery } from "@tanstack/react-query";
import { getStreamToken } from "../lib/api";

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

const ChatPage = () => {
  const { id: targetUserId } = useParams();

  const [chatClient, setChatClient] = useState(null);
  const [channel, setChannel] = useState(null);
  const [loading, setLoading] = useState(true);

  const { authUser } = useAuthUser();

  const { data: tokenData } = useQuery({
    queryKey: ["streamToken"],
    queryFn: getStreamToken,
    enabled: !!authUser,
  });

  useEffect(() => {
    let isMounted = true;

    const initChat = async () => {
      if (!tokenData?.token || !authUser) {
        console.warn("Chat init skipped - missing tokenData or authUser", { tokenData, authUser });
        return;
      }

      try {
        console.log("Initializing stream chat client...");
        console.debug("tokenData for stream:", tokenData);
        console.debug("authUser:", authUser);

      
        const client = await streamClient.ensureConnected(authUser, tokenData?.token);

        const channelId = [authUser._id, targetUserId].sort().join("-");
        console.debug("Using channelId:", channelId);

        const currChannel = client.channel("messaging", channelId, {
          members: [authUser._id, targetUserId],
        });

        await currChannel.watch();

        if (!isMounted) return;
        setChatClient(client);
        setChannel(currChannel);
      } catch (error) {
        console.error("Error initializing chat:", error);
        toast.error("Could not connect to chat. Please try again.");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    initChat();

    return () => {
      isMounted = false;
     
    };
  }, [tokenData, authUser, targetUserId]);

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
        } catch (e) {
         
        }
      });
  };

  if (loading || !chatClient || !channel) return <ChatLoader />;

  return (
    <div className="h-[93vh]">
      <Chat client={chatClient}>
        <Channel channel={channel}>
          <div className="w-full relative">
            <CallButton handleVideoCall={handleVideoCall} />
            <Window>
              <ChannelHeader />
              <MessageList />
              <div className="relative">
                <MessageInput focus />
              </div>
            </Window>
          </div>
          <Thread />
        </Channel>
      </Chat>
    </div>
  );
};
export default ChatPage;