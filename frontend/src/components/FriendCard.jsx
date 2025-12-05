import { Link } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { removeFriend } from "../lib/api";
import useAuthUser from "../hooks/useAuthUser";
import streamClient from "../lib/streamClient";
import { LANGUAGE_TO_FLAG } from "../constants";
import AvatarPreview from "./AvatarPreview";

export function getLanguageFlag(language) {
  if (!language) return null;

  const langLower = language.toLowerCase();
  const countryCode = LANGUAGE_TO_FLAG[langLower];

  if (countryCode) {
    return (
      <img
        src={`https://flagcdn.com/24x18/${countryCode}.png`}
        alt={`${langLower} flag`}
        className="h-3 mr-1 inline-block"
      />
    );
  }
  return null;
}

const FriendCard = ({ friend }) => {
  const queryClient = useQueryClient();
  const { authUser } = useAuthUser();

  const { mutate: unfriendMut, isLoading: unfriendLoading } = useMutation({
    mutationFn: removeFriend,
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["friends"] });
      // ẩn kênh Stream cho người dùng hiện tại để cuộc trò chuyện biến khỏi danh sách Conversations (không xoá tin nhắn)
      try {
        if (authUser) {
          const client = streamClient.getClient();
          if (client) {
            const channelId = [String(authUser._id), String(friend._id)].sort().join("-");
            const channel = client.channel("messaging", channelId);
            // ẩn kênh chỉ cho người dùng hiện tại (không xoá tin nhắn)
            if (channel && typeof channel.hide === "function") {
              await channel.hide();
            }
          }
        }
      } catch (err) {
        // không làm gián đoạn giao diện nếu thao tác ẩn thất bại
        // eslint-disable-next-line no-console
        console.warn("Failed to hide Stream channel after unfriend:", err);
      }
    },
  });

  return (
    <div className="card bg-base-200 hover:shadow-md transition-shadow h-full flex flex-col">
      <div className="card-body p-4 flex-1 flex flex-col justify-between">
        {/* THÔNG TIN NGƯỜI DÙNG */}
        <div className="flex items-center gap-3 mb-3">
          <AvatarPreview user={friend}>
            <div className="avatar">
              <div className="w-12 h-12 rounded-full overflow-hidden">
                <img src={friend.profilePic} alt={friend.fullName} className="w-full h-full object-cover" />
              </div>
            </div>
          </AvatarPreview>
          <h3 className="font-semibold truncate">{friend.fullName}</h3>
        </div>

        <div className="flex gap-1.5 mb-3 flex-nowrap overflow-x-auto">
          <span className="badge badge-secondary text-xs whitespace-nowrap">
            {getLanguageFlag(friend.nativeLanguage)}
            Native: {friend.nativeLanguage}
          </span>
          <span className="badge badge-outline text-xs whitespace-nowrap">
            {getLanguageFlag(friend.learningLanguage)}
            Learning: {friend.learningLanguage}
          </span>
        </div>

        <div className="space-y-2">
          <Link to={`/chat/${friend._id}`} className="btn btn-outline w-full">
            Message
          </Link>
          <button
            className="btn btn-ghost btn-sm w-full text-error"
            onClick={() => unfriendMut(friend._id)}
            disabled={unfriendLoading}
          >
            Unfriend
          </button>
        </div>
      </div>
    </div>
  );
};
export default FriendCard;