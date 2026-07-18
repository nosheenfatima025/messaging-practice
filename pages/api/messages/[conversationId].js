// GET /api/messages/:conversationId -> loads full chat history for one conversation

const prisma = require("../../../lib/db");
const { verifyToken } = require("../../../lib/auth");

export default async function handler(req, res) {
  try {
    verifyToken(req);
  } catch (err) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { conversationId } = req.query;

  const messages = await prisma.message.findMany({
    where: { conversationId: Number(conversationId) },
    orderBy: { createdAt: "asc" },
  });

  return res.status(200).json(messages);
}
