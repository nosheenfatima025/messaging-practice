// PATCH /api/messages/read -> marks all messages in a conversation as read
// (called when the receiver opens the chat window), then notifies the
// sender in real-time so their tick turns green.

const prisma = require("../../../lib/db");
const { verifyToken } = require("../../../lib/auth");
const pusher = require("../../../lib/pusherServer");

export default async function handler(req, res) {
  let currentUser;
  try {
    currentUser = verifyToken(req);
  } catch (err) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  if (req.method !== "PATCH") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { conversationId, senderId } = req.body;

  if (!conversationId) {
    return res.status(400).json({ error: "conversationId is required" });
  }

  // mark every message in this conversation as read, where the current user is the receiver
  await prisma.message.updateMany({
    where: {
      conversationId: Number(conversationId),
      receiverId: currentUser.id,
      readStatus: false,
    },
    data: { readStatus: true },
  });

  // let the sender know in real-time, so their tick turns green immediately
  if (senderId) {
    try {
      await pusher.trigger(`user-${senderId}`, "message_read", {
        conversationId: Number(conversationId),
        readerId: currentUser.id,
        senderId: Number(senderId),
      });
    } catch (err) {
      console.error("Pusher trigger failed (message_read):", err);
    }
  }

  return res.status(200).json({ success: true });
}
