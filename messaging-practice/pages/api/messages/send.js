// POST /api/messages/send -> saves a new message in the database,
// then pushes it to the receiver in real-time through Pusher.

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

  // push it to the receiver in real-time
  try {
    await pusher.trigger(`user-${receiverId}`, "receive_message", newMessage);
  } catch (err) {
    console.error("Pusher trigger failed (receive_message):", err);
  }

  return res.status(201).json(newMessage);
}
