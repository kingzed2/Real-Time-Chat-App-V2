import { useState, useEffect, useRef, useMemo } from "react";
import { getAuthUser, updateProfile } from "../lib/api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { useNavigate } from "react-router";
import { LANGUAGES } from "../constants";

const ProfilePage = () => {
  const { data: authUser } = useQuery({ queryKey: ["authUser"], queryFn: getAuthUser });
  const [form, setForm] = useState({ fullName: "", bio: "", nativeLanguage: "", learningLanguage: "", location: "" });
  const [nativeSuggestions, setNativeSuggestions] = useState([]);
  const [learningSuggestions, setLearningSuggestions] = useState([]);
  const nativeRef = useRef();
  const learningRef = useRef();
  const navigate = useNavigate();

  useEffect(() => {
    if (authUser) {
      setForm({
        fullName: authUser.fullName || "",
        bio: authUser.bio || "",
        nativeLanguage: authUser.nativeLanguage || "",
        learningLanguage: authUser.learningLanguage || "",
        location: authUser.location || "",
      });
    }
  }, [authUser]);

  useEffect(() => {
    const handleClick = (e) => {
      if (nativeRef.current && !nativeRef.current.contains(e.target)) setNativeSuggestions([]);
      if (learningRef.current && !learningRef.current.contains(e.target)) setLearningSuggestions([]);
    };
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, []);

  const queryClient = useQueryClient();

  const { mutate, isLoading } = useMutation({
    mutationFn: updateProfile,
    onSuccess: (data) => {
      if (data && data.user) {
        // giữ cùng định dạng như response của getAuthUser: { success: true, user }
        queryClient.setQueryData(["authUser"], { success: true, user: data.user });
      }
      toast.success("Profile saved");
      // điều hướng về trang chủ sau khi lưu (cache đã cập nhật nên cơ chế bảo vệ đường dẫn sẽ không chuyển hướng về trang đăng nhập)
      navigate("/");
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || err?.message || "Failed to save profile";
      toast.error(msg);
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!authUser) {
      mutate(form);
      return;
    }

    const allowed = ["fullName", "bio", "nativeLanguage", "learningLanguage", "location"];
    const payload = {};
    for (const key of allowed) {
      const original = authUser[key] || "";
      const current = form[key] || "";
      if (current !== original) payload[key] = current;
    }

    if (Object.keys(payload).length === 0) {
      // không có gì để cập nhật
      return;
    }

    mutate(payload);
  };

  const isDirty = useMemo(() => {
    const allowed = ["fullName", "bio", "nativeLanguage", "learningLanguage", "location"];
    if (!authUser) return Object.values(form).some((v) => Boolean(v));
    return allowed.some((key) => (form[key] || "") !== (authUser[key] || ""));
  }, [form, authUser]);

  // mutation thay đổi avatar
  const { mutate: mutateAvatar, isLoading: isUpdatingAvatar } = useMutation({
    mutationFn: (payload) => updateProfile(payload),
    onSuccess: (data) => {
      if (data && data.user) queryClient.setQueryData(["authUser"], { success: true, user: data.user });
      toast.success("Avatar updated");
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || err?.message || "Failed to update avatar";
      toast.error(msg);
    },
  });

  const [avatarUrl, setAvatarUrl] = useState(authUser?.profilePic || "");
  const [selectedFile, setSelectedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (authUser) setAvatarUrl(authUser.profilePic || "");
  }, [authUser]);

  const applyAvatar = (url) => {
    if (!url) return toast.error("Avatar URL is empty");
    mutateAvatar({ profilePic: url });
  };

  return (
    <div className="p-6 container mx-auto">
      <h2 className="text-2xl font-bold mb-4">Edit Profile</h2>
      <div className="flex gap-8">
        <form className="space-y-4 max-w-xl flex-1" onSubmit={handleSubmit}>
        <div>
          <label className="label">Full name</label>
          <input className="input w-full" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
        </div>
        
        <div>
          <label className="label">Bio</label>
          <textarea className="textarea w-full" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div ref={nativeRef} className="relative">
            <label className="label">Native Language</label>
            <input
              className="input w-full"
              value={form.nativeLanguage}
              onChange={(e) => {
                const v = e.target.value;
                setForm({ ...form, nativeLanguage: v });
                if (!v) return setNativeSuggestions([]);
                const s = LANGUAGES.filter((l) => l.toLowerCase().startsWith(v.toLowerCase())).slice(0, 6);
                setNativeSuggestions(s);
              }}
              onFocus={() => {
                if (!form.nativeLanguage) setNativeSuggestions(LANGUAGES.slice(0, 6));
              }}
              placeholder="Type to search..."
            />
            {nativeSuggestions.length > 0 && (
              <div className="absolute z-50 bg-base-100 border rounded mt-1 w-full max-h-44 overflow-auto">
                {nativeSuggestions.map((lang) => (
                  <div
                    key={lang}
                    className="px-3 py-2 hover:bg-base-200 cursor-pointer"
                    onClick={() => {
                      setForm((f) => ({ ...f, nativeLanguage: lang }));
                      setNativeSuggestions([]);
                    }}
                  >
                    {lang}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div ref={learningRef} className="relative">
            <label className="label">Learning Language</label>
            <input
              className="input w-full"
              value={form.learningLanguage}
              onChange={(e) => {
                const v = e.target.value;
                setForm({ ...form, learningLanguage: v });
                if (!v) return setLearningSuggestions([]);
                const s = LANGUAGES.filter((l) => l.toLowerCase().startsWith(v.toLowerCase())).slice(0, 6);
                setLearningSuggestions(s);
              }}
              onFocus={() => {
                if (!form.learningLanguage) setLearningSuggestions(LANGUAGES.slice(0, 6));
              }}
              placeholder="Type to search..."
            />
            {learningSuggestions.length > 0 && (
              <div className="absolute z-50 bg-base-100 border rounded mt-1 w-full max-h-44 overflow-auto">
                {learningSuggestions.map((lang) => (
                  <div
                    key={lang}
                    className="px-3 py-2 hover:bg-base-200 cursor-pointer"
                    onClick={() => {
                      setForm((f) => ({ ...f, learningLanguage: lang }));
                      setLearningSuggestions([]);
                    }}
                  >
                    {lang}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div>
          <label className="label">Location</label>
          <input className="input w-full" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
        </div>
        </form>
        <div className="w-80 p-3 bg-base-200 border border-base-300 rounded">
          <h3 className="font-semibold mb-2">Avatar</h3>
          <div className="flex flex-col items-center gap-2">
            <div className="w-28 h-28 rounded-full overflow-hidden bg-base-100">
              {avatarUrl ? (
                <img src={avatarUrl} alt="User Avatar" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-muted">No avatar</div>
              )}
            </div>

            {/* URL paste removed per user preference: uploads / random still available */}

            <div className="w-full flex items-center gap-2">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files && e.target.files[0];
                  setSelectedFile(f || null);
                }}
                className="file-input file-input-sm flex-1"
                aria-label="Choose avatar file"
              />
            </div>

            <div className="w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={async () => {
                  if (!selectedFile) return toast.error("Please choose a file first.");
                  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
                  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
                  if (!cloudName || !uploadPreset) {
                    return toast.error("Cloudinary not configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET.");
                  }
                  try {
                    setIsUploading(true);
                    const form = new FormData();
                    form.append("file", selectedFile);
                    form.append("upload_preset", uploadPreset);
                    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
                      method: "POST",
                      body: form,
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data?.error?.message || "Upload failed");
                    setAvatarUrl(data.secure_url);
                    toast.success("Preview updated — click Save to apply.");
                  } catch (err) {
                    console.error("Upload error", err);
                    toast.error(err?.message || "Upload failed");
                  } finally {
                    setIsUploading(false);
                  }
                }}
                disabled={isUploading}
              >
                {isUploading ? "Uploading..." : "Upload"}
              </button>

              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={async () => {
                  if (!selectedFile) return toast.error("Please choose a file first.");
                  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
                  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
                  if (!cloudName || !uploadPreset) {
                    return toast.error("Cloudinary not configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET.");
                  }
                  try {
                    setIsUploading(true);
                    const form = new FormData();
                    form.append("file", selectedFile);
                    form.append("upload_preset", uploadPreset);
                    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
                      method: "POST",
                      body: form,
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data?.error?.message || "Upload failed");
                    await mutateAvatar({ profilePic: data.secure_url });
                  } catch (err) {
                    console.error("Upload+Save error", err);
                    toast.error(err?.message || "Upload & save failed");
                  } finally {
                    setIsUploading(false);
                  }
                }}
                disabled={isUploading}
              >
                {isUploading ? "Uploading..." : "Upload & Save"}
              </button>
            </div>

            <div className="w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => applyAvatar(avatarUrl)}
                disabled={isUpdatingAvatar}
              >
                Save
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  const idx = Math.floor(Math.random() * 100) + 1;
                  const url = `https://avatar.iran.liara.run/public/${idx}.png`;
                  setAvatarUrl(url);
                  try {
                    toast.success("Random avatar preview set. Click Save to apply.");
                  } catch (e) {}
                }}
              >
                Random
              </button>
            </div>

            <p className="text-xs text-muted text-center">Upload a file or pick a random avatar. Click Save to persist.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
