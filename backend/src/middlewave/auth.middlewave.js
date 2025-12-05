import jwt from "jsonwebtoken";
import User from "../models/User.js";


export async function protectRoute(req, res, next) {
    try {
        const token = req.cookies.jwt;
            if (!token) {
                return res.status(401).json({ message: "Không được ủy quyền: không có token" });
            }
        const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);

       if (!decoded ) {
          return res.status(401).json({ message: "Không được ủy quyền: token không hợp lệ" });
      }
       const user = await User.findById (decoded.UserId);
       if (!user) {
                        return res.status(401).json({ message: "Không được ủy quyền: không tìm thấy người dùng" });
                 }
         req.user = user;
        next();
    } catch (error) {
        console.error("Error in protectRoute middleware", error);
                res.status(500).json({ message: "Lỗi máy chủ khi xác thực" });
    }
};