import Group from "../models/Group.js";
import User from "../models/User.js";
import { streamClient, upsertStreamUser } from "../lib/stream.js";

export async function createGroup(req, res) {
  try {
    const { name, members = [] } = req.body;
    if (!name) return res.status(400).json({ message: "Thiếu tên nhóm" });

    // đảm bảo owner được bao gồm
    const ownerId = req.user.id;
    const uniqueMembers = Array.from(new Set([...(members || []).map(String), String(ownerId)]));

    // xác thực rằng các thành viên tồn tại (tùy chọn, cố gắng tốt nhất)
    const users = await User.find({ _id: { $in: uniqueMembers } }).select("_id");
    const foundIds = users.map((u) => String(u._id));

    // tránh tạo nhóm trùng lặp với cùng tập thành viên (và cùng tên)
    const existing = await Group.findOne({
      name: name.trim(),
      members: { $size: foundIds.length, $all: foundIds },
      type: "group",
    });
    if (existing) {
      return res.status(409).json({ message: "Nhóm đã tồn tại", group: { id: existing._id.toString(), name: existing.name } });
    }

    const group = new Group({ name: name.trim(), owner: ownerId, members: foundIds });
    await group.save();

    // đảm bảo người dùng trên Stream tồn tại cho các thành viên (cố gắng tốt nhất)
    try {
      for (const uid of foundIds) {
        try {
          await upsertStreamUser({ id: String(uid), name: String(uid) });
        } catch (e) {
          // bỏ qua lỗi upsert từng user
        }
      }

      // tạo kênh Stream khớp với id nhóm để client có thể tham gia/theo dõi
      const channelId = String(group._id);
      const channel = streamClient.channel("messaging", channelId, {
        name: group.name,
        members: foundIds,
      });

      // tạo kênh nếu chưa tồn tại
      await channel.create();

      res.status(201).json({ group: { id: group._id.toString(), name: group.name, members: group.members, owner: group.owner }, channel: { id: channel.id, cid: channel.cid } });
      return;
      } catch (streamErr) {
      console.error("Failed to create Stream channel for group:", streamErr);
      // trả về group ngay cả khi tạo kênh Stream thất bại
      res.status(201).json({ group: { id: group._id.toString(), name: group.name, members: group.members, owner: group.owner } });
      return;
    }
  } catch (error) {
    console.error("createGroup error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function listGroupsForUser(req, res) {
  try {
    const userId = req.user.id;
    const groups = await Group.find({ members: userId }).sort({ updatedAt: -1 }).limit(100).lean();

    res.status(200).json({ groups });
  } catch (error) {
    console.error("listGroupsForUser error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getGroupById(req, res) {
  try {
    const { id } = req.params;
    const group = await Group.findById(id).populate("members", "fullName email profilePic").lean();
    if (!group) return res.status(404).json({ message: "Không tìm thấy nhóm" });
    // đảm bảo người dùng là thành viên
    if (!group.members.map((m) => String(m._id)).includes(String(req.user.id))) {
      return res.status(403).json({ message: "Bạn không phải là thành viên của nhóm này" });
    }
    res.status(200).json({ group });
  } catch (error) {
    console.error("getGroupById error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function ensureStreamChannelForGroup(req, res) {
  try {
    const { id } = req.params;
    const group = await Group.findById(id).lean();
    if (!group) return res.status(404).json({ message: "Không tìm thấy nhóm" });

    const channelId = String(group._id);
    // kiểm tra xem kênh có tồn tại bằng cách truy vấn kênh theo id này
    try {
      const channel = streamClient.channel("messaging", channelId);
      // thử tạo/giám sát kênh từ phía server (server có quyền admin)
      await channel.create();
      // đặt danh sách thành viên nếu đang thiếu
      if (group.members && group.members.length) {
        await channel.addMembers(group.members.map(String));
      }
      return res.status(200).json({ ok: true, channel: { id: channel.id, cid: channel.cid } });
    } catch (err) {
      // Nếu kênh đã tồn tại, một vài SDK có thể ném lỗi; thử queryChannels làm phương án dự phòng
      try {
        const found = await streamClient.queryChannels({ id: channelId }, {}, { limit: 1 });
        if (found && found.length) {
          return res.status(200).json({ ok: true, channel: { id: found[0].id, cid: found[0].cid } });
        }
      } catch (e) {
        console.error("ensureStreamChannelForGroup inner error:", e);
      }
      console.error("ensureStreamChannelForGroup error:", err);
      return res.status(500).json({ message: "Không thể đảm bảo kênh Stream" });
    }
  } catch (error) {
    console.error("ensureStreamChannelForGroup outer error:", error);
    res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
  }
}

export async function updateGroupMembers(req, res) {
  try {
    const { id } = req.params;
    const { add = [], remove = [] } = req.body;
    // debug: ghi log yêu cầu đến để thuận tiện gỡ lỗi
    try {
      console.debug(`updateGroupMembers called - groupId=${id} add=${JSON.stringify(add)} remove=${JSON.stringify(remove)} requester=${req?.user?.id}`);
    } catch (e) {}
    const group = await Group.findById(id);
    if (!group) return res.status(404).json({ message: "Không tìm thấy nhóm" });
    // Quy tắc: bất kỳ thành viên nào có thể THÊM thành viên mới.
    // Việc XÓA (kick) chỉ do owner thực hiện.
    const requesterId = String(req.user.id);
    const isOwner = String(group.owner) === requesterId;
    const isMember = (group.members || []).map(String).includes(requesterId);
    if (!isMember) return res.status(403).json({ message: "Bạn không phải là thành viên của nhóm này" });

    if ((remove || []).length > 0 && !isOwner) {
      return res.status(403).json({ message: "Chỉ chủ nhóm mới có quyền xóa thành viên" });
    }

    const membersSet = new Set((group.members || []).map(String));
    // add: allow any member to add
    for (const m of add || []) membersSet.add(String(m));
    // remove: already checked owner permission
    for (const m of remove || []) {
      // prevent removing owner via this endpoint
      if (String(m) === String(group.owner)) continue;
      membersSet.delete(String(m));
    }

    group.members = Array.from(membersSet);
    await group.save();

    // Cập nhật thành viên trên kênh Stream (best-effort)
    try {
      const channelId = String(group._id);
      const channel = streamClient.channel("messaging", channelId);
      if (add && add.length) {
        await channel.addMembers((add || []).map(String));
      }
      if (remove && remove.length) {
        // loại bỏ các member (ngoại trừ owner)
        const toRemove = (remove || []).map(String).filter((m) => m !== String(group.owner));
        if (toRemove.length) await channel.removeMembers(toRemove);
      }
    } catch (e) {
      console.error("Failed to sync group members to Stream channel:", e);
    }

    // phát sự kiện socket thông báo thay đổi thành viên
    try {
      const io = req.app.get("io");
      const onlineUsers = req.app.get("onlineUsers");
      if (io) {
        const room = `group:${String(group._id)}`;
        io.to(room).emit("group-members-updated", { groupId: String(group._id), group: group.toObject() });
        // Thông báo trực tiếp cho người dùng mới được thêm (nếu họ đang online) rằng họ đã được thêm vào nhóm
        try {
          if (onlineUsers && add && add.length) {
            // tạo thông báo lưu vào DB và phát socket cho từng user
            const Notification = await import("../models/Notification.js");
            for (const addedId of add.map(String)) {
              try {
                // tạo bản ghi thông báo
                try {
                  await Notification.default.create({
                    recipient: addedId,
                    type: "group-added",
                    data: { groupId: String(group._id), groupName: group.name, by: requesterId },
                  });
                } catch (e) {
                  console.error("Failed to create Notification record:", e && e.message ? e.message : e);
                }

                const sockets = onlineUsers.get(String(addedId));
                if (sockets && sockets.size) {
                  sockets.forEach((sockId) => {
                    try {
                      io.to(sockId).emit("added-to-group", { groupId: String(group._id), group: group.toObject(), by: requesterId });
                    } catch (e) {}
                  });
                }
              } catch (e) {
                console.error("Error notifying added user:", e);
              }
            }
          }
        } catch (e) {
          console.error("Failed to notify added users:", e);
        }
      }
    } catch (e) {
      console.error("Failed to emit socket event for members update:", e);
    }

    res.status(200).json({ group });
  } catch (error) {
    console.error("updateGroupMembers error:", error);
    res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
  }
}

export async function updateGroupDetails(req, res) {
  try {
    const { id } = req.params;
    const { name, metadata } = req.body; // metadata có thể bao gồm url avatar, v.v.
    const group = await Group.findById(id);
    if (!group) return res.status(404).json({ message: "Không tìm thấy nhóm" });
    if (String(group.owner) !== String(req.user.id)) return res.status(403).json({ message: "Chỉ chủ nhóm mới có thể cập nhật chi tiết nhóm" });

    let changed = false;
    if (typeof name === "string" && name.trim() && name.trim() !== group.name) {
      group.name = name.trim();
      changed = true;
    }
    if (metadata && typeof metadata === "object") {
      group.metadata = { ...(group.metadata || {}), ...metadata };
      changed = true;
    }

    if (changed) {
      await group.save();
      // cập nhật tên/metadata của kênh Stream (nỗ lực tốt nhất)
      try {
        const channel = streamClient.channel("messaging", String(group._id));
        // Nếu có metadata.avatar, cũng thiết lập nó làm `image` của kênh Stream để UI nhất quán
        const updatePayload = { name: group.name };
        if (group.metadata && typeof group.metadata === "object") {
          updatePayload.metadata = group.metadata;
          if (group.metadata.avatar) updatePayload.image = group.metadata.avatar;
        }
        await channel.update(updatePayload);
      } catch (e) {
        console.error("Failed to update Stream channel metadata:", e);
      }
    }

    // phát sự kiện socket tới room nhóm để các client đang kết nối có thể cập nhật theo thời gian thực
    try {
      const io = req.app.get("io");
      if (io && changed) {
        const room = `group:${String(group._id)}`;
        const changedFields = [];
        if (typeof name === "string") changedFields.push("name");
        if (metadata && typeof metadata === "object" && Object.prototype.hasOwnProperty.call(metadata, "avatar")) changedFields.push("avatar");
        io.to(room).emit("group-updated", { groupId: String(group._id), group: group.toObject(), changedFields });
      }
    } catch (e) {
        console.error("Failed to emit socket event for group update:", e);
    }

    res.status(200).json({ group });
  } catch (error) {
    console.error("updateGroupDetails error:", error);
    res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
  }
}

export async function leaveGroup(req, res) {
  try {
    const { id } = req.params;
    const userId = String(req.user.id);
    const group = await Group.findById(id);
    if (!group) return res.status(404).json({ message: "Không tìm thấy nhóm" });
    const members = (group.members || []).map(String);
    if (!members.includes(userId)) return res.status(400).json({ message: "Không phải thành viên" });

    // Nếu owner cố gắng rời và còn thành viên khác, yêu cầu chuyển quyền hoặc giải tán nhóm
    if (String(group.owner) === userId) {
      if (members.length > 1) {
        return res.status(400).json({ message: "Chủ nhóm phải chuyển quyền hoặc xóa nhóm trước khi rời" });
      }
      // owner là thành viên duy nhất — xóa nhóm
      // dùng xóa ở mức model để tránh lỗi khi document không phải là Mongoose document
      await Group.findByIdAndDelete(group._id);
      try {
        const channel = streamClient.channel("messaging", String(group._id));
        await channel.delete();
      } catch (e) {}
      // emit group-deleted to room (best-effort)
      try {
        const io = req.app.get("io");
        if (io) {
          const room = `group:${String(group._id)}`;
          io.to(room).emit("group-deleted", { groupId: String(group._id) });
        }
      } catch (e) {
        console.error("Failed to emit group-deleted event:", e);
      }
      return res.status(200).json({ message: "Nhóm đã bị xóa vì chủ rời" });
    }

    // loại người dùng khỏi danh sách thành viên
    group.members = members.filter((m) => m !== userId);
    await group.save();
    // loại khỏi kênh Stream (nỗ lực tốt nhất)
    try {
      const channel = streamClient.channel("messaging", String(group._id));
      await channel.removeMembers([userId]);
    } catch (e) {}
    res.status(200).json({ group });
  } catch (error) {
    console.error("leaveGroup error:", error);
    res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
  }
}

export async function transferOwnership(req, res) {
  try {
    const { id } = req.params;
    const { newOwnerId } = req.body;
    const requesterId = String(req.user.id);
    if (!newOwnerId) return res.status(400).json({ message: "Cần trường newOwnerId" });
    const group = await Group.findById(id);
    if (!group) return res.status(404).json({ message: "Không tìm thấy nhóm" });
    if (String(group.owner) !== requesterId) return res.status(403).json({ message: "Chỉ chủ nhóm mới có thể chuyển quyền" });
    const members = (group.members || []).map(String);
    if (!members.includes(String(newOwnerId))) return res.status(400).json({ message: "Chủ mới phải là thành viên" });

    group.owner = String(newOwnerId);
    await group.save();
    // Emit owner transfer event
    try {
      const io = req.app.get("io");
      if (io) {
        const room = `group:${String(group._id)}`;
        io.to(room).emit("group-updated", { groupId: String(group._id), group: group.toObject(), changedFields: ["owner"] });
      }
    } catch (e) {
      console.error("Failed to emit socket event for ownership transfer:", e);
    }

    res.status(200).json({ group });
  } catch (error) {
    console.error("transferOwnership error:", error);
    res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
  }
}

export async function deleteGroup(req, res) {
  try {
    const { id } = req.params;
    const group = await Group.findById(id);
    if (!group) return res.status(404).json({ message: "Không tìm thấy nhóm" });
    if (String(group.owner) !== String(req.user.id)) return res.status(403).json({ message: "Chỉ chủ nhóm mới có thể xóa nhóm" });
    const members = (group.members || []).map(String);
    // xóa nhóm khỏi DB (dùng xóa ở mức model)
    await Group.findByIdAndDelete(group._id);

    // xóa kênh Stream liên quan (nỗ lực tốt nhất)
    try {
      const channel = streamClient.channel("messaging", String(id));
      await channel.delete();
    } catch (e) {
      // ignore
    }

    // phát event group-deleted tới room (nỗ lực tốt nhất) và thông báo cho từng thành viên (lưu notification + phát socket tới các socket của họ)
    try {
      const io = req.app.get("io");
      const onlineUsers = req.app.get("onlineUsers");
      if (io) {
        const room = `group:${String(id)}`;
        io.to(room).emit("group-deleted", { groupId: String(id) });
      }

      // Persist notifications + emit to online sockets
      try {
        const Notification = await import("../models/Notification.js");
        for (const uid of members) {
          try {
            // tạo thông báo cho từng thành viên (tùy chọn bỏ qua nếu là owner đã kích hoạt hành động)
            await Notification.default.create({
              recipient: uid,
              type: "group-deleted",
              data: { groupId: String(id), groupName: group.name, by: String(req.user.id) },
            });
          } catch (e) {
            console.error("Failed to persist group-deleted notification:", e && e.message ? e.message : e);
          }

          try {
            const sockets = onlineUsers && onlineUsers.get(String(uid));
            if (sockets && sockets.size) {
              sockets.forEach((sid) => {
                try {
                  io.to(sid).emit("group-deleted", { groupId: String(id), groupName: group.name, by: String(req.user.id) });
                } catch (e) {}
              });
            }
          } catch (e) {
            console.error("Failed to emit per-user group-deleted:", e && e.message ? e.message : e);
          }
        }
      } catch (e) {
        console.error("Notification persistence for group-deleted failed:", e && e.message ? e.message : e);
      }
    } catch (e) {
      console.error("Failed to emit group-deleted event:", e);
    }

    res.status(200).json({ message: "Đã xóa" });
  } catch (error) {
    console.error("deleteGroup error:", error);
    res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
  }
}
