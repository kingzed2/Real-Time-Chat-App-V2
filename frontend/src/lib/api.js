import { axiosInstance } from "./axios";

export const signup = async (signupData) => {
  const response = await axiosInstance.post("/auth/signup", signupData);
  return response.data;
};

export const login = async (loginData) => {
  const response = await axiosInstance.post("/auth/login", loginData);
  return response.data;
};
export const logout = async () => {
  const response = await axiosInstance.post("/auth/logout");
  return response.data;
};

export const getAuthUser = async () => {
  try {
    const res = await axiosInstance.get("/auth/me");
    return res.data;
  } catch (error) {
    console.log("Error in getAuthUser:", error);
    return null;
  }
};

export const completeOnboarding = async (userData) => {
  const response = await axiosInstance.post("/auth/onboarding", userData);
  return response.data;
};

export const updateProfile = async (userData) => {
  const response = await axiosInstance.patch("/auth/me", userData);
  return response.data;
};

export async function getUserFriends() {
  const response = await axiosInstance.get("/users/friends");
  return response.data;
}

export async function getRecommendedUsers() {
  const response = await axiosInstance.get("/users");
  return response.data;
}

export async function searchUsers(q) {
  const response = await axiosInstance.get(`/users/search?q=${encodeURIComponent(String(q || ""))}`);
  return response.data;
}

export async function getOutgoingFriendReqs() {
  const response = await axiosInstance.get("/users/outgoing-friend-requests");
  return response.data;
}

export async function sendFriendRequest(userId) {
  const response = await axiosInstance.post(`/users/friend-request/${userId}`);
  return response.data;
}

export async function getFriendRequests() {
  const response = await axiosInstance.get("/users/friend-requests");
  return response.data;
}

export async function getNotifications() {
  const response = await axiosInstance.get(`/users/notifications`);
  return response.data;
}

export async function deleteNotification(notificationId) {
  const response = await axiosInstance.delete(`/users/notifications/${notificationId}`);
  return response.data;
}

export async function acceptFriendRequest(requestId) {
  const response = await axiosInstance.put(`/users/friend-request/${requestId}/accept`);
  return response.data;
}

export async function getStreamToken() {
  const response = await axiosInstance.get("/chat/token");
  return response.data;
}

export async function createGroup(name, members = []) {
  const response = await axiosInstance.post("/groups", { name, members });
  return response.data;
}

export async function getGroups() {
  const response = await axiosInstance.get("/groups");
  return response.data;
}

export async function getGroup(id) {
  const response = await axiosInstance.get(`/groups/${id}`);
  return response.data;
}

export async function updateGroupMembers(id, { add = [], remove = [] } = {}) {
  const response = await axiosInstance.put(`/groups/${id}/members`, { add, remove });
  return response.data;
}

export async function updateGroupDetails(id, data) {
  const response = await axiosInstance.patch(`/groups/${id}`, data);
  return response.data;
}

export async function leaveGroup(id) {
  const response = await axiosInstance.post(`/groups/${id}/leave`);
  return response.data;
}

export async function transferGroupOwnership(id, newOwnerId) {
  const response = await axiosInstance.post(`/groups/${id}/transfer`, { newOwnerId });
  return response.data;
}

export async function deleteGroup(id) {
  const response = await axiosInstance.delete(`/groups/${id}`);
  return response.data;
}

export async function removeFriend(userId) {
  const response = await axiosInstance.delete(`/users/friends/${userId}`);
  return response.data;
}