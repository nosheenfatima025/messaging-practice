import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useRouter } from "next/router";
import dayjs from "dayjs";
import ConversationList from "../components/ConversationList";
import ChatWindow from "../components/ChatWindow";
import { getSocket } from "../lib/socket";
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
  const router = useRouter();

  // Which sidebar section is showing: "messages" | "notifications"
  const [view, setView] = useState("messages");
  // Feed of notification events (new messages that arrived while that chat wasn't open)
  const [notifications, setNotifications] = useState([]);

  // keep a ref to "active" so the socket listener (set up once) always knows
  // which conversation is currently open, without needing to re-subscribe
  const activeRef = useRef(null);
  useEffect(() => { activeRef.current = active; }, [active]);

  // and a ref for "view", for the same reason — a notification should only be
  // suppressed as "already seen" if the person is actually looking at that chat
  const viewRef = useRef(view);
  useEffect(() => { viewRef.current = view; }, [view]);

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
    const socket = getSocket();
    socket.emit("join_room", user.id);

    function handleGlobalReceive(data) {
      // don't count/notify for messages I sent myself (e.g. echoed back)
      if (data.senderId === user.id) return;

      // "being read" requires the chat to be open, the tab focused, AND the
      // Messages section actually visible — otherwise it should still count
      // as unread and show up as a notification
      const isBeingRead =
        activeRef.current &&
        activeRef.current.id === data.conversationId &&
        focusedRef.current &&
        viewRef.current === "messages";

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
        setToast({ id: data.id, name: senderName, text: data.message, conversationId: data.conversationId });
        clearTimeout(handleGlobalReceive._toastTimer);
        handleGlobalReceive._toastTimer = setTimeout(() => setToast(null), 4000);

        // drop it into the Notifications feed too, so it's still there even
        // after the toast disappears
        setNotifications((prev) => [
          {
            id: `${data.conversationId}-${data.id || Date.now()}`,
            conversationId: data.conversationId,
            name: senderName,
            text: data.message,
            time: data.createdAt || new Date().toISOString(),
            read: false,
          },
          ...prev,
        ].slice(0, 50)); // keep the feed from growing forever
      }
    }

    socket.on("receive_message", handleGlobalReceive);
    return () => socket.off("receive_message", handleGlobalReceive);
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

  // Deletes a chat straight from the contact list (no need to open it first)
  async function handleDeleteFromList(conversationId) {
    const conv = conversations.find((c) => c.id === conversationId);
    const otherPerson = conv ? (user.role === "tutor" ? conv.client : conv.tutor) : null;
    if (!confirm(`Delete chat with ${otherPerson?.name || "this person"}? This cannot be undone.`)) return;

    try {
      await axios.delete(`/api/conversations/${conversationId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (otherPerson) {
        const socket = getSocket();
        socket.emit("delete_conversation", {
          conversationId,
          otherUserId: otherPerson.id,
        });
      }

      handleConversationDeleted(conversationId);
    } catch (err) {
      alert("Could not delete chat: " + (err.response?.data?.error || err.message));
    }
  }

  // When a conversation is opened, its unread badge clears
  function handleSelectConversation(conv) {
    setActive(conv);
    setUnreadCounts((prev) => ({ ...prev, [conv.id]: 0 }));
    setNotifications((prev) =>
      prev.map((n) => (n.conversationId === conv.id ? { ...n, read: true } : n))
    );
  }

  // Jump to Messages and open a specific conversation — used by the toast,
  // and by clicking an item in the Notifications feed.
  function goToConversation(conversationId) {
    const conv = conversations.find((c) => c.id === conversationId);
    setView("messages");
    if (conv) handleSelectConversation(conv);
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
    setView("messages");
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

  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);
  const unreadNotifications = notifications.filter((n) => !n.read).length;

  return (
    <div style={{ height: "100vh", display: "flex", fontFamily: theme.font, borderTop: `1px solid ${theme.border}`, position: "relative" }}>
      {/* In-app "new message" toast — always shows, doesn't rely on browser permission */}
      {toast && (
        <div
          onClick={() => { goToConversation(toast.conversationId); setToast(null); }}
          style={{
            position: "fixed", top: 18, right: 18, zIndex: 50, cursor: "pointer",
            background: "#fff", border: `1px solid ${theme.border}`, borderRadius: 10,
            boxShadow: "0 6px 20px rgba(0,0,0,0.12)", padding: "12px 16px", width: 280,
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

      {/* Left nav, styled like Upwork's app sidebar */}
      <div style={{
        width: 210, borderRight: `1px solid ${theme.border}`, display: "flex",
        flexDirection: "column", padding: "14px 10px", flexShrink: 0,
      }}>
        <div style={{ fontWeight: 800, fontSize: 18, padding: "6px 10px 16px", letterSpacing: -0.5, color: theme.text }}>
          messaging
        </div>

        <div style={{
          display: "flex", alignItems: "center", gap: 10, padding: "8px 10px 18px",
          borderBottom: `1px solid ${theme.border}`, marginBottom: 10,
        }}>
          <div style={{
            width: 34, height: 34, borderRadius: "50%", background: "#2b2f2b", color: "#fff",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 600, flexShrink: 0,
          }}>
            {user.name?.[0]?.toUpperCase()}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 13, color: theme.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {user.name}
            </div>
            <div style={{ fontSize: 11.5, color: theme.muted, textTransform: "capitalize" }}>{user.role}</div>
          </div>
        </div>

        <NavItem
          icon="🔔"
          label="Notifications"
          active={view === "notifications"}
          onClick={() => setView("notifications")}
          badge={unreadNotifications}
        />
        <NavItem
          icon="💬"
          label="Messages"
          active={view === "messages"}
          onClick={() => setView("messages")}
          badge={totalUnread}
        />

        <div
          onClick={() => { setView("messages"); setShowNewChat((v) => !v); }}
          style={{ ...navItemStyle, cursor: "pointer" }}
        >
          ＋ New chat
        </div>

        {showNewChat && (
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
          <div onClick={logout} style={{ ...navItemStyle, cursor: "pointer" }}>
            ⏻ Log out
          </div>
        </div>
      </div>

      {/* Right side: Messages or Notifications */}
      {view === "messages" && (
        <>
          <ConversationList
            conversations={conversations}
            currentUser={user}
            onSelect={handleSelectConversation}
            activeId={active?.id}
            unreadCounts={unreadCounts}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onDeleteConversation={handleDeleteFromList}
          />
          {active ? (
            <ChatWindow
              conversation={active}
              currentUser={user}
              token={token}
              onConversationDeleted={handleConversationDeleted}
              allConversations={conversations}
            />
          ) : (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: theme.muted, fontSize: 13.5 }}>
              Select a conversation or start a new one
            </div>
          )}
        </>
      )}

      {view === "notifications" && (
        <NotificationsView
          notifications={notifications}
          onOpen={goToConversation}
          onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
        />
      )}
    </div>
  );
}

// One item in the left sidebar, with an optional unread-count badge
function NavItem({ icon, label, active, onClick, badge = 0 }) {
  return (
    <div
      onClick={onClick}
      style={{
        ...navItemStyle,
        cursor: "pointer",
        background: active ? theme.active : "transparent",
        color: active ? theme.greenDark : theme.text,
        fontWeight: active ? 600 : 400,
        justifyContent: "space-between",
      }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = theme.hover; }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = "transparent"; }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span>{icon}</span>
        <span>{label}</span>
      </span>
      {badge > 0 && (
        <span style={{
          background: theme.green, color: "#fff", borderRadius: 9,
          minWidth: 18, height: 18, fontSize: 11, fontWeight: 700,
          display: "flex", alignItems: "center", justifyContent: "center", padding: "0 5px",
        }}>
          {badge}
        </span>
      )}
    </div>
  );
}

// Notifications: a feed of "new message" events, click one to jump to that chat
function NotificationsView({ notifications, onOpen, onMarkAllRead }) {
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "32px 40px", maxWidth: 640 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: theme.text, margin: 0 }}>Notifications</h1>
        {notifications.some((n) => !n.read) && (
          <span onClick={onMarkAllRead} style={{ fontSize: 12.5, color: theme.green, cursor: "pointer", fontWeight: 600 }}>
            Mark all as read
          </span>
        )}
      </div>

      {notifications.length === 0 ? (
        <div style={{ color: theme.muted, fontSize: 13.5 }}>
          You're all caught up. New messages will show up here.
        </div>
      ) : (
        notifications.map((n) => (
          <div
            key={n.id}
            onClick={() => onOpen(n.conversationId)}
            style={{
              display: "flex", gap: 12, padding: "12px 14px", borderRadius: 8, cursor: "pointer",
              border: `1px solid ${theme.border}`, marginBottom: 8,
              background: n.read ? "#fff" : theme.active,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = theme.hover)}
            onMouseLeave={(e) => (e.currentTarget.style.background = n.read ? "#fff" : theme.active)}
          >
            <div style={{
              width: 8, height: 8, borderRadius: "50%", marginTop: 5, flexShrink: 0,
              background: n.read ? "transparent" : theme.green,
            }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontWeight: 700, fontSize: 13, color: theme.text }}>{n.name}</span>
                <span style={{ fontSize: 11.5, color: theme.muted, flexShrink: 0 }}>
                  {dayjs(n.time).format("h:mm A")}
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: theme.muted, marginTop: 2 }}>{n.text}</div>
            </div>
          </div>
        ))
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
