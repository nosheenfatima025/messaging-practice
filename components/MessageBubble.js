import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { theme } from "../lib/theme";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

// One chat message, styled like Upwork's messaging module, with a
// WhatsApp-style hover menu (Reply / Copy / Forward / React / Edit / Delete).
export default function MessageBubble({
  message, isMine, senderName, showHeader,
  onDelete, onEdit, onReply, onForward, onReact,
}) {
  const [hover, setHover] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(message.message);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target) && triggerRef.current && !triggerRef.current.contains(e.target)) {
        setMenuOpen(false);
        setReactOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function renderTicks() {
    if (!isMine) return null;
    if (message.readStatus) return <span style={{ color: theme.green }}>✓✓</span>;
    if (message.deliveredStatus) return <span style={{ color: theme.muted }}>✓✓</span>;
    return <span style={{ color: theme.muted }}>✓</span>;
  }

  function saveEdit() {
    const trimmed = editText.trim();
    if (!trimmed) return;
    onEdit(message.id, trimmed);
    setEditing(false);
  }

  function copyMessage() {
    navigator.clipboard?.writeText(bodyText);
    setMenuOpen(false);
  }

  // Support a lightweight "reply quote" convention: if the message text
  // starts with a "> quoted line" it's shown as a small quote block above
  // the real text, instead of one long plain string.
  const lines = message.message.split("\n");
  const hasQuote = lines[0]?.startsWith("> ");
  const quoteText = hasQuote ? lines[0].slice(2) : null;
  const bodyText = hasQuote ? lines.slice(1).join("\n") : message.message;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: isMine ? "row-reverse" : "row",
        gap: 10,
        maxWidth: "78%",
        alignSelf: isMine ? "flex-end" : "flex-start",
        marginBottom: 2,
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => { setHover(false); }}
    >
      <div style={{
        width: 30, height: 30, borderRadius: "50%", flexShrink: 0, marginTop: 2,
        background: isMine ? "#1f2d1f" : "#dcdfd8",
        visibility: showHeader ? "visible" : "hidden",
      }} />

      <div style={{ display: "flex", flexDirection: "column", alignItems: isMine ? "flex-end" : "flex-start", gap: 2, position: "relative" }}>
        {showHeader && (
          <div style={{ fontSize: 12, color: theme.muted, display: "flex", gap: 8 }}>
            <b style={{ color: theme.text, fontWeight: 700 }}>{senderName}</b>
            <span>{dayjs(message.createdAt).format("h:mm A")}</span>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 4, position: "relative" }}>
          {isMine && (hover || menuOpen) && !editing && (
            <button
              ref={triggerRef}
              onClick={() => setMenuOpen((v) => !v)}
              title="Message options"
              style={{ ...triggerBtnStyle, order: -1 }}
            >
              ⌄
            </button>
          )}

          <div
            style={{
              maxWidth: 420,
              padding: editing ? 8 : "9px 13px",
              borderRadius: 12,
              background: isMine ? theme.bubbleMine : theme.bubbleGrey,
              fontSize: 13.5,
              lineHeight: 1.45,
            }}
          >
            {editing ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <input
                  autoFocus
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                  style={{ padding: 6, borderRadius: 6, border: `1px solid ${theme.border}`, fontSize: 13.5, fontFamily: theme.font }}
                />
                <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                  <button
                    onClick={() => { setEditing(false); setEditText(message.message); }}
                    style={{ fontSize: 12, border: "none", background: "transparent", color: theme.muted, cursor: "pointer" }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveEdit}
                    style={{ fontSize: 12, border: "none", background: theme.green, color: "#fff", borderRadius: 14, padding: "4px 12px", cursor: "pointer", fontWeight: 600 }}
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <>
                {hasQuote && (
                  <div style={{
                    borderLeft: `3px solid ${theme.green}`, background: "rgba(0,0,0,0.04)",
                    borderRadius: 6, padding: "4px 8px", marginBottom: 6, fontSize: 12, color: theme.muted,
                  }}>
                    {quoteText}
                  </div>
                )}
                <div style={{ color: theme.text, wordBreak: "break-word" }}>{bodyText}</div>
              </>
            )}
          </div>

          {!isMine && (hover || menuOpen) && !editing && (
            <button
              ref={triggerRef}
              onClick={() => setMenuOpen((v) => !v)}
              title="Message options"
              style={triggerBtnStyle}
            >
              ⌄
            </button>
          )}

          {menuOpen && (
            <div
              ref={menuRef}
              style={{
                position: "absolute", top: -6, [isMine ? "right" : "left"]: isMine ? "calc(100% + 2px)" : "calc(100% + 2px)",
                zIndex: 20, background: "#fff", border: `1px solid ${theme.border}`, borderRadius: 8,
                boxShadow: "0 6px 20px rgba(0,0,0,0.14)", minWidth: 160, overflow: "hidden",
              }}
            >
              {!reactOpen ? (
                <>
                  <MenuItem label="Reply" onClick={() => { onReply({ ...message, senderName }); setMenuOpen(false); }} />
                  <MenuItem label="Copy" onClick={copyMessage} />
                  <MenuItem label="React" onClick={() => setReactOpen(true)} />
                  <MenuItem label="Forward" onClick={() => { onForward({ ...message, senderName }); setMenuOpen(false); }} />
                  {isMine && <MenuItem label="Edit" onClick={() => { setEditing(true); setMenuOpen(false); }} />}
                  {isMine && <MenuItem label="Delete" danger onClick={() => { onDelete(message.id); setMenuOpen(false); }} />}
                </>
              ) : (
                <div style={{ display: "flex", gap: 4, padding: 8 }}>
                  {QUICK_REACTIONS.map((e) => (
                    <button
                      key={e}
                      onClick={() => { onReact(message.id, e); setMenuOpen(false); setReactOpen(false); }}
                      style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: 17 }}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {message.reaction && (
          <div style={{
            fontSize: 12, background: "#fff", border: `1px solid ${theme.border}`,
            borderRadius: 10, padding: "1px 6px", marginTop: -6,
          }}>
            {message.reaction}
          </div>
        )}

        {!editing && (message.isEdited || isMine) && (
          <div style={{ fontSize: 11, color: theme.muted, display: "flex", gap: 4, alignItems: "center" }}>
            {message.isEdited && <span style={{ fontStyle: "italic" }}>edited</span>}
            {renderTicks()}
          </div>
        )}
      </div>
    </div>
  );
}

function MenuItem({ label, onClick, danger }) {
  return (
    <div
      onClick={onClick}
      style={{ padding: "9px 14px", fontSize: 13, color: danger ? "#c0170c" : theme.text, cursor: "pointer" }}
      onMouseEnter={(e) => (e.currentTarget.style.background = theme.hover)}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      {label}
    </div>
  );
}

const triggerBtnStyle = {
  border: "none",
  background: "transparent",
  cursor: "pointer",
  fontSize: 13,
  width: 22,
  height: 22,
  borderRadius: "50%",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: theme.muted,
  flexShrink: 0,
};
