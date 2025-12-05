import { Navigate, Route, Routes } from "react-router";

import HomePage from "./pages/HomePage.jsx";
import SignUpPage from "./pages/SignUpPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import NotificationsPage from "./pages/NotificationsPage.jsx";
import FriendsPage from "./pages/FriendsPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import CallPage from "./pages/CallPage.jsx";
import ChatPage from "./pages/ChatPage.jsx";
import GroupsPage from "./pages/GroupsPage.jsx";
import GroupChatPage from "./pages/GroupChatPage.jsx";
import OnboardingPage from "./pages/OnboardingPage.jsx";

import { Toaster } from "react-hot-toast";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import PageLoader from "./components/PageLoader.jsx";
import useAuthUser from "./hooks/useAuthUser.js";
import Layout from "./components/Layout.jsx";
import { useThemeStore } from "./store/useThemeStore.js";
import ErrorBoundary from "./components/ErrorBoundary.jsx";

const App = () => {
  const { isLoading, authUser } = useAuthUser();
  const { theme } = useThemeStore();

  const isAuthenticated = Boolean(authUser);
  const isOnboarded = authUser?.isOnboarded;

 
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!authUser) return;

    let isMounted = true;
    let socketInstance = null;
    let onFriendRequest = null;
    let onFriendAccepted = null;

    (async () => {
      try {
        const mod = await import("./lib/socket.js");
        if (!isMounted) return;
        socketInstance = mod.initSocket(authUser._id);

        onFriendRequest = (payload) => {
          queryClient.setQueryData(["friendRequests"], (old) => {
            if (!old) return { incomingReqs: [payload], acceptedReqs: [] };
            return { ...old, incomingReqs: [payload, ...(old.incomingReqs || [])] };
          });
        };

        onFriendAccepted = (payload) => {
          queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
          queryClient.invalidateQueries({ queryKey: ["friends"] });
        };

        if (socketInstance && socketInstance.on) {
          socketInstance.on("friend-request", onFriendRequest);
          socketInstance.on("friend-accepted", onFriendAccepted);
          socketInstance.on("added-to-group", (payload) => {
           
            try {
              queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
              queryClient.invalidateQueries({ queryKey: ["friends"] });
              import('react-hot-toast').then((t) => t.default.success('Bạn đã được thêm vào nhóm'));
            } catch (e) {}
          });
          socketInstance.on("group-deleted", (payload) => {
            try {
          
              import('react-hot-toast').then((t) => t.default.success('Một nhóm bạn tham gia đã bị giải tán'));
              queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
              queryClient.invalidateQueries({ queryKey: ["friends"] });
              queryClient.invalidateQueries({ queryKey: ["notifications"] });
            } catch (e) {}
          });
        }
      
        try {
          if ("Notification" in window && Notification.permission !== "granted") {
            Notification.requestPermission().then((perm) => {
            
            });
          }
        } catch (e) {}
      } catch (err) {
       
      }
    })();

    return () => {
      isMounted = false;
      try {
        if (socketInstance && onFriendRequest) socketInstance.off("friend-request", onFriendRequest);
        if (socketInstance && onFriendAccepted) socketInstance.off("friend-accepted", onFriendAccepted);
        try { if (socketInstance) socketInstance.off('added-to-group'); } catch(e) {}
        try { if (socketInstance) socketInstance.off('group-deleted'); } catch(e) {}
      } catch (e) {

      }
    };
  }, [authUser, queryClient]);

  if (isLoading) return <PageLoader />;

  return (
    <div className="min-h-screen bg-base-200" data-theme={theme}>
      <ErrorBoundary>
        <Routes>
        <Route
          path="/"
          element={
            isAuthenticated && isOnboarded ? (
              <Layout showSidebar={true}>
                <HomePage />
              </Layout>
            ) : (
              <Navigate to={!isAuthenticated ? "/login" : "/onboarding"} />
            )
          }
        />
        <Route
          path="/signup"
          element={
            !isAuthenticated ? <SignUpPage /> : <Navigate to={isOnboarded ? "/" : "/onboarding"} />
          }
        />
        <Route
          path="/login"
          element={
            !isAuthenticated ? <LoginPage /> : <Navigate to={isOnboarded ? "/" : "/onboarding"} />
          }
        />
        <Route
          path="/notifications"
          element={
            isAuthenticated && isOnboarded ? (
              <Layout showSidebar={true}>
                <NotificationsPage />
              </Layout>
            ) : (
              <Navigate to={!isAuthenticated ? "/login" : "/onboarding"} />
            )
          }
        />
        <Route
          path="/friends"
          element={
            isAuthenticated && isOnboarded ? (
              <Layout showSidebar={true}>
                <FriendsPage />
              </Layout>
            ) : (
              <Navigate to={!isAuthenticated ? "/login" : "/onboarding"} />
            )
          }
        />
        <Route
          path="/profile"
          element={
            isAuthenticated && isOnboarded ? (
              <Layout showSidebar={true}>
                <ProfilePage />
              </Layout>
            ) : (
              <Navigate to={!isAuthenticated ? "/login" : "/onboarding"} />
            )
          }
        />
        <Route
          path="/call/:id"
          element={
            isAuthenticated && isOnboarded ? (
              <CallPage />
            ) : (
              <Navigate to={!isAuthenticated ? "/login" : "/onboarding"} />
            )
          }
        />

        <Route
          path="/chat/:id"
          element={
            isAuthenticated && isOnboarded ? (
              <Layout showSidebar={false}>
                <ChatPage />
              </Layout>
            ) : (
              <Navigate to={!isAuthenticated ? "/login" : "/onboarding"} />
            )
          }
        />

        <Route
          path="/groups"
          element={
            isAuthenticated && isOnboarded ? (
              <Layout showSidebar={true}>
                <GroupsPage />
              </Layout>
            ) : (
              <Navigate to={!isAuthenticated ? "/login" : "/onboarding"} />
            )
          }
        />

        <Route
          path="/group/:channelId"
          element={
            isAuthenticated && isOnboarded ? (
              <Layout showSidebar={false}>
                <GroupChatPage />
              </Layout>
            ) : (
              <Navigate to={!isAuthenticated ? "/login" : "/onboarding"} />
            )
          }
        />

        <Route
          path="/onboarding"
          element={
            isAuthenticated ? (
              !isOnboarded ? (
                <OnboardingPage />
              ) : (
                <Navigate to="/" />
              )
            ) : (
              <Navigate to="/login" />
            )
          }
        />
        </Routes>
      </ErrorBoundary>

      <Toaster />
    </div>
  );
};
export default App;