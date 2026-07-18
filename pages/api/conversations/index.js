// POST /api/conversations   -> create a new conversation between a tutor and a client
// GET  /api/conversations   -> get all conversations for the logged-in user (the inbox list)

const prisma = require("../../../lib/db");
const { verifyToken } = require("../../../lib/auth");

export default async function handler(req, res) {
  let currentUser;
  try {
    currentUser = verifyToken(req);
  } catch (err) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  if (req.method === "POST") {
    const { tutorId, clientId } = req.body;

    if (!tutorId || !clientId) {
      return res.status(400).json({ error: "tutorId and clientId are required" });
    }

    // check if a conversation already exists between this tutor and client
    let conversation = await prisma.conversation.findFirst({
      where: { tutorId: Number(tutorId), clientId: Number(clientId) },
      include: { tutor: true, client: true },
    });

    if (!conversation) {
      conversation = await prisma.conversation.create({
        data: { tutorId: Number(tutorId), clientId: Number(clientId) },
        include: { tutor: true, client: true },
      });
    }

    return res.status(201).json(conversation);
  }

  if (req.method === "GET") {
    // find every conversation where the logged-in user is either the tutor or the client
    const conversations = await prisma.conversation.findMany({
      where: {
        OR: [{ tutorId: currentUser.id }, { clientId: currentUser.id }],
      },
      include: { tutor: true, client: true },
      orderBy: { lastMessageTime: "desc" },
    });

    return res.status(200).json(conversations);
  }

  return res.status(405).json({ error: "Method not allowed" });
}
