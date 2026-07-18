import { useState } from "react";
import dayjs from "dayjs";
import { theme } from "../lib/theme";

export default function ConversationList({
  conversations, currentUser, onSelect, activeId, unreadCounts = {},
  favorites = [], onToggleFavorite, fullWidth = false,
}) {
  const [filter, setFilter] = useState("all"); // "all" | "unread" | "favorites"

  function selectFilter(name) {
    setFilter((prev) => (prev === name ? "all" : name));
  }

  const visibleConversations = conversations.filter((conv) => {
    if (filter === "unread") return (unreadCounts[conv.id] || 0) > 0;
    if (filter === "favorites") return favorites.includes(conv.id);
    return true;
  });

  return (
    <div style={{
      flex: fullWidth ? 1 : "0 0 300px",
      borderRight: fullWidth ? "none" : `1px solid ${theme.border}`,
      overflowY: "auto", background: "#fff", minWidth: 0,
    }}>
      <div style={{ padding: "16px 16px 12px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h1 style={{ fontSize: 20, margin: 0, fontWeight: 700, color: theme.text }}>Messages</h1>
        <span style={{ fontSize: 15, color: theme.muted }}>🔍</span>
      </div>
      <div style={{ display: "flex", gap: 8, padding: "0 16px 12px", borderBottom: `1px solid ${theme.border}` }}>
        <span
          onClick={() => selectFilter("unread")}
          style={filter === "unread" ? chipStyleActive : chipStyle}
        >
          Unread
        </span>
        <span
          onClick={() => selectFilter("favorites")}
          style={filter === "favorites" ? chipStyleActive : chipStyle}
        >
          Favorites
        </span>
      </div>

      {visibleConversations.length === 0 && (
        <div style={{ padding: "24px 16px", fontSize: 13, color: theme.muted, textAlign: "center" }}>
          {filter === "unread" && "No unread chats."}
          {filter === "favorites" && "No favorite chats yet. Hover a chat and tap the star to add one."}
        </div>
      )}

      {visibleConversations.map((conv) => {
        const otherPerson = currentUser.role === "tutor" ? conv.client : conv.tutor;
        const unread = unreadCounts[conv.id] || 0;
        const isActive = activeId === conv.id;
        const isFavorite = favorites.includes(conv.id);

        return (
          <div
            key={conv.id}
            onClick={() => onSelect(conv)}
            style={{
              padding: "12px 16px",
              cursor: "pointer",
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              background: isActive ? theme.active : "#fff",
              borderBottom: "1px solid #f1efe9",
              position: "relative",
            }}
            onMouseEnter={(e) => {
              if (!isActive) e.currentTarget.style.background = theme.hover;
              const star = e.currentTarget.querySelector(".star-btn");
              if (star) star.style.opacity = 1;
            }}
            onMouseLeave={(e) => {
              if (!isActive) e.currentTarget.style.background = "#fff";
              const star = e.currentTarget.querySelector(".star-btn");
              if (star && !isFavorite) star.style.opacity = 0;
            }}
          >
            <div style={{
              width: 38, height: 38, borderRadius: "50%", background: "#dcdfd8",
              color: "#3a3f38", display: "flex", alignItems: "center", justifyContent: "center",
              fontWeight: 700, fontSize: 12, flexShrink: 0,
            }}>
              {otherPerson?.name?.[0]?.toUpperCase()}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                <span style={{
                  fontWeight: 700, fontSize: 13.5, color: theme.text,
                  whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                }}>
                  {otherPerson?.name}
                </span>
                {conv.lastMessageTime && (
                  <span style={{ fontSize: 11.5, color: theme.muted, flexShrink: 0 }}>
                    {dayjs(conv.lastMessageTime).format("h:mm A")}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 2, gap: 6 }}>
                <span style={{
                  fontSize: 12.5,
                  color: unread > 0 ? theme.text : theme.muted,
                  fontWeight: unread > 0 ? 600 : 400,
                  whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                }}>
                  {conv.lastMessage || "No messages yet"}
                </span>
                {unread > 0 && (
                  <span style={{
                    background: theme.green, color: "#fff", borderRadius: 9,
                    minWidth: 18, height: 18, fontSize: 11, fontWeight: 700,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    padding: "0 5px", flexShrink: 0,
                  }}>
                    {unread}
                  </span>
                )}
              </div>
            </div>

            <button
              className="star-btn"
              onClick={(e) => { e.stopPropagation(); onToggleFavorite(conv.id); }}
              title={isFavorite ? "Remove from favorites" : "Add to favorites"}
              style={{
                border: "none", background: "transparent", cursor: "pointer",
                fontSize: 14, flexShrink: 0, padding: 2,
                color: isFavorite ? "#e0a913" : theme.muted,
                opacity: isFavorite ? 1 : 0,
                transition: "opacity .1s",
              }}
            >
              {isFavorite ? "★" : "☆"}
            </button>
          </div>
        );
      })}
    </div>
  );
}

const chipStyle = {
  border: `1px solid ${theme.border}`,
  borderRadius: 16,
  padding: "5px 12px",
  fontSize: 12.5,
  color: theme.text,
  cursor: "pointer",
  userSelect: "none",
};

const chipStyleActive = {
  ...chipStyle,
  background: theme.green,
  borderColor: theme.green,
  color: "#fff",
  fontWeight: 600,
};
