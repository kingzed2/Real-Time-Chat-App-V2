import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { LANGUAGE_TO_FLAG } from "../constants";

const AvatarPreview = ({ user, size = 40, children }) => {
  if (!user) return children || null;

  const targetRef = useRef(null);
  const popupRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const formatDate = (d) => {
    try {
      return new Date(d).toLocaleDateString();
    } catch (e) {
      return "-";
    }
  };

  const show = () => {
    const rect = targetRef.current?.getBoundingClientRect();
    if (!rect) return setVisible(true);

    const popupWidth = 288; // kích thước xấp xỉ cho lớp w-72
      const popupHeight = 200; // ước tính chiều cao, sẽ điều chỉnh sau khi mount

      // Ưu tiên hiển thị bên phải cùng hàng (căn giữa theo chiều dọc)
    const spaceRight = window.innerWidth - rect.right;
    const spaceLeft = rect.left;

    if (spaceRight > popupWidth + 16) {
      // hiển thị bên phải
      const left = rect.right + 8;
      const top = rect.top + rect.height / 2 - popupHeight / 2;
      setPos({ left: Math.max(8, left), top: Math.max(8, top) });
    } else if (spaceLeft > popupWidth + 16) {
      // hiển thị bên trái
      const left = rect.left - popupWidth - 8;
      const top = rect.top + rect.height / 2 - popupHeight / 2;
      setPos({ left: Math.max(8, left), top: Math.max(8, top) });
    } else {
      // phương án dự phòng: hiển thị bên dưới và căn giữa
      let left = rect.left + rect.width / 2 - popupWidth / 2;
      left = Math.max(8, Math.min(left, window.innerWidth - popupWidth - 8));
      const top = rect.bottom + 8;
      setPos({ left, top });
    }
    setVisible(true);
  };

  useEffect(() => {
    if (!visible) return;
  
    requestAnimationFrame(() => {
      const rect = targetRef.current?.getBoundingClientRect();
      const pop = popupRef.current?.getBoundingClientRect();
      if (!rect || !pop) return;
      let { left, top } = pos;
    
      if (top + pop.height > window.innerHeight - 8) {
        
        const aboveTop = rect.top - pop.height - 8;
        if (aboveTop >= 8) top = aboveTop;
        else top = Math.max(8, window.innerHeight - pop.height - 8);
      }
   
      left = Math.max(8, Math.min(left, window.innerWidth - pop.width - 8));
      setPos({ left, top });
    });
  }, [visible]);

  const hide = () => setVisible(false);

  const popup = (
    <div
      ref={popupRef}
      style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: 9999 }}
      className="w-72 bg-base-100 border rounded shadow-lg p-3 max-h-72 overflow-auto"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => hide()}
    >
      <div className="flex items-start gap-3">
        <div className="w-14 h-14 rounded-full overflow-hidden flex-shrink-0">
          <img src={user.profilePic} alt="avatar" className="w-full h-full object-cover" />
        </div>
        <div className="flex-1">
          <div className="font-semibold text-lg">{user.fullName}</div>
          <div className="text-sm opacity-70">{user.email}</div>
          {user.location && <div className="text-sm opacity-70">{user.location}</div>}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {user.nativeLanguage && (
          <span className="badge badge-secondary text-xs whitespace-nowrap">
            {LANGUAGE_TO_FLAG[user.nativeLanguage?.toLowerCase()] && (
              <img src={`https://flagcdn.com/16x12/${LANGUAGE_TO_FLAG[user.nativeLanguage.toLowerCase()]}.png`} className="inline-block mr-1 h-3" />
            )}
            Native: {user.nativeLanguage}
          </span>
        )}
        {user.learningLanguage && (
          <span className="badge badge-outline text-xs whitespace-nowrap">
            {LANGUAGE_TO_FLAG[user.learningLanguage?.toLowerCase()] && (
              <img src={`https://flagcdn.com/16x12/${LANGUAGE_TO_FLAG[user.learningLanguage.toLowerCase()]}.png`} className="inline-block mr-1 h-3" />
            )}
            Learning: {user.learningLanguage}
          </span>
        )}
      </div>

      {user.bio && <div className="mt-3 text-sm opacity-80">{user.bio}</div>}

      <div className="mt-3 text-sm opacity-70 border-t pt-2">
        <div>Friends: {Array.isArray(user.friends) ? user.friends.length : "-"}</div>
        {user.createdAt && <div>Member since: {formatDate(user.createdAt)}</div>}
      </div>
    </div>
  );

  return (
    <div ref={targetRef} onMouseEnter={show} onMouseLeave={hide} className="inline-block">
      {children ? (
        children
      ) : (
        <div className="avatar" style={{ width: size, height: size }}>
          <div className="rounded-full overflow-hidden" style={{ width: size, height: size }}>
            <img src={user.profilePic} alt={user.fullName} className="w-full h-full object-cover" />
          </div>
        </div>
      )}
      {visible && createPortal(popup, document.body)}
    </div>
  );
};

export default AvatarPreview;
