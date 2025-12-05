import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getGroups, createGroup, getUserFriends } from "../lib/api";
import useAuthUser from "../hooks/useAuthUser";
import toast from "react-hot-toast";
import { useNavigate } from "react-router";
import FriendSelector from "../components/FriendSelector";

const GroupsPage = () => {
  const { authUser } = useAuthUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: groupsData, isLoading: groupsLoading } = useQuery({ queryKey: ["groups"], queryFn: getGroups, enabled: !!authUser });
  const { data: friendsData } = useQuery({ queryKey: ["friends"], queryFn: getUserFriends, enabled: !!authUser });

  const [name, setName] = useState("");
  const [selectedSet, setSelectedSet] = useState(new Set());

  const mutation = useMutation({
    mutationFn: ({ name, members }) => createGroup(name, members),
    onSuccess: (data) => {
      toast.success("Group created");
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      setName("");
      setSelectedSet(new Set());

      const groupId = data?.group?.id || data?.group?._id || data?.id;
      if (groupId) {
        navigate(`/group/${groupId}`);
      }
    },
    onError: (err) => {
      console.error(err);
      toast.error("Could not create group");
    },
  });

  const handleCreate = () => {
    if (!name.trim()) return toast.error("Please provide a group name");
    const members = Array.from(selectedSet);
    if (!members.includes(authUser._id)) members.push(authUser._id);
    mutation.mutate({ name: name.trim(), members });
  };

  return (
    <div className="p-4">
      <h2 className="text-2xl font-semibold mb-4">Groups</h2>

      <div className="mb-6">
        <h3 className="font-medium mb-2">Create Group</h3>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name" className="input input-bordered w-full max-w-md mb-2" />
        <div className="mb-2">
          <div className="text-sm text-muted">Select friends to add:</div>
          <div className="mt-2 w-full max-w-lg">
            <FriendSelector
              friends={friendsData || []}
              selectedSet={selectedSet}
              setSelectedSet={setSelectedSet}
            />
          </div>
        </div>
        <button className="btn btn-primary" onClick={handleCreate} disabled={mutation.isLoading}>Create</button>
      </div>

      <div>
        <h3 className="font-medium mb-2">Your Groups</h3>
        {groupsLoading ? (
          <div>Loading...</div>
        ) : (
          <div className="grid gap-2">
            {groupsData?.groups?.length ? (
              groupsData.groups.map((g) => (
                <div key={g._id || g.id} className="border rounded p-3 flex justify-between items-center">
                  <div>
                    <div className="font-semibold">{g.name || g.data?.name || g.cid}</div>
                    <div className="text-sm text-muted">Members: {(g.members || []).length}</div>
                  </div>
                  <div>
                    <a href={`/group/${g._id || g.id}`} className="btn btn-outline btn-sm">Open</a>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-sm text-muted">No groups yet.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default GroupsPage;
