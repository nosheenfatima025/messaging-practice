// Server-side Pusher client — used to push real-time events to browsers.
// This replaces the old Socket.IO server. Instead of a persistent connection,
// each API route can simply call pusher.trigger(channel, event, data) and
// Pusher's hosted service delivers it to whoever is subscribed.

const Pusher = require("pusher");

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID,
  key: process.env.NEXT_PUBLIC_PUSHER_KEY,
  secret: process.env.PUSHER_SECRET,
  cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER,
  useTLS: true,
});

module.exports = pusher;
