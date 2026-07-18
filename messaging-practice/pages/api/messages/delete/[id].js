// DELETE /api/messages/:id -> deletes one message (only the sender is allowed to delete it)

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

  if (req.method !== "DELETE") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { id } = req.query;

  const message = await prisma.message.findUnique({ where: { id: Number(id) } });

  if (!message) {
    return res.status(404).json({ error: "Message not found" });
  }

  // only the person who sent the message can delete it
  if (message.senderId !== currentUser.id) {
    return res.status(403).json({ error: "You can only delete your own messages" });
  }

  await prisma.message.delete({ where: { id: Number(id) } });

  try {
    await pusher.trigger(`user-${message.receiverId}`, "message_deleted", {
      messageId: Number(id),
      conversationId: message.conversationId,
    });
  } catch (err) {
    console.error("Pusher trigger failed (message_deleted):", err);
  }

  return res.status(200).json({ success: true, deletedId: Number(id) });
}
