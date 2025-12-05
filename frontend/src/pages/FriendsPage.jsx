import { useQuery } from "@tanstack/react-query";
import { getUserFriends } from "../lib/api";
import FriendCard from "../components/FriendCard";
import ConversationsList from "../components/ConversationsList";

const FriendsPage = () => {
  const { data: friends = [], isLoading } = useQuery({ queryKey: ["friends"], queryFn: getUserFriends });

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="container mx-auto space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <h2 className="text-2xl font-bold mb-4">Your Friends</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4">
              {friends.map((f) => (
                <FriendCard key={f._id} friend={f} />
              ))}
            </div>
          </div>

          <aside className="lg:col-span-1">
            <div className="sticky top-20">
              <ConversationsList />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default FriendsPage;
