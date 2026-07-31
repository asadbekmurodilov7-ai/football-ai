// Football.ai o'yin serveri: Socket.io + authoritative tick loop.

// MUHIM: env eng birinchi yuklanishi kerak (gemini.ts import'idan oldin)
import "./env";

import { createServer } from "http";
import { Server } from "socket.io";
import { customAlphabet, nanoid } from "nanoid";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  FeedEntry,
  Team,
} from "../shared/types";
import { TICK_MS, DEFAULT_DURATION_SEC } from "../shared/constants";
import { Room } from "./room";
import { step, spaceAction, passAction } from "./engine";
import { parsePrompt } from "./gemini";

// Render/hosting PORT ni beradi; lokalda SERVER_PORT yoki 3001.
const PORT = Number(process.env.PORT || process.env.SERVER_PORT || 3001);
const genCode = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 4);

const rooms = new Map<string, Room>();
const socketToRoom = new Map<string, string>(); // socketId -> code

function channel(code: string) {
  return `room:${code}`;
}

// Jamoaga xos kanal — buyruq feed'i faqat shu jamoaga tarqaladi.
function teamChannel(code: string, team: Team) {
  return `room:${code}:${team}`;
}

const httpServer = createServer((req, res) => {
  // Oddiy salomatlik tekshiruvi
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Football.ai game server");
});

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: "*" },
});

function emitLobby(room: Room) {
  io.to(channel(room.code)).emit("lobby", {
    players: room.state.players,
    status: room.state.status,
  });
}

io.on("connection", (socket) => {
  // --- Ustoz: o'yin yaratish ---
  socket.on("host:create", (cb) => {
    let code = genCode();
    while (rooms.has(code)) code = genCode();
    const room = new Room(code);
    room.hostSocketId = socket.id;
    rooms.set(code, room);
    socket.join(channel(code));
    socketToRoom.set(socket.id, code);
    cb({ code });
    console.log(`[room] yaratildi: ${code}`);
  });

  // --- Ustoz ekrani mavjud xonaga ulanadi (masalan sahifa yangilanganda) ---
  socket.on("host:watch", ({ code }, cb) => {
    const room = rooms.get(code);
    if (!room) return cb({ ok: false, message: "Bunday kodli o'yin yo'q" });
    room.hostSocketId = socket.id;
    socket.join(channel(code));
    socketToRoom.set(socket.id, code);
    cb({ ok: true });
    emitLobby(room);
  });

  socket.on("host:start", ({ code, durationSec }) => {
    const room = rooms.get(code);
    if (!room) return;
    const humans = room.players.filter((p) => !p.isGK && !p.isBot).length;
    const outA = room.players.filter((p) => p.team === "A" && !p.isGK).length;
    const outB = room.players.filter((p) => p.team === "B" && !p.isGK).length;
    if (humans < 1) {
      socket.emit("error", { message: "Kamida 1 o'yinchi kerak" });
      return;
    }
    if (outA < 1 || outB < 1) {
      socket.emit("error", {
        message: "Har jamoada kamida 1 o'yinchi/bot bo'lishi kerak",
      });
      return;
    }
    room.start(durationSec || DEFAULT_DURATION_SEC);
    emitLobby(room);
    console.log(`[room] ${code} boshlandi (${humans} o'yinchi)`);
  });

  // --- Ustoz: har jamoaga bot soni (faqat lobby'da) ---
  socket.on("host:setBots", ({ code, perTeam }) => {
    const room = rooms.get(code);
    if (!room) return;
    if (room.state.status !== "lobby") return;
    room.setBotsPerTeam(perTeam);
    emitLobby(room);
  });

  // --- Ustoz: bot qiyinlik darajasi ---
  socket.on("host:setBotLevel", ({ code, level }) => {
    const room = rooms.get(code);
    if (!room) return;
    room.botLevel = Math.max(1, Math.min(3, Math.round(level) || 2));
    emitLobby(room);
  });

  socket.on("host:stop", ({ code }) => {
    const room = rooms.get(code);
    if (!room) return;
    room.stop();
    emitLobby(room);
  });

  // --- O'quvchi: kod bilan qo'shilish ---
  socket.on("player:join", ({ code, name }, cb) => {
    const room = rooms.get(code);
    if (!room) return cb({ ok: false, message: "Bunday kodli o'yin topilmadi" });
    if (room.state.status !== "lobby") {
      return cb({ ok: false, message: "O'yin allaqachon boshlangan" });
    }
    const player = room.addPlayer(name, socket.id);
    socket.join(channel(code));
    socket.join(teamChannel(code, player.team));
    socketToRoom.set(socket.id, code);
    cb({
      ok: true,
      playerId: player.id,
      team: player.team,
      number: player.number,
    });
    emitLobby(room);
    console.log(`[room] ${code}: ${player.name} qo'shildi (${player.team}#${player.number})`);
  });

  // --- O'quvchi: uzilgandan keyin qayta ulanish ---
  socket.on("player:rejoin", ({ code, playerId }, cb) => {
    const room = rooms.get(code);
    if (!room) return cb({ ok: false });
    const player = room.getPlayer(playerId);
    if (!player || player.isGK || player.isBot) return cb({ ok: false });
    room.attachSocket(playerId, socket.id);
    socket.join(channel(code));
    socket.join(teamChannel(code, player.team));
    socketToRoom.set(socket.id, code);
    cb({
      ok: true,
      playerId,
      team: player.team,
      number: player.number,
    });
    emitLobby(room);
    console.log(`[room] ${code}: ${player.name} qayta ulandi`);
  });

  // --- O'quvchi: prompt yuborish ---
  socket.on("player:prompt", async ({ code, text }) => {
    const room = rooms.get(code);
    if (!room) return;
    const playerId = room.playerBySocket.get(socket.id);
    if (!playerId) return;
    const player = room.getPlayer(playerId);
    if (!player) return;
    if (room.state.status !== "playing") {
      socket.emit("action:result", {
        ok: false,
        message: "O'yin hali boshlanmagan",
      });
      return;
    }

    const teammates = room.players
      .filter((p) => p.team === player.team && p.id !== player.id)
      .map((p) => p.number)
      .sort((a, b) => a - b);

    try {
      const { action, source } = await parsePrompt(text, {
        number: player.number,
        teamName: player.team,
        teammateNumbers: teammates,
      });
      room.setOrder(playerId, action);
      const message = describe(action, source);
      socket.emit("action:result", {
        ok: true,
        action,
        message,
      });

      // Jamoa aloqasi: buyruqni faqat jamoadoshlarga (va ustozga) ko'rsatamiz.
      // Raqib jamoa bu feed'ni umuman olmaydi.
      const entry: FeedEntry = {
        id: nanoid(8),
        playerId,
        team: player.team,
        number: player.number,
        name: player.name,
        text: text.slice(0, 120),
        message,
        ts: Date.now(),
      };
      io.to(teamChannel(code, player.team)).emit("team:feed", entry);
      if (room.hostSocketId) {
        io.to(room.hostSocketId).emit("team:feed", entry);
      }
    } catch (err) {
      socket.emit("action:result", {
        ok: false,
        message: "Buyruqni tushunib bo'lmadi",
      });
    }
  });

  // --- O'quvchi: klaviatura/touch harakati (+ sprint) ---
  socket.on("player:input", ({ code, dx, dy, sprint }) => {
    const room = rooms.get(code);
    if (!room) return;
    const playerId = room.playerBySocket.get(socket.id);
    if (!playerId) return;
    room.setInput(playerId, dx, dy, !!sprint);
  });

  // --- O'quvchi: SPACE (zarba / tortib olish / olish) ---
  socket.on("player:space", ({ code }) => {
    const room = rooms.get(code);
    if (!room) return;
    const playerId = room.playerBySocket.get(socket.id);
    if (!playerId) return;
    spaceAction(room, playerId);
  });

  // --- O'quvchi: PAS (oldindagi jamoadoshga) ---
  socket.on("player:pass", ({ code }) => {
    const room = rooms.get(code);
    if (!room) return;
    const playerId = room.playerBySocket.get(socket.id);
    if (!playerId) return;
    passAction(room, playerId);
  });

  socket.on("disconnect", () => {
    const code = socketToRoom.get(socket.id);
    socketToRoom.delete(socket.id);
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;
    if (room.hostSocketId === socket.id) room.hostSocketId = null;

    const playerId = room.detachSocket(socket.id);
    if (playerId) {
      // O'yin ketayotgan bo'lsa o'yinchini SAQLAYMIZ — socket qayta ulanib
      // davom etishi mumkin. Lobby/finished'da esa butunlay olib tashlaymiz.
      if (room.state.status !== "playing") {
        room.removePlayer(playerId);
      } else {
        // Uzilgan o'yinchi cheksiz yugurib ketmasligi uchun harakatni to'xtatamiz
        room.setInput(playerId, 0, 0);
        room.setOrder(playerId, { type: "stop" });
      }
      emitLobby(room);
    }
    // Bo'sh xonani tozalash (hech kim ulanmagan)
    if (room.isEmpty()) {
      rooms.delete(code);
      console.log(`[room] ${code} bo'shadi va o'chirildi`);
    }
  });
});

function describe(
  action: { type: string; direction?: string; targetNumber?: number },
  source: string
): string {
  const src = source === "keyword" ? "🔤" : source === "ai" ? "🤖" : "•";
  const dirUz: Record<string, string> = {
    up: "tepaga",
    down: "pastga",
    left: "chapga",
    right: "o'ngga",
    goal: "darvoza tomon",
    own_goal: "himoyaga",
    ball: "top tomon",
  };
  switch (action.type) {
    case "move":
      return `${src} Yurish: ${dirUz[action.direction ?? "ball"] ?? action.direction}`;
    case "pass":
      return `${src} Uzatish → ${action.targetNumber}-raqam`;
    case "shoot":
      return `${src} Zarba!`;
    case "stop":
      return `${src} To'xtash`;
    default:
      return src;
  }
}

// --- Tick loop ---
// Fizika 30 FPS (TICK_MS) da hisoblanadi, ammo holatni tarmoqqa ~20 FPS da
// yuboramiz: client pozitsiyalarni interpolatsiya qiladi, shu sabab silliq
// ko'rinadi, lekin CPU/trafik sezilarli kamayadi (ko'p o'yinchi uchun zaxira).
const BROADCAST_MS = 50; // ~20 FPS tarmoq
let last = Date.now();
let lastBroadcast = 0;
setInterval(() => {
  const now = Date.now();
  const dt = now - last;
  last = now;

  const broadcast = now - lastBroadcast >= BROADCAST_MS;
  if (broadcast) lastBroadcast = now;

  for (const room of rooms.values()) {
    if (room.state.status === "playing") step(room, dt);
    // Match hodisalari (gol/boshlanish/tugash) — darhol yuboramiz
    if (room.pendingEvents.length > 0) {
      for (const ev of room.pendingEvents) {
        io.to(channel(room.code)).emit("match:event", ev);
      }
      room.pendingEvents = [];
    }
    // Bo'sh bo'lmasa holatni yuboramiz (lobby'da ham maydonni ko'rsatish uchun)
    if (broadcast && (room.state.players.length > 0 || room.hostSocketId)) {
      io.to(channel(room.code)).emit("state", room.state);
    }
  }
}, TICK_MS);

httpServer.listen(PORT, () => {
  console.log(`⚽ Football.ai server: http://localhost:${PORT}`);
});
