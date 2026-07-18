import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useRouter } from "next/router";
import ConversationList from "../components/ConversationList";
import ChatWindow from "../components/ChatWindow";
import { subscribeToUserChannel } from "../lib/pusherClient";
import { playNotificationSound, showBrowserNotification } from "../lib/notify";
import { theme } from "../lib/theme";

export default function Inbox() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [active, setActive] = useState(null);
  const [otherName, setOtherName] = useState("");
  const [showNewChat, setShowNewChat] = useState(false);
  const [unreadCounts, setUnreadCounts] = useState({}); // { conversationId: count }
  const [toast, setToast] = useState(null); // in-app "new message" popup, doesn't depend on browser permission
  const [favorites, setFavorites] = useState([]); // array of conversation ids the user starred
  const [isMobile, setIsMobile] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const router = useRouter();

  // Below ~768px we switch to a single-column layout, like a phone messaging app:
  // one screen shows either the chat list OR an open conversation, never both side by side.
  useEffect(() => {
    function checkSize() { setIsMobile(window.innerWidth < 768); }
    checkSize();
    window.addEventListener("resize", checkSize);
    return () => window.removeEventListener("resize", checkSize);
  }, []);

  // keep a ref to "active" so the socket listener (set up once) always knows
  // which conversation is currently open, without needing to re-subscribe
  const activeRef = useRef(null);
  useEffect(() => { activeRef.current = active; }, [active]);

  // A chat only counts as "actually being read" when it's both selected AND
  // the browser tab is focused — matches how WhatsApp Web decides read receipts.
  const focusedRef = useRef(true);
  useEffect(() => {
    function handleFocus() { focusedRef.current = true; }
    function handleBlur() { focusedRef.current = false; }
    function handleVisibility() { focusedRef.current = document.visibilityState === "visible" && document.hasFocus(); }
    window.addEventListener("focus", handleFocus);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  useEffect(() => {
    const t = localStorage.getItem("token");
    const u = localStorage.getItem("user");
    if (!t || !u) {
      router.push("/");
      return;
    }
    setToken(t);
    setUser(JSON.parse(u));

    // favorites are per-user, kept locally on this browser
    const savedFavorites = localStorage.getItem(`favorites_${JSON.parse(u).id}`);
    if (savedFavorites) setFavorites(JSON.parse(savedFavorites));

    // ask the browser for permission to show notifications, like WhatsApp Web does
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  function toggleFavorite(conversationId) {
    setFavorites((prev) => {
      const updated = prev.includes(conversationId)
        ? prev.filter((id) => id !== conversationId)
        : [...prev, conversationId];
      if (user) localStorage.setItem(`favorites_${user.id}`, JSON.stringify(updated));
      return updated;
    });
  }

  useEffect(() => {
    if (token) loadConversations();
  }, [token]);

  // Global listener: catches every incoming message for ANY conversation,
  // not just the one currently open. This is what powers notifications,
  // moving the latest chat to the top, and unread badges.
  useEffect(() => {
    if (!user) return;
    const channel = subscribeToUserChannel(user.id);

    function handleGlobalReceive(data) {
      // don't count/notify for messages I sent myself (e.g. echoed back)
      if (data.senderId === user.id) return;

      // "being read" requires the chat to be open AND the tab to be focused —
      // otherwise it should still count as unread and trigger a notification
      const isBeingRead = activeRef.current && activeRef.current.id === data.conversationId && focusedRef.current;

      // move this conversation to the top of the list and update its preview text
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.id === data.conversationId);
        if (idx === -1) return prev; // conversation not loaded yet, ignore
        const updated = { ...prev[idx], lastMessage: data.message, lastMessageTime: data.createdAt };
        const rest = prev.filter((c) => c.id !== data.conversationId);
        return [updated, ...rest];
      });

      if (!isBeingRead) {
        // increase the unread badge count for that chat
        setUnreadCounts((prev) => ({
          ...prev,
          [data.conversationId]: (prev[data.conversationId] || 0) + 1,
        }));

        // play a sound + show a system notification, like WhatsApp
        playNotificationSound();
        const senderName = data.sender?.name || "New message";
        showBrowserNotification(senderName, data.message);

        // in-app toast, always shown regardless of browser notification permission
        setToast({ id: data.id, name: senderName, text: data.message });
        clearTimeout(handleGlobalReceive._toastTimer);
        handleGlobalReceive._toastTimer = setTimeout(() => setToast(null), 4000);
      }
    }

    channel.bind("receive_message", handleGlobalReceive);
    return () => channel.unbind("receive_message", handleGlobalReceive);
  }, [user]);

  async function loadConversations() {
    const res = await axios.get("/api/conversations", {
      headers: { Authorization: `Bearer ${token}` },
    });
    setConversations(res.data);
  }

  // Called when a conversation is deleted (by me or by the other person in real time)
  function handleConversationDeleted(conversationId) {
    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
    setActive((prev) => (prev && prev.id === conversationId ? null : prev));
  }

  // When a conversation is opened, its unread badge clears
  function handleSelectConversation(conv) {
    setActive(conv);
    setUnreadCounts((prev) => ({ ...prev, [conv.id]: 0 }));
  }

  // Simple way to start a new conversation for testing: type the other person's name
  async function startConversation() {
    if (!otherName.trim()) return;
    const otherRole = user.role === "tutor" ? "client" : "tutor";
    const res = await axios.post("/api/auth/login", { name: otherName, role: otherRole });
    const otherUser = res.data.user;

    const tutorId = user.role === "tutor" ? user.id : otherUser.id;
    const clientId = user.role === "client" ? user.id : otherUser.id;

    const convRes = await axios.post(
      "/api/conversations",
      { tutorId, clientId },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    await loadConversations();
    setActive(convRes.data);
    setOtherName("");
    setShowNewChat(false);
  }

  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    router.push("/");
  }

  if (!user) return null;

  return (
    <div style={{ height: "100vh", display: "flex", fontFamily: theme.font, borderTop: `1px solid ${theme.border}`, position: "relative" }}>
      {/* In-app "new message" toast — always shows, doesn't rely on browser permission */}
      {toast && (
        <div
          onClick={() => setToast(null)}
          style={{
            position: "fixed", top: 18, right: 18, zIndex: 50, cursor: "pointer",
            background: "#fff", border: `1px solid ${theme.border}`, borderRadius: 10,
            boxShadow: "0 6px 20px rgba(0,0,0,0.12)", padding: "12px 16px",
            width: "min(280px, calc(100vw - 36px))",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 13, color: theme.text }}>{toast.name}</span>
            <span style={{ fontSize: 11, color: theme.green, fontWeight: 700 }}>New message</span>
          </div>
          <div style={{
            fontSize: 12.5, color: theme.muted, marginTop: 4,
            whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
          }}>
            {toast.text}
          </div>
        </div>
      )}

      {/* Left nav, styled like Upwork's app sidebar — collapses to icons-only on mobile */}
      <div style={{
        width: isMobile ? 56 : 210, borderRight: `1px solid ${theme.border}`, display: "flex",
        flexDirection: "column", padding: isMobile ? "14px 6px" : "14px 10px", flexShrink: 0,
        alignItems: isMobile ? "center" : "stretch",
      }}>
        {!isMobile && (
          <div style={{ fontWeight: 800, fontSize: 18, padding: "6px 10px 16px", letterSpacing: -0.5, color: theme.text }}>
            messaging
          </div>
        )}

        <div style={{
          display: "flex", alignItems: "center", gap: 10,
          padding: isMobile ? "4px 0 16px" : "8px 10px 18px",
          borderBottom: `1px solid ${theme.border}`, marginBottom: 10,
          justifyContent: isMobile ? "center" : "flex-start",
        }}>
          <div style={{
            width: 34, height: 34, borderRadius: "50%", background: "#2b2f2b", color: "#fff",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 600, flexShrink: 0,
          }}>
            {user.name?.[0]?.toUpperCase()}
          </div>
          {!isMobile && (
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: theme.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {user.name}
              </div>
              <div style={{ fontSize: 11.5, color: theme.muted, textTransform: "capitalize" }}>{user.role}</div>
            </div>
          )}
        </div>

        <div style={{
          ...navItemStyle, background: theme.active, color: theme.greenDark, fontWeight: 600,
          justifyContent: isMobile ? "center" : "flex-start", width: isMobile ? "auto" : "100%",
        }}>
          💬{!isMobile && " Messages"}
        </div>

        <div
          onClick={() => setShowNewChat(true)}
          title="New chat"
          style={{ ...navItemStyle, cursor: "pointer", justifyContent: isMobile ? "center" : "flex-start", width: isMobile ? "auto" : "100%" }}
        >
          ＋{!isMobile && " New chat"}
        </div>

        {/* On desktop this drops down inline; on mobile it's a centered modal (rendered below) */}
        {showNewChat && !isMobile && (
          <div style={{ padding: "10px 10px 0" }}>
            <input
              autoFocus
              placeholder={`${user.role === "tutor" ? "Client" : "Tutor"} name`}
              value={otherName}
              onChange={(e) => setOtherName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && startConversation()}
              style={{
                width: "100%", padding: "8px 10px", borderRadius: 6, border: `1px solid ${theme.border}`,
                outline: "none", fontSize: 13, marginBottom: 8, fontFamily: theme.font,
              }}
            />
            <button
              onClick={startConversation}
              style={{
                width: "100%", padding: "7px 10px", borderRadius: 6, border: "none",
                background: theme.green, color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer",
              }}
            >
              Start conversation
            </button>
          </div>
        )}

        <div style={{ marginTop: "auto", paddingTop: 10, borderTop: `1px solid ${theme.border}` }}>
          <div
            onClick={logout}
            title="Log out"
            style={{ ...navItemStyle, cursor: "pointer", justifyContent: isMobile ? "center" : "flex-start", width: isMobile ? "auto" : "100%" }}
          >
            ⏻{!isMobile && " Log out"}
          </div>
        </div>
      </div>

      {/* New chat modal — used on mobile (no room in the collapsed sidebar); desktop uses the inline dropdown above instead */}
      {showNewChat && isMobile && (
        <div
          onClick={() => setShowNewChat(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", zIndex: 40, display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 10, width: "min(320px, 90vw)", padding: 16 }}
          >
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10, color: theme.text }}>New chat</div>
            <input
              autoFocus
              placeholder={`${user.role === "tutor" ? "Client" : "Tutor"} name`}
              value={otherName}
              onChange={(e) => setOtherName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && startConversation()}
              style={{
                width: "100%", padding: "8px 10px", borderRadius: 6, border: `1px solid ${theme.border}`,
                outline: "none", fontSize: 13, marginBottom: 8, fontFamily: theme.font, boxSizing: "border-box",
              }}
            />
            <button
              onClick={startConversation}
              style={{
                width: "100%", padding: "8px 10px", borderRadius: 6, border: "none",
                background: theme.green, color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer",
              }}
            >
              Start conversation
            </button>
          </div>
        </div>
      )}

      {/* Conversation list — full width on mobile when no chat is open; fixed 300px column on desktop */}
      {(!isMobile || !active) && (
        <ConversationList
          conversations={conversations}
          currentUser={user}
          onSelect={handleSelectConversation}
          activeId={active?.id}
          unreadCounts={unreadCounts}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          fullWidth={isMobile}
        />
      )}

      {active && (
        <ChatWindow
          conversation={active}
          currentUser={user}
          token={token}
          onConversationDeleted={handleConversationDeleted}
          allConversations={conversations}
          onBack={isMobile ? () => setActive(null) : undefined}
        />
      )}

      {!active && !isMobile && (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: theme.muted, fontSize: 13.5 }}>
          Select a conversation or start a new one
        </div>
      )}
    </div>
  );
}

const navItemStyle = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "9px 10px",
  borderRadius: 6,
  color: theme.text,
  fontSize: 13.5,
};
