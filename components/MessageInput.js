import { useEffect, useRef, useState } from "react";
import { theme } from "../lib/theme";

const EMOJIS = [
  "😀", "😂", "😍", "😊", "🙂", "😉", "😢", "😮", "😡", "👍",
  "👎", "🙏", "👏", "🔥", "🎉", "❤️", "💯", "✅", "❌", "🤔",
];

export default function MessageInput({ onSend, replyTo, onCancelReply }) {
  const [text, setText] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const pickerRef = useRef(null);
  const emojiBtnRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (
        pickerRef.current && !pickerRef.current.contains(e.target) &&
        emojiBtnRef.current && !emojiBtnRef.current.contains(e.target)
      ) {
        setShowEmoji(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function handleSend() {
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
    setShowEmoji(false);
  }

  function insertEmoji(emoji) {
    setText((prev) => prev + emoji);
    inputRef.current?.focus();
  }

  return (
    <div style={{ borderTop: `1px solid ${theme.border}`, padding: "12px 20px 16px", background: "#fff" }}>
      {replyTo && (
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          background: theme.hover, borderLeft: `3px solid ${theme.green}`, borderRadius: 6,
          padding: "6px 10px", marginBottom: 8,
        }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: theme.green }}>
              Replying to {replyTo.senderName}
            </div>
            <div style={{
              fontSize: 12.5, color: theme.muted, whiteSpace: "nowrap",
              overflow: "hidden", textOverflow: "ellipsis", maxWidth: 400,
            }}>
              {replyTo.message}
            </div>
          </div>
          <button
            onClick={onCancelReply}
            style={{ border: "none", background: "transparent", cursor: "pointer", color: theme.muted, fontSize: 14, flexShrink: 0 }}
            title="Cancel reply"
          >
            ✕
          </button>
        </div>
      )}

      <input
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleSend()}
        placeholder="Send a message…"
        style={{
          width: "100%", border: "none", outline: "none", fontSize: 13.5,
          padding: "6px 2px", fontFamily: theme.font, color: theme.text,
        }}
      />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
        <div style={{ display: "flex", gap: 14, color: theme.muted, fontSize: 15, position: "relative" }}>
          <span title="Formatting">Aa</span>
          <span title="Attach file" style={{ cursor: "pointer" }}>📎</span>
          <span
            ref={emojiBtnRef}
            title="Emoji"
            onClick={() => setShowEmoji((v) => !v)}
            style={{ cursor: "pointer" }}
          >
            🙂
          </span>

          {showEmoji && (
            <div
              ref={pickerRef}
              style={{
                position: "absolute", bottom: 26, left: 30, zIndex: 20,
                background: "#fff", border: `1px solid ${theme.border}`, borderRadius: 10,
                boxShadow: "0 6px 20px rgba(0,0,0,0.12)", padding: 10,
                display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4, width: 190,
              }}
            >
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  onClick={() => insertEmoji(e)}
                  style={{
                    border: "none", background: "transparent", cursor: "pointer",
                    fontSize: 18, padding: 4, borderRadius: 6,
                  }}
                  onMouseEnter={(ev) => (ev.currentTarget.style.background = theme.hover)}
                  onMouseLeave={(ev) => (ev.currentTarget.style.background = "transparent")}
                >
                  {e}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={handleSend}
          title="Send"
          style={{
            width: 32, height: 32, borderRadius: 6, background: theme.green,
            color: "#fff", border: "none", cursor: "pointer", fontSize: 14,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          ➤
        </button>
      </div>
    </div>
  );
}
