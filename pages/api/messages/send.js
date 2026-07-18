// POST /api/messages/send -> saves a new message in the database
// (The actual instant delivery happens through Socket.IO on the frontend,
//  this API's job is only to permanently save the message.)

const prisma = require("../../../lib/db");
const { verifyToken } = require("../../../lib/auth");

export default async function handler(req, res) {
  let currentUser;
  try {
    currentUser = verifyToken(req);
  } catch (err) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { conversationId, receiverId, message } = req.body;

  if (!conversationId || !receiverId || !message) {
    return res.status(400).json({ error: "conversationId, receiverId and message are required" });
  }

  const newMessage = await prisma.message.create({
    data: {
      conversationId: Number(conversationId),
      senderId: currentUser.id,
      receiverId: Number(receiverId),
      message,
    },
    include: { sender: true },
  });

  // also update the conversation's "last message" preview
  await prisma.conversation.update({
    where: { id: Number(conversationId) },
    data: {
      lastMessage: message,
      lastMessageTime: new Date(),
    },
  });

  return res.status(201).json(newMessage);
}
