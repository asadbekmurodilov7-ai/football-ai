"use client";

import { io, Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@shared/types";

type FbSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: FbSocket | null = null;

export function getSocket(): FbSocket {
  if (!socket) {
    const url =
      process.env.NEXT_PUBLIC_SERVER_URL || "http://localhost:3001";
    socket = io(url, {
      transports: ["websocket", "polling"],
      autoConnect: true,
    });
  }
  return socket;
}
