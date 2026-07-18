import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { subscribeToUserChannel } from "../lib/pusherClient";
import MessageBubble from "./MessageBubble";
import MessageInput from "./MessageInput";
import { theme } from "../lib/theme";

export default function ChatWindow({ conversation, currentUser, token, onConversationDeleted, allConversations = [], onBack }) {
  const [messages, setMessages] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [forwardMessage, setForwardMessage] = useState(null);
  const bottomRef = useRef(null);
  const otherPerson = currentUser.role === "tutor" ? conversation.client : conversation.tutor;

  // Track whether the browser tab is actually focused. A message should only
  // be marked "read" (double green tick for the sender) once the person has
  // genuinely got this chat open and visible — not just because it's selected.
  const focusedRef = useRef(typeof document !== "undefined" ? document.hasFocus() : true);
  useEffect(() => {
    function markFocused() {
      focusedRef.current = true;
      markUnreadAsRead();
    }
    function markBlurred() { focusedRef.current = false; }
    window.addEventListener("focus", markFocused);
    window.addEventListener("blur", markBlurred);
    return () => {
      window.removeEventListener("focus", markFocused);
      window.removeEventListener("blur", markBlurred);
    };
  }, [conversation.id]);

  // Marking read updates the DB and (server-side, inside the API route)
  // notifies the sender in real-time through Pusher — no separate emit needed.
  async function markUnreadAsRead() {
    await axios.patch(
      "/api/messages/read",
      { conversationId: conversation.id, senderId: otherPerson.id },
      { headers: { Authorization: `Bearer ${token}` } }
    );
  }

  useEffect(() => {
    async function loadMessages() {
      const res = await axios.get(`/api/messages/${conversation.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMessages(res.data);

      // only tell the server "I've read this" if the tab is actually focused
      if (focusedRef.current) {
        await markUnreadAsRead();
      }
    }
    loadMessages();
  }, [conversation.id]);

  useEffect(() => {
    const channel = subscribeToUserChannel(currentUser.id);

    async function handleReceive(data) {
      if (data.conversationId !== conversation.id) return;
      setMessages((prev) => [...prev, data]);

      // tell the server this message arrived, so the sender's tick turns grey-double
      await axios.patch(
        "/api/messages/delivered",
        { messageId: data.id, senderId: data.senderId },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      // only mark as read if this tab is actually focused right now —
      // otherwise it stays unread until the person comes back to it
      if (focusedRef.current) {
        await axios.patch(
          "/api/messages/read",
          { conversationId: conversation.id, senderId: data.senderId },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }
    }

    function handleDelivered(data) {
      setMessages((prev) =>
        prev.map((m) => (m.id === data.messageId ? { ...m, deliveredStatus: true } : m))
      );
    }

    function handleRead(data) {
      if (data.conversationId !== conversation.id) return;
      setMessages((prev) =>
        prev.map((m) => (m.senderId === currentUser.id ? { ...m, readStatus: true } : m))
      );
    }

    function handleMessageDeleted(data) {
      if (data.conversationId !== conversation.id) return;
      setMessages((prev) => prev.filter((m) => m.id !== data.messageId));
    }

    function handleMessageEdited(data) {
      if (data.conversationId !== conversation.id) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === data.messageId ? { ...m, message: data.newText, isEdited: true } : m))
      );
    }

    function handleConversationDeleted(data) {
      if (data.conversationId !== conversation.id) return;
      onConversationDeleted(conversation.id);
    }

    channel.bind("receive_message", handleReceive);
    channel.bind("message_delivered", handleDelivered);
    channel.bind("message_read", handleRead);
    channel.bind("message_deleted", handleMessageDeleted);
    channel.bind("message_edited", handleMessageEdited);
    channel.bind("conversation_deleted", handleConversationDeleted);

    // only unbind these specific handlers — don't unsubscribe from the channel
    // itself, since the inbox page also listens on it for global notifications
    return () => {
      channel.unbind("receive_message", handleReceive);
      channel.unbind("message_delivered", handleDelivered);
      channel.unbind("message_read", handleRead);
      channel.unbind("message_deleted", handleMessageDeleted);
      channel.unbind("message_edited", handleMessageEdited);
      channel.unbind("conversation_deleted", handleConversationDeleted);
    };
  }, [conversation.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(text) {
    // if replying, prepend a quoted line so MessageBubble can render it as a quote block
    const finalText = replyTo ? `> ${replyTo.message}\n${text}` : text;

    // saving also pushes the message to the receiver in real-time (handled server-side)
    const res = await axios.post(
      "/api/messages/send",
      { conversationId: conversation.id, receiverId: otherPerson.id, message: finalText },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setMessages((prev) => [...prev, res.data]);
    setReplyTo(null);
  }

  // Reactions are kept client-side only (the schema has no reactions table),
  // so they reset if the page is reloaded — good enough for quick feedback.
  function handleReact(messageId, emoji) {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, reaction: m.reaction === emoji ? null : emoji } : m))
    );
  }

  async function confirmForward(targetConversation) {
    const targetOtherPerson = currentUser.role === "tutor" ? targetConversation.client : targetConversation.tutor;
    try {
      const res = await axios.post(
        "/api/messages/send",
        { conversationId: targetConversation.id, receiverId: targetOtherPerson.id, message: forwardMessage.message },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      // if we're forwarding into the conversation that's currently open, show it immediately
      if (targetConversation.id === conversation.id) {
        setMessages((prev) => [...prev, res.data]);
      }
      setForwardMessage(null);
    } catch (err) {
      alert("Could not forward message: " + (err.response?.data?.error || err.message));
    }
  }

  async function handleDeleteMessage(messageId) {
    try {
      await axios.delete(`/api/messages/delete/${messageId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      alert("Could not delete message: " + (err.response?.data?.error || err.message));
    }
  }

  async function handleEditMessage(messageId, newText) {
    try {
      await axios.patch(
        `/api/messages/edit/${messageId}`,
        { message: newText },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, message: newText, isEdited: true } : m))
      );
    } catch (err) {
      alert("Could not edit message: " + (err.response?.data?.error || err.message));
    }
  }

  async function handleDeleteConversation() {
    if (!confirm("Delete this whole chat? This cannot be undone.")) return;
    try {
      await axios.delete(`/api/conversations/${conversation.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      onConversationDeleted(conversation.id);
    } catch (err) {
      alert("Could not delete chat: " + (err.response?.data?.error || err.message));
    }
  }

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", background: "#fff", minWidth: 0 }}>
      {/* Header, styled like Upwork's conversation header */}
      <div style={{
        padding: "14px 20px", borderBottom: `1px solid ${theme.border}`,
        display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          {onBack && (
            <button
              onClick={onBack}
              title="Back to chats"
              style={{ border: "none", background: "transparent", cursor: "pointer", color: theme.text, fontSize: 20, flexShrink: 0, padding: "0 2px" }}
            >
              ←
            </button>
          )}
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: "0 0 4px", fontSize: 17, fontWeight: 700, color: theme.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {otherPerson?.name}
            </h2>
            <div style={{ fontSize: 12, color: theme.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {currentUser.role === "tutor" ? "Client" : "Tutor"} · {conversation.subject || "Conversation"}
            </div>
          </div>
        </div>
        <div style={{ position: "relative" }}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            title="Chat options"
            style={{ border: "none", background: "transparent", cursor: "pointer", color: theme.muted, fontSize: 18, padding: "2px 6px" }}
          >
            ⋯
          </button>
          {menuOpen && (
            <>
              <div onClick={() => setMenuOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 9 }} />
              <div style={{
                position: "absolute", top: "100%", right: 0, marginTop: 6, zIndex: 10,
                background: "#fff", border: `1px solid ${theme.border}`, borderRadius: 8,
                boxShadow: "0 6px 20px rgba(0,0,0,0.12)", minWidth: 170, overflow: "hidden",
              }}>
                <div
                  onClick={() => { setMenuOpen(false); handleDeleteConversation(); }}
                  style={{ padding: "10px 14px", fontSize: 13, color: "#c0170c", cursor: "pointer" }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = theme.hover)}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  Delete chat
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Thread */}
      <div style={{ flex: 1, padding: "18px 24px", overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const showHeader = !prev || prev.senderId !== m.senderId;
          const isMine = m.senderId === currentUser.id;
          const senderName = isMine ? currentUser.name : otherPerson?.name;

          return (
            <MessageBubble
              key={m.id}
              message={m}
              isMine={isMine}
              senderName={senderName}
              showHeader={showHeader}
              onDelete={handleDeleteMessage}
              onEdit={handleEditMessage}
              onReply={setReplyTo}
              onForward={setForwardMessage}
              onReact={handleReact}
            />
          );
        })}
        <div ref={bottomRef} />
      </div>

      <MessageInput onSend={handleSend} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} />

      {/* Forward picker */}
      {forwardMessage && (
        <div
          onClick={() => setForwardMessage(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", zIndex: 40, display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 10, width: 340, maxWidth: "90vw", maxHeight: "70vh", display: "flex", flexDirection: "column", overflow: "hidden" }}
          >
            <div style={{ padding: "14px 16px", borderBottom: `1px solid ${theme.border}`, fontWeight: 700, fontSize: 15, color: theme.text }}>
              Forward message
            </div>
            <div style={{ padding: "10px 16px", fontSize: 12.5, color: theme.muted, borderBottom: `1px solid ${theme.border}` }}>
              "{forwardMessage.message.length > 80 ? forwardMessage.message.slice(0, 80) + "…" : forwardMessage.message}"
            </div>
            <div style={{ overflowY: "auto", flex: 1 }}>
              {allConversations.filter((c) => c.id !== conversation.id).length === 0 && (
                <div style={{ padding: 16, fontSize: 13, color: theme.muted }}>No other chats to forward to.</div>
              )}
              {allConversations.filter((c) => c.id !== conversation.id).map((c) => {
                const person = currentUser.role === "tutor" ? c.client : c.tutor;
                return (
                  <div
                    key={c.id}
                    onClick={() => confirmForward(c)}
                    style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", cursor: "pointer" }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = theme.hover)}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <div style={{
                      width: 32, height: 32, borderRadius: "50%", background: "#dcdfd8",
                      display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 12,
                    }}>
                      {person?.name?.[0]?.toUpperCase()}
                    </div>
                    <span style={{ fontSize: 13.5, color: theme.text }}>{person?.name}</span>
                  </div>
                );
              })}
            </div>
            <div style={{ padding: "10px 16px", borderTop: `1px solid ${theme.border}`, textAlign: "right" }}>
              <button
                onClick={() => setForwardMessage(null)}
                style={{ border: "none", background: "transparent", color: theme.muted, fontSize: 13, cursor: "pointer" }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
