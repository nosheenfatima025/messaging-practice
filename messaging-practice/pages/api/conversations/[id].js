// GET    /api/conversations/:id  -> get details of one specific conversation
// DELETE /api/conversations/:id  -> delete the whole conversation and all its messages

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

  const { id } = req.query;

  if (req.method === "GET") {
    const conversation = await prisma.conversation.findUnique({
      where: { id: Number(id) },
      include: { tutor: true, client: true },
    });

    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    return res.status(200).json(conversation);
  }

  if (req.method === "DELETE") {
    const conversation = await prisma.conversation.findUnique({ where: { id: Number(id) } });

    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    // only the two people inside this conversation can delete it
    if (conversation.tutorId !== currentUser.id && conversation.clientId !== currentUser.id) {
      return res.status(403).json({ error: "Not allowed" });
    }

    // delete all messages inside it first, then the conversation itself
    await prisma.message.deleteMany({ where: { conversationId: Number(id) } });
    await prisma.conversation.delete({ where: { id: Number(id) } });

    const otherUserId = conversation.tutorId === currentUser.id ? conversation.clientId : conversation.tutorId;
    try {
      await pusher.trigger(`user-${otherUserId}`, "conversation_deleted", {
        conversationId: Number(id),
      });
    } catch (err) {
      console.error("Pusher trigger failed (conversation_deleted):", err);
    }

    return res.status(200).json({ success: true, deletedId: Number(id) });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
