import { useMemo, useState } from "react";

export default function FriendSelector({ friends = [], selectedSet, setSelectedSet }) {
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return friends;
    return friends.filter((f) => {
      const name = (f.fullName || "").toLowerCase();
      const email = (f.email || "").toLowerCase();
      return name.includes(term) || email.includes(term);
    });
  }, [friends, q]);

  const toggle = (id) => {
    const next = new Set(selectedSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedSet(next);
  };

  return (
    <div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search friends..."
        className="input input-bordered w-full mb-2"
      />

      <div className="max-h-48 overflow-auto border rounded p-2">
        {filtered.length ? (
          filtered.map((f) => (
            <label key={f._id} className="flex items-center gap-2 p-1 rounded hover:bg-base-200 cursor-pointer">
              <input type="checkbox" checked={selectedSet.has(f._id)} onChange={() => toggle(f._id)} />
              <div className="truncate">{f.fullName || f.email}</div>
            </label>
          ))
        ) : (
          <div className="text-sm text-muted">No friends match.</div>
        )}
      </div>
    </div>
  );
}
