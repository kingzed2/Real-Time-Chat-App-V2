import { generateStreamToken, streamClient } from "../lib/stream.js";

export async function getStreamToken(req, res) {
    try {
       const token = generateStreamToken(req.user.id);
       res.status(200).json({ token });
    } catch (error) {
        console.error("Error in getStreamToken controller:", error.message);    
        res.status(500).json({ message: "Internal server error" });
    }
}

export async function createGroupChannel(req, res) {
    try {
        const { name, members } = req.body;

        if (!name || !Array.isArray(members)) {
            return res.status(400).json({ message: "Thiếu tên hoặc mảng thành viên" });
        }

        // đảm bảo người tạo cũng là thành viên
        const membersSet = new Set(members.map(String));
        membersSet.add(String(req.user.id));
        const finalMembers = Array.from(membersSet);

        // tạo id kênh duy nhất
        const channelId = `group-${Date.now()}`;

        const channel = streamClient.channel("messaging", channelId, {
            name,
            members: finalMembers,
        });

        await channel.create();

        // trả về thông tin kênh tối giản
        res.status(201).json({ channel: { id: channel.id, cid: channel.cid, data: channel.data } });
    } catch (error) {
        console.error("Error creating group channel:", error);
        res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
}

export async function listUserChannels(req, res) {
    try {
        const filter = { type: "messaging", members: { $in: [String(req.user.id)] } };
        const sort = [{ last_message_at: -1 }];

        const channels = await streamClient.queryChannels(filter, sort, { limit: 50 });

        const simplified = channels.map((ch) => ({ id: ch.id, cid: ch.cid, data: ch.data }));
        res.status(200).json({ channels: simplified });
    } catch (error) {
        console.error("Error listing user channels:", error);
        res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
}