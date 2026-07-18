// PATCH /api/messages/read -> marks all messages in a conversation as read
// (called when the receiver opens the chat window)

const prisma = require("../../../lib/db");
const { verifyToken } = require("../../../lib/auth");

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

  const { conversationId } = req.body;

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

  return res.status(200).json({ success: true });
}
