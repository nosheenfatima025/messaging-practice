// This creates ONE Pusher connection that the whole app shares —
// same idea as the old getSocket() helper, just backed by Pusher
// instead of a self-hosted Socket.IO server.

import Pusher from "pusher-js";

let pusherClient;

export function getPusherClient() {
  if (!pusherClient) {
    pusherClient = new Pusher(process.env.NEXT_PUBLIC_PUSHER_KEY, {
      cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER,
    });
  }
  return pusherClient;
}

// Every user "joins their own room" by subscribing to a channel named
// after their user id — exactly like socket.join(`user_${id}`) before.
export function subscribeToUserChannel(userId) {
  const pusher = getPusherClient();
  return pusher.subscribe(`user-${userId}`);
}
