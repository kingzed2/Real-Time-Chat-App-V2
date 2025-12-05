import express from "express";
import { protectRoute } from "../middlewave/auth.middlewave.js";
import { getStreamToken, createGroupChannel, listUserChannels } from "../controllers/chat.controller.js";

const router = express.Router();

router.get("/token", protectRoute, getStreamToken);

// Tạo kênh nhóm mới
router.post("/groups", protectRoute, createGroupChannel);

// Liệt kê các kênh mà người dùng hiện tại là thành viên
router.get("/groups", protectRoute, listUserChannels);

export default router;