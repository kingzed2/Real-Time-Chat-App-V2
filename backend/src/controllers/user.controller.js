import User from "../models/User.js";
import FriendRequest from "../models/FriendRequest.js";
import Notification from "../models/Notification.js";

export async function getRecommendedUsers(req, res) {
  try {
    const currentUserId = req.user.id;
    const userentUser = req.user;
    const recommendedUser = await User.find({
        $and: [
          { _id: { $ne: currentUserId }},
          { _id: { $nin: userentUser.friends}},
          { isOnboarded: true }
        ]
    });
        res.status(200).json(recommendedUser);
  } catch (error) {
         console.error("Error in getRecommendedUsers controller:", error.message);
         res.status(500).json({ message: "Lỗi máy chủ khi lấy người dùng đề xuất" });
  } 
};

export async function searchUsers(req, res) {
    try {
        const q = String(req.query.q || "").trim();
        if (!q) return res.status(400).json({ message: "Thiếu truy vấn" });
        // tìm theo email hoặc fullName (so khớp một phần, không phân biệt hoa thường)
        const regex = new RegExp(q.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&"), "i");
        const users = await User.find({
            $and: [
                { _id: { $ne: req.user.id } },
                {
                    $or: [
                        { email: { $regex: regex } },
                        { fullName: { $regex: regex } },
                    ],
                },
            ],
        }).select("_id email fullName profilePic").limit(20);

        res.status(200).json({ users });
    } catch (error) {
        console.error("searchUsers error:", error && error.message ? error.message : error);
        res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
}

export async function getMyFriends(req, res) {
  try {
    const user = await User.findById(req.user.id).select("friends").populate("friends", "fullName profilePic nativeLanguage learningLanguage ");
        res.status(200).json(user.friends);
   
    } catch (error) {
         console.error("Error in getMyFriends controller:", error.message);
         res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
  }
};


export async function sendFriendRequest(req, res) {
    try {
        const myId = req.user.id;
        const { id: recipientId } = req.params;
        if (myId === recipientId) {
            return res.status(400).json({ message: "Không thể gửi lời mời kết bạn cho chính mình." });
        }
        const recipient = await User.findById(recipientId);
        if (!recipient) {
            return res.status(404).json({ message: "Không tìm thấy người nhận." });
        }
        if (recipient.friends.includes(myId)) {
            return res.status(400).json({ message: "Bạn đã là bạn với người dùng này." });
        }
                // Chỉ coi các yêu cầu đang chờ (pending) là chặn trùng lặp.
                // Nếu trước đó đã có yêu cầu được chấp nhận nhưng hai người sau đó hủy kết bạn,
                // ta nên cho phép gửi lại yêu cầu mới.
                const existingRequest = await FriendRequest.findOne({
                     $and: [
                         {
                             $or: [
                                 { sender: myId, recipient: recipientId },
                                 { sender: recipientId, recipient: myId },
                             ],
                         },
                         { status: "pending" },
                     ],
                });
        if (existingRequest) {
            return res.status(400).json({ message: "Đã tồn tại lời mời kết bạn đang chờ." });
        }
        
        const friendRequest = new FriendRequest({
            sender: myId,
            recipient: recipientId,
        });
        await friendRequest.save();
                // phát sự kiện socket tới người nhận nếu họ đang online
                try {
                    const io = req.app.get("io");
                    const onlineUsers = req.app.get("onlineUsers");
                    const sockets = onlineUsers.get(recipientId);
                    const payload = {
                        _id: friendRequest._id,
                        sender: {
                            _id: req.user._id,
                            fullName: req.user.fullName,
                            profilePic: req.user.profilePic,
                            nativeLanguage: req.user.nativeLanguage,
                            learningLanguage: req.user.learningLanguage,
                        },
                        createdAt: friendRequest.createdAt,
                    };
                    if (io && sockets) {
                        for (const sid of sockets) {
                            io.to(sid).emit("friend-request", payload);
                        }
                    }
                } catch (err) {
                    console.error("Socket emit error (sendFriendRequest):", err.message);
                }

                res.status(201).json(friendRequest);
    
    } catch (error) {
        console.error("Error in sendFriendRequest controller:", error.message);
        res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
};


export async function acceptFriendRequest(req, res) {
    try {
        const { id: requestId } = req.params;
        const friendRequest = await FriendRequest.findById(requestId);
        if (!friendRequest) {
            return res.status(404).json({ message: "Không tìm thấy yêu cầu kết bạn." });
        }

        if (friendRequest.recipient.toString() !== req.user.id) {
            return res.status(403).json({ message: "Bạn không có quyền chấp nhận yêu cầu kết bạn này." });
        }
        friendRequest.status = "accepted";
        await friendRequest.save();

        await User.findByIdAndUpdate(friendRequest.sender, {
            $addToSet: { friends: friendRequest.recipient },
        });
        await User.findByIdAndUpdate(friendRequest.recipient, {
            $addToSet: { friends: friendRequest.sender },
        });
                // thông báo cho người gửi ban đầu rằng yêu cầu của họ đã được chấp nhận
                try {
                    const io = req.app.get("io");
                    const onlineUsers = req.app.get("onlineUsers");
                    const senderId = friendRequest.sender.toString();
                    const sockets = onlineUsers.get(senderId);
                    const payload = {
                        _id: friendRequest._id,
                        recipient: {
                            _id: req.user._id,
                            fullName: req.user.fullName,
                            profilePic: req.user.profilePic,
                        },
                        createdAt: new Date(),
                    };
                    if (io && sockets) {
                        for (const sid of sockets) {
                            io.to(sid).emit("friend-accepted", payload);
                        }
                    }
                } catch (err) {
                    console.error("Socket emit error (acceptFriendRequest):", err.message);
                }

                res.status(200).json({ message: "Đã chấp nhận yêu cầu kết bạn." });
    } catch (error) {
        console.error("Error in acceptFriendRequest controller:", error.message);
        res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
};


export async function getFriendRequests(req, res) {
    try {
        const incomingReqs = await FriendRequest.find({
            recipient: req.user.id,
            status: "pending",
        }).populate("sender", "fullName profilePic nativeLanguage learningLanguage ");

        const acceptedReqs = await FriendRequest.find({
            sender: req.user.id,
            status: "accepted",
        }).populate("recipient", "fullName profilePic");

        res.status(200).json({ incomingReqs, acceptedReqs });
      
    } catch (error) {
        console.error("Error in getFriendRequests controller:", error.message);
        res.status(500).json({ message: "Internal server error" });
        
    }
};

export async function getOutgoingFriendReqs(req, res) {
    try {
        const outgoingRequets = await FriendRequest.find({
            sender: req.user.id,
            status: "pending",
        }).populate("recipient", "fullName profilePic nativeLanguage learningLanguage ");
        res.status(200).json(outgoingRequets);
    } catch (error) {
        console.error("Error in getOutgoingFriendReqs controller:", error.message);
        res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }

};

export async function removeFriend(req, res) {
        try {
            const userId = req.user.id;
            const { id: friendId } = req.params;

            if (userId === friendId) {
                return res.status(400).json({ message: "Không thể hủy kết bạn với chính mình." });
            }

            // Xóa lẫn nhau khỏi mảng friends
            await User.findByIdAndUpdate(userId, { $pull: { friends: friendId } });
            await User.findByIdAndUpdate(friendId, { $pull: { friends: userId } });

            // Tuỳ chọn phát sự kiện socket để thông báo cho người dùng kia
            try {
                const io = req.app.get("io");
                const onlineUsers = req.app.get("onlineUsers");
                const sockets = onlineUsers.get(friendId);
                const payload = { by: userId, removedFriendId: friendId };
                if (io && sockets) {
                    for (const sid of sockets) {
                        io.to(sid).emit("friend-removed", payload);
                    }
                }
            } catch (err) {
                console.error("Socket emit error (removeFriend):", err.message);
            }

            // Thử ẩn kênh Stream cho cả hai người dùng để cuộc trò chuyện bị ẩn (không xoá tin nhắn)
            try {
                const { streamClient } = req.app.get('stream') || req.app.get('streamClient') || require('../lib/stream').streamClient;
                if (streamClient) {
                    const channelId = [String(userId), String(friendId)].sort().join('-');
                    const channel = streamClient.channel('messaging', channelId);
                    // Thử ẩn cho từng người dùng. SDK phía server hỗ trợ thao tác ẩn kênh cho từng user.
                    try {
                        await channel.hide({ user_id: String(userId) });
                    } catch (e) {
                        // bỏ qua lỗi khi ẩn cho từng user
                        console.warn('Failed to hide channel for user:', userId, e.message || e);
                    }
                    try {
                        await channel.hide({ user_id: String(friendId) });
                    } catch (e) {
                        console.warn('Failed to hide channel for friend:', friendId, e.message || e);
                    }
                }
            } catch (err) {
                console.error('Stream hide channel after unfriend failed:', err.message || err);
            }

            res.status(200).json({ message: "Đã hủy kết bạn." });
        } catch (error) {
            console.error("Error in removeFriend controller:", error.message);
            res.status(500).json({ message: "Internal server error" });
        }
};

export async function deleteNotification(req, res) {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        // Thử xóa một Notification đã được lưu trước tiên
        try {
            const notif = await Notification.findById(id);
            if (notif) {
                if (notif.recipient.toString() !== userId) return res.status(403).json({ message: "Not authorized to delete this notification." });
                await Notification.findByIdAndDelete(id);
                return res.status(200).json({ success: true, message: "Notification deleted." });
            }
        } catch (e) {
            console.error('Error while attempting Notification delete fallback:', e && e.message ? e.message : e);
        }

        // Dự phòng: thử xóa một FriendRequest (hành vi hiện có)
        const fr = await FriendRequest.findById(id);
        if (!fr) return res.status(404).json({ message: "Notification not found." });

        // cho phép xóa nếu người hiện tại là sender hoặc recipient
        if (fr.sender.toString() !== userId && fr.recipient.toString() !== userId) {
            return res.status(403).json({ message: "Not authorized to delete this notification." });
        }

        await FriendRequest.findByIdAndDelete(id);
        return res.status(200).json({ success: true, message: "Notification deleted." });
    } catch (error) {
        console.error("Error in deleteNotification:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
}

export async function getNotifications(req, res) {
    try {
        // tái sử dụng friend requests cho incoming/accepted (hành vi hiện có)
        const incomingReqs = await FriendRequest.find({ recipient: req.user.id, status: 'pending' }).populate('sender', 'fullName profilePic nativeLanguage learningLanguage');
        const acceptedReqs = await FriendRequest.find({ sender: req.user.id, status: 'accepted' }).populate('recipient', 'fullName profilePic');

        const notifications = await Notification.find({ recipient: req.user.id }).sort({ createdAt: -1 }).lean();

        res.status(200).json({ incomingReqs, acceptedReqs, notifications });
    } catch (error) {
        console.error('getNotifications error:', error && error.message ? error.message : error);
        res.status(500).json({ message: 'Internal server error' });
    }
}