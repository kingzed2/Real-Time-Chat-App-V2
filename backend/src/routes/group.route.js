import express from "express";
import { protectRoute } from "../middlewave/auth.middlewave.js";
import {
  createGroup,
  listGroupsForUser,
  getGroupById,
  updateGroupMembers,
  deleteGroup,
  updateGroupDetails,
  leaveGroup,
  transferOwnership,
  ensureStreamChannelForGroup,
} from "../controllers/group.controller.js";

const router = express.Router();

router.post("/", protectRoute, createGroup);
router.get("/", protectRoute, listGroupsForUser);
router.get("/:id", protectRoute, getGroupById);
router.put("/:id/members", protectRoute, updateGroupMembers);
router.patch("/:id", protectRoute, updateGroupDetails);
router.post("/:id/leave", protectRoute, leaveGroup);
router.post("/:id/transfer", protectRoute, transferOwnership);
router.delete("/:id", protectRoute, deleteGroup);
router.post("/:id/ensure-channel", protectRoute, ensureStreamChannelForGroup);

export default router;
