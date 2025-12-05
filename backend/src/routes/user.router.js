import express from "express";
import { protectRoute } from "../middlewave/auth.middlewave.js";
import { getRecommendedUsers, getMyFriends, sendFriendRequest, acceptFriendRequest, getFriendRequests, getOutgoingFriendReqs, removeFriend, deleteNotification, searchUsers, getNotifications } from "../controllers/user.controller.js";


const router = express.Router();

// áp dụng middleware xác thực cho tất cả các endpoint
router.use(protectRoute);

router.get("/", getRecommendedUsers );
router.get("/search", searchUsers );
router.get("/notifications", getNotifications );
router.get("/friends", getMyFriends );
router.delete("/friends/:id", removeFriend );

router.post("/friend-request/:id", sendFriendRequest);
router.put("/friend-request/:id/accept", acceptFriendRequest);
 
router.get("/friend-requests", getFriendRequests );
router.get("/outgoing-friend-requests", getOutgoingFriendReqs);
router.delete("/notifications/:id", deleteNotification);


   
export default router;