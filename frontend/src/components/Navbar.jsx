import { Link, useLocation } from "react-router";
import useAuthUser from "../hooks/useAuthUser";
import { useQuery } from "@tanstack/react-query";
import { getFriendRequests } from "../lib/api";
import { BellIcon, LogOutIcon, ShipWheelIcon } from "lucide-react";
import { LANGUAGE_TO_FLAG } from "../constants";
import ThemeSelector from "./ThemeSelector";
import AvatarPreview from "./AvatarPreview";
import useLogout from "../hooks/useLogout";

const Navbar = () => {
  const { authUser } = useAuthUser();
  const location = useLocation();
  const isChatPage =
    location.pathname?.startsWith("/chat") ||
    location.pathname?.startsWith("/groups") ||
    location.pathname?.startsWith("/group");

  // Ví dụ (cách cũ): const queryClient = useQueryClient();
  // Ví dụ (cách cũ): const { mutate: logoutMutation } = useMutation({
  //   mutationFn: logout,
  //   onSuccess: () => queryClient.invalidateQueries({ queryKey: ["authUser"] }),
  // });

  const { logoutMutation } = useLogout();

  const { data: friendReqsData } = useQuery({ queryKey: ["friendRequests"], queryFn: getFriendRequests });
  const incomingCount = (friendReqsData?.incomingReqs || []).length;

  return (
    <nav className="bg-base-200 border-b border-base-300 sticky top-0 z-30 h-16 flex items-center">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-end w-full">
          {/* LOGO - CHỈ HIỂN THỊ TRÊN TRANG CHAT */}
          {isChatPage && (
            <div className="pl-5">
              <Link to="/" className="flex items-center gap-2.5">
                <ShipWheelIcon className="size-9 text-primary" />
                <span className="text-3xl font-bold font-mono bg-clip-text text-transparent bg-gradient-to-r from-primary to-secondary  tracking-wider">
                  Streamify
                </span>
              </Link>
            </div>
          )}

          <div className="flex items-center gap-3 sm:gap-4 ml-auto">
            <Link to={"/notifications"} className="relative">
              <button className="btn btn-ghost btn-circle">
                <BellIcon className="h-6 w-6 text-base-content opacity-70" />
              </button>
              {incomingCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-600 text-white text-xs font-semibold rounded-full h-5 w-5 flex items-center justify-center">
                  {incomingCount > 9 ? "9+" : incomingCount}
                </span>
              )}
            </Link>
          </div>

          {/* TODO */}
          <ThemeSelector />

          <div className="relative">
            <Link to="/profile">
              <AvatarPreview user={authUser}>
                <div className="avatar">
                  <div className="w-9 h-9 rounded-full overflow-hidden">
                    <img src={authUser?.profilePic} alt="User Avatar" rel="noreferrer" className="w-full h-full object-cover" />
                  </div>
                </div>
              </AvatarPreview>
            </Link>
          </div>

          {/* Nút đăng xuất */}
          <button className="btn btn-ghost btn-circle" onClick={logoutMutation}>
            <LogOutIcon className="h-6 w-6 text-base-content opacity-70" />
          </button>
        </div>
      </div>
    </nav>
  );
};
export default Navbar;