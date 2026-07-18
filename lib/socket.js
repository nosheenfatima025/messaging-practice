// This creates ONE socket connection that the whole app shares.

import { io } from "socket.io-client";

let socket;

export function getSocket() {
  if (!socket) {
    socket = io(); // connects to the same server the page is loaded from
  }
  return socket;
}
