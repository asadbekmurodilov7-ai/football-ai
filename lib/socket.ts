"use client";

import { io, Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@shared/types";

type FbSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: FbSocket | null = null;

// Server manzili: lokalda .env.local (localhost) ustunlik qiladi;
// productionda env berilmasa — Render'dagi o'yin serveri ishlatiladi.
const DEFAULT_SERVER_URL = "https://football-ai-server-yd7j.onrender.com";

export function getSocket(): FbSocket {
  if (!socket) {
    const url =
      process.env.NEXT_PUBLIC_SERVER_URL || DEFAULT_SERVER_URL;
    socket = io(url, {
      transports: ["websocket", "polling"],
      autoConnect: true,
    });
  }
  return socket;
}
