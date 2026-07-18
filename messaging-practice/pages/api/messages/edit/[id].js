// PATCH /api/messages/edit/:id -> edits the text of a message (only the sender can do this)

const prisma = require("../../../../lib/db");
const { verifyToken } = require("../../../../lib/auth");
const pusher = require("../../../../lib/pusherServer");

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

  const { id } = req.query;
  const { message } = req.body;

  if (!message || !message.trim()) {
    return res.status(400).json({ error: "Message text is required" });
  }

  const existing = await prisma.message.findUnique({ where: { id: Number(id) } });

  if (!existing) {
    return res.status(404).json({ error: "Message not found" });
  }

  if (existing.senderId !== currentUser.id) {
    return res.status(403).json({ error: "You can only edit your own messages" });
  }

  const updated = await prisma.message.update({
    where: { id: Number(id) },
    data: { message: message.trim(), isEdited: true },
  });

  try {
    await pusher.trigger(`user-${existing.receiverId}`, "message_edited", {
      messageId: updated.id,
      conversationId: updated.conversationId,
      newText: updated.message,
    });
  } catch (err) {
    console.error("Pusher trigger failed (message_edited):", err);
  }

  return res.status(200).json(updated);
}
