# STREAMIFY — Tổng quan dự án

## Mục đích
STREAMIFY là một ứng dụng chat theo nhóm có tính năng gọi video, quản lý nhóm, thông báo và upload ảnh (Cloudinary). Ứng dụng gồm hai phần chính: `backend` (API + socket server) và `frontend` (React + Vite). Mục tiêu README này là cung cấp cái nhìn tổng quan về kiến trúc, luồng hoạt động, công nghệ sử dụng, cách cài đặt và các lưu ý vận hành.

---

**Mục lục**
- Tổng quan kiến trúc
- Thành phần chính & cây thư mục
- Các công nghệ chính
- Luồng hoạt động chính
- API & socket events quan trọng
- Mô hình dữ liệu chính
- Biến môi trường quan trọng
- Cài đặt & chạy dự án (dev)
- Vấn đề thường gặp & cách khắc phục
- Công việc đề xuất (next steps)

---

## Tổng quan kiến trúc
- Ứng dụng tách thành hai dịch vụ:
  - `backend/`: Node.js + Express server, Mongoose (MongoDB), Socket.IO, tích hợp Stream Chat (Stream SDK) để quản lý kênh chat và metadata.
  - `frontend/`: React (Vite) + Tailwind/DaisyUI, sử dụng `stream-chat-react` cho UI chat, `socket.io-client` để nhận sự kiện realtime, và `axios` cho các request tới backend.
- Kiến trúc realtime: backend là nguồn dữ liệu chủ đạo (authoritative) cho trạng thái nhóm. Khi có thay đổi (ví dụ thêm thành viên, cập nhật avatar, giải tán nhóm), backend phát sự kiện qua Socket.IO vào room `group:<groupId>` và/hoặc gửi emit trực tiếp tới socket của từng user nếu họ đang online.
- Stream Chat giữ lịch sử tin nhắn và một `channel` cho mỗi group (kiểu `messaging` với id = groupId). Metadata (tên nhóm, avatar) được lưu trong MongoDB và cập nhật metadata của Stream channel để hiển thị ngay trên `ChannelHeader`.

## Cấu trúc thư mục (tổng quan)
- backend/
  - src/
    - controllers/: logic cho auth, user, group, chat
    - models/: Mongoose models (`User`, `Group`, `FriendRequest`, `Notification`, ...)
    - lib/: helper (db kết nối, stream client wrapper)
    - middlewave/: middleware (ví dụ auth)
    - routes/: các route REST API
    - server.js: khởi tạo Express + Socket.IO + kết nối DB
- frontend/
  - src/
    - components/: các component UI (Navbar, Sidebar, Chat components...)
    - pages/: các trang (ChatPage, GroupChatPage, Profile, Login...)
    - lib/: helper (api client, axios instance, socket client, streamClient wrapper)
    - hooks/: custom hooks cho auth, đăng nhập, đăng xuất
    - store/: small stores (theme etc.)
  - vite.config.js, tailwind.config.js, package.json

> Lưu ý: có một số file cấu hình và `package-lock.json` (tệp lớn) tồn tại trong workspace — không chỉnh sửa tắt ý định package manager trừ khi cần.

## Công nghệ chính
- Backend: Node.js, Express, Socket.IO, Mongoose (MongoDB), `stream-chat` (server-side), Cloudinary (upload ảnh client-side hiện dùng unsigned preset), JWT/cookie session (tùy cấu hình auth).
- Frontend: React + Vite, Tailwind CSS (DaisyUI), `stream-chat-react`, `socket.io-client`, `axios`, `react-hot-toast`, `@tanstack/react-query`.
- Dev tools: nodemon (hoặc script `npm run dev`), vite dev server.

## Luồng hoạt động chính
1. Đăng nhập/đăng ký
   - Frontend gọi API auth để đăng nhập. Backend tạo session/JWT và trả về thông tin user.
   - Sau khi đăng nhập, frontend yêu cầu token Stream (API call `GET /api/stream/token`) và kết nối `streamClient` với token đó.

2. Chat & Channel
   - Khi mở trang nhóm (route chứa `channelId`), frontend dùng Stream client để gọi `channel.watch()`.
   - Backend đảm bảo kênh Stream tương ứng tồn tại (endpoint `POST /api/groups/:id/ensure-channel`).
   - Tin nhắn gửi/nhận trực tiếp thông qua Stream; stream-chat-react chịu trách nhiệm render MessageList / MessageInput.

3. Quản lý Group (owner vs member)
   - Tạo nhóm: backend lưu `Group` với `owner` là người tạo, tạo/ensure Stream channel.
   - Thêm thành viên: frontend gọi `PUT /api/groups/:id/members` với payload `{ add: [userId] }`. Backend cập nhật MongoDB, cập nhật Stream channel nếu cần, phát sự kiện `group-members-updated` trong room `group:<id>` và emit `added-to-group` trực tiếp tới socket của user mới (nếu online). Ngoài ra backend lưu `Notification` để user có thể xem sau.
   - Loại thành viên: owner có quyền loại (kick) bằng `PUT /api/groups/:id/members` với `{ remove: [userId] }`.
   - Chuyển quyền: owner gọi `PUT /api/groups/:id/transfer` hoặc tương tự.
   - Giải tán nhóm: owner xóa group -> backend xóa tài nguyên, gửi event `group-deleted` và tạo notification cho member.

4. Avatar upload (Cloudinary)
   - Hiện tại frontend upload trực tiếp lên Cloudinary (unsigned preset) để lấy `secure_url`, sau đó gửi URL đó cho backend qua `PATCH /api/groups/:id` (updateGroupDetails) để backend lưu `metadata.avatar` và cập nhật metadata của Stream channel.
   - Ghi chú bảo mật: unsigned uploads tiện dev nhưng nên thay bằng server-signed upload (server trả signature) cho production.

5. Notifications
   - Các thông báo quan trọng (được thêm vào nhóm, nhóm bị giải tán, friend request) được lưu trong collection `Notification` để người dùng có thể xem khi online/offline.
   - Khi có sự kiện realtime, backend cũng gửi socket emit để hiện toast ngay lập tức cho người đang online.

## API & Socket Events quan trọng (tổng quan)
- REST API (ví dụ):
  - `GET /api/auth/me` — lấy user hiện tại
  - `POST /api/auth/login`, `POST /api/auth/signup` — auth
  - `GET /api/stream/token` — lấy token tạm thời cho Stream
  - `GET /api/groups/:id` — lấy group (populated members)
  - `PUT /api/groups/:id/members` — thêm/bớt thành viên
  - `PATCH /api/groups/:id` — cập nhật tên/metadata (avatar)
  - `DELETE /api/groups/:id` — giải tán group
  - `GET /api/users/notifications` — lấy notifications
- Socket events (Socket.IO):
  - client -> server: `identify` (khi kết nối socket, gửi userId), `join-group`, `leave-group`, `group-signal` (WebRTC signaling) ...
  - server -> client (room `group:<id>`): `group-updated`, `group-members-updated`, `group-deleted`, `group-message`, `group-call-start` ...
  - server -> client (per-user): `added-to-group`, notification emits tùy tình huống

## Mô hình dữ liệu chính (tóm tắt)
- `User` (id, email, fullName, profilePic, …)
- `Group` (id, name, owner, members[], metadata { avatar, ... }, streamChannelId?)
- `Notification` (recipient, type, data, read, createdAt)
- `FriendRequest` (từ_đến, trạng thái…)

## Biến môi trường quan trọng
- Backend:
  - `MONGO_URI` — chuỗi kết nối MongoDB
  - `PORT` — cổng backend (dev thường 5001)
  - `STREAM_API_KEY`, `STREAM_API_SECRET` — cho Stream server-side
  - `CLOUDINARY_*` nếu dùng server-side uploads (hiện frontend dùng `VITE_CLOUDINARY_*`)
- Frontend (Vite):
  - `VITE_BACKEND_URL` — URL backend (ví dụ `http://localhost:5001`)
  - `VITE_STREAM_API_KEY` — dùng phía client cho stream-chat-react
  - `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET` — (unsigned) upload

## Cài đặt & chạy (môi trường dev)
1. Backend
```powershell
cd backend
npm install
# copy .env.example -> .env và cấu hình biến môi trường
npm run dev
```
2. Frontend
```powershell
cd frontend
npm install
# cấu hình .env (VITE_BACKEND_URL, VITE_STREAM_API_KEY, VITE_CLOUDINARY_...)
npm run dev
```

> Ghi chú: nếu gặp `EADDRINUSE` trên Windows, có thể có tiến trình cũ đang giữ cổng — kiểm tra và kill process tương ứng.

## Vấn đề thường gặp & tips
- Cloudinary: browser tracking prevention có thể chặn một số behaviour (cảnh báo console) nhưng upload vẫn thường thành công; với môi trường production nên dùng server-signed uploads.
- Stream channel metadata: sau khi cập nhật avatar/name trong DB, frontend cần gọi `channel.watch()` hoặc backend cần cập nhật metadata kênh để các client thấy thay đổi ngay.
- Socket: để gửi emit trực tiếp tới một user, backend duy trì `onlineUsers` map (userId -> set of socketIds). Kiểm tra map này khi debug missing emits.

## Công việc đề xuất (nên làm tiếp)
- Dịch toàn bộ comment tiếng Anh sang tiếng Việt (giai đoạn): tôi có thể tiến hành theo từng batch (ví dụ 50 file/lần) để tránh thay đổi quá lớn trong một lần commit.
- Loại bỏ mã/điểm dư thừa: review các `TODO` cũ, các `console.log` dev-level, và tệp không cần thiết (ví dụ `package-lock.json` trong frontend nếu bạn muốn loại bỏ từ repo) — cần thảo luận trước.
- Hardening upload: đổi sang server-signed Cloudinary uploads.
- Thêm tests cho các luồng group (thêm thành viên, chuyển quyền, giải tán).

---

Nếu bạn đồng ý, bước tiếp theo tôi sẽ:
1. Dịch comment tiếng Anh sang tiếng Việt theo từng batch (bắt đầu với `frontend/src`), và commit/ghi lại thay đổi mỗi batch.
2. Xóa những đoạn mã console/log dư thừa và các `TODO` trống (nếu bạn muốn tôi tự động xóa chúng) — tôi sẽ trình bày trước danh sách các thay đổi để bạn phê duyệt.

Bạn muốn tôi bắt đầu dịch luôn (frontend trước), hay bạn muốn tôi liệt kê trước các file sẽ chỉnh sửa để bạn phê duyệt? 
