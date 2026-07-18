// This is a custom server. Instead of "next dev", we run this file.
// It does two things at once:
//   1. Runs the normal Next.js app (all your pages and /api routes)
//   2. Attaches Socket.IO to the SAME server, for real-time messaging

require("dotenv").config();
const { createServer } = require("http");
const next = require("next");
const { Server } = require("socket.io");
const { PrismaClient } = require("@prisma/client");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();
const PORT = process.env.PORT || 3000;
const prisma = new PrismaClient();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));

  const io = new Server(httpServer, {
    cors: { origin: "*" },
  });

  io.on("connection", (socket) => {
    console.log("A user connected:", socket.id);

    // 1. JOIN ROOM — every user joins a "room" named after their own user id.
    socket.on("join_room", (userId) => {
      socket.join(`user_${userId}`);
      console.log(`User ${userId} joined their room`);
    });

    // 2. SEND MESSAGE — instantly push the message to the receiver.
    //    (Saving to the database already happened in the API route before this is emitted.)
    socket.on("send_message", (data) => {
      io.to(`user_${data.receiverId}`).emit("receive_message", data);
    });

    // 3. MESSAGE DELIVERED — the receiver's browser confirms it actually got the message.
    //    We update the DB here, then tell the sender to turn the tick blue-grey (double tick).
    socket.on("message_delivered", async (data) => {
      // data = { messageId, senderId }
      try {
        await prisma.message.update({
          where: { id: data.messageId },
          data: { deliveredStatus: true },
        });
      } catch (err) {
        console.log("Could not mark delivered:", err.message);
      }
      io.to(`user_${data.senderId}`).emit("message_delivered", data);
    });

    // 4. MESSAGE READ — triggered when a user opens a conversation and reads messages
    socket.on("message_read", (data) => {
      // data = { conversationId, readerId, senderId }
      io.to(`user_${data.senderId}`).emit("message_read", data);
    });

    // 5. EDIT MESSAGE — tell the other participant the message text was changed
    socket.on("edit_message", (data) => {
      // data = { messageId, conversationId, newText, otherUserId }
      io.to(`user_${data.otherUserId}`).emit("message_edited", data);
    });

    // 6. DELETE MESSAGE — tell the other participant to remove this message live too
    socket.on("delete_message", (data) => {
      // data = { messageId, conversationId, otherUserId }
      io.to(`user_${data.otherUserId}`).emit("message_deleted", data);
    });

    // 7. DELETE CONVERSATION — tell the other participant the whole chat was deleted
    socket.on("delete_conversation", (data) => {
      // data = { conversationId, otherUserId }
      io.to(`user_${data.otherUserId}`).emit("conversation_deleted", data);
    });

    // 8. DISCONNECT
    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });

  httpServer.listen(PORT, () => {
    console.log(`> Server ready on http://localhost:${PORT}`);
  });
});
