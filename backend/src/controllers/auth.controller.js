import { upsertStreamUser } from "../lib/stream.js";
import User from "../models/User.js";
import jwt from "jsonwebtoken";

export async function signup(req, res) {
  const { email, password, fullName } = req.body;
  try {
    if (!email || !password || !fullName) {
      return res.status(400).json({ message: "Vui lòng điền tất cả các trường." });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: "Mật khẩu phải có ít nhất 6 ký tự." });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
     return res.status(400).json({ message: "Định dạng email không hợp lệ" });
    }
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "Email đã tồn tại, vui lòng dùng email khác" });
    }
    const idx = Math.floor(Math.random() * 100) + 1;
    const randomAvatar = `https://avatar.iran.liara.run/public/${idx}.png`;

    const  newUser = await User.create({
      email,
      fullName,
      password,
      profilePic: randomAvatar,
    });

   try {
      await upsertStreamUser({
      id: newUser._id.toString(),
      name: newUser.fullName,
      image: newUser.profilePic || "",
    });
    console.debug(`Stream user created for ${newUser.fullName}`);
  } catch (error) {
    console.error("Error upserting Stream user:", error);
  }

    const token = jwt.sign({ UserId:newUser._id }, process.env.JWT_SECRET_KEY, { expiresIn: "7d" });

    res.cookie("jwt", token, {
      maxAge: 7 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    });

    res.status(201).json({success:true, user:newUser});
  
  } catch (error) {
    console.error("Error during signup controller", error);
    res.status(500).json({ message: "Lỗi máy chủ khi đăng ký" });
  }
};
export async function login(req, res) {
 try {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "Email và mật khẩu là bắt buộc." });
  }

  const user = await User.findOne({ email });
  if (!user) {
    return res.status(401).json({ message: "Email hoặc mật khẩu không hợp lệ." });
  }
  const isPasswordCorrect = await user.matchPassword(password);
  if (!isPasswordCorrect) {
    return res.status(401).json({ message: "Email hoặc mật khẩu không hợp lệ." });
  }
    const token = jwt.sign({ UserId: user._id }, process.env.JWT_SECRET_KEY, { expiresIn: "7d" });

    res.cookie("jwt", token, {
      maxAge: 7 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    });
    res.status(200).json({ success: true, user });

 } catch (error) {
    console.error("Error during login controller", error.message);
    res.status(500).json({ message: "Lỗi máy chủ khi đăng nhập" });
  
 }
};
export async function logout(req, res) {
  res.clearCookie("jwt");
  res.status(200).json({ success: true, message: "Đã đăng xuất thành công" });

};  
export async function updateProfile(req, res) {
  try {
    const userId = req.user._id;
    const allowed = ["fullName", "bio", "nativeLanguage", "learningLanguage", "location", "profilePic"];
    const updates = {};
    for (const key of allowed) {
      if (key in req.body) updates[key] = req.body[key];
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "Không có trường hợp lệ để cập nhật" });
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { ...updates },
      { new: true }
    );

    if (!updatedUser) return res.status(404).json({ message: "Không tìm thấy người dùng" });

    // Nếu tên hoặc ảnh đại diện (profilePic) thay đổi, cập nhật bản ghi người dùng trên Stream
    try {
      if (updates.fullName || updates.profilePic) {
        await upsertStreamUser({
          id: updatedUser._id.toString(),
          name: updatedUser.fullName,
          image: updatedUser.profilePic || "",
        });
      }
    } catch (err) {
      console.error("Error updating Stream user on profile update:", err.message);
    }

    res.status(200).json({ success: true, user: updatedUser });
  } catch (error) {
    console.error("Error in updateProfile:", error);
    res.status(500).json({ message: "Lỗi máy chủ khi cập nhật hồ sơ" });
  }
}
export async function onboard(req, res) {
  try {
    const userId = req.user._id;
    const { fullName, bio, nativeLanguage, learningLanguage, location } = req.body;
    if (!fullName || !nativeLanguage || !learningLanguage || !location || !bio) {
      return res.status(400).json({ 
        message: "Vui lòng điền tất cả các trường.",
         missingFields:[
        !fullName && "fullName",
        !bio && "bio",
        !nativeLanguage && "nativeLanguage",
        !learningLanguage && "learningLanguage",
        !location && "location",
      ].filter(Boolean),
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      {
       ...req.body,
       isOnboarded: true,
      }, { new: true }
    );
    if (!updatedUser) {
      return res.status(404).json({ message: "Không tìm thấy người dùng" });
    }
   try {
      await upsertStreamUser({
      id: updatedUser._id.toString(),
      name: updatedUser.fullName,
      image: updatedUser.profilePic || "",
    });
    console.debug(`Stream user updated for ${updatedUser.fullName}`);
    
   } catch (streamError) {
     console.error("Error updating Stream user:", streamError.message);
   }
    res.status(200).json({ success: true, user: updatedUser });
  } catch (error) {
    console.error("Error during onboarding controller", error);
    res.status(500).json({ message: "Lỗi máy chủ khi hoàn tất onboarding" });
  }

};