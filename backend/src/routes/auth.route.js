import express from "express";
import { signup, login, logout, onboard, updateProfile } from "../controllers/auth.controller.js";
import { protectRoute } from "../middlewave/auth.middlewave.js";


const router = express.Router();

router.post("/signup", signup );
router.post("/login", login);
router.post("/logout", logout);

router.post("/onboarding", protectRoute, onboard);


// endpoint kiểm tra
router.get("/me", protectRoute, (req, res) => {
    res.status(200).json({ success: true, user: req.user });
});

router.patch("/me", protectRoute, updateProfile);

export default router;  