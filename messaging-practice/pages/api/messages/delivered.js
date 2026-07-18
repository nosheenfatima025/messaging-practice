// PATCH /api/messages/delivered -> marks one message as delivered
// (called automatically the moment the receiver's browser gets it),
// then notifies the sender in real-time so their tick turns grey-double.

const prisma = require("../../../lib/db");
const { verifyToken } = require("../../../lib/auth");
const pusher = require("../../../lib/pusherServer");

export default async function handler(req, res) {
  try {
    verifyToken(req);
  } catch (err) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  if (req.method !== "PATCH") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { messageId, senderId } = req.body;

  if (!messageId || !senderId) {
    return res.status(400).json({ error: "messageId and senderId are required" });
  }

  try {
    await prisma.message.update({
      where: { id: Number(messageId) },
      data: { deliveredStatus: true },
    });
  } catch (err) {
    console.error("Could not mark delivered:", err.message);
  }

  try {
    await pusher.trigger(`user-${senderId}`, "message_delivered", {
      messageId: Number(messageId),
      senderId: Number(senderId),
    });
  } catch (err) {
    console.error("Pusher trigger failed (message_delivered):", err);
  }

  return res.status(200).json({ success: true });
}
