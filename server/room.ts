// Bitta o'yin xonasi: o'yinchilar, jamoalar, raqamlar, holat.
// Fizika (harakat/top/gol) engine.ts da; bu yerda faqat holat va boshqaruv.

import { nanoid } from "nanoid";
import type { ClientAction, GameState, Player, Team } from "../shared/types";
import {
  FIELD_W,
  FIELD_H,
  TEAM_SIZE,
  GK_X_OFFSET,
  DEFAULT_DURATION_SEC,
  STAMINA_MAX,
  TEAM_NAMES,
  KICKOFF_COUNTDOWN_MS,
} from "../shared/constants";

// Match hodisasi (gol/boshlanish/tugash) — index tick loop uni yuboradi
export interface MatchEvent {
  kind: "goal" | "start" | "end";
  text: string;
  team?: Team;
  ts: number;
}

// Server-ichki qo'shimcha ma'lumot (mijozga yuborilmaydi)
interface PlayerExtra {
  order: ClientAction; // joriy buyruq (harakat yoki bajarilishi kutilayotgan kick)
  home: { x: number; y: number }; // kickoff/gol reset joyi
  input?: { dx: number; dy: number }; // klaviatura harakat vektori (bo'lsa order'dan ustun)
  sprint?: boolean; // Shift bosilganmi
}

export class Room {
  code: string;
  hostSocketId: string | null = null;
  // playerId -> socketId (kim qaysi ulanishda)
  socketByPlayer = new Map<string, string>();
  playerBySocket = new Map<string, string>();
  extras = new Map<string, PlayerExtra>();

  // top egaligi cooldown (kickdan keyin kicker darhol qayta olmasin)
  ballCooldown = 0;
  lastKicker: string | null = null;

  // Tepilgan top "havoda" — shu tick soni davomida maydon o'yinchisi uni ushlay olmaydi
  kickImmune = 0;
  // Tortib olish (tackle) cooldown'i — egalik almashgach qisqa vaqt tinchlik
  tackleCooldown = 0;
  // Topni oxirgi marta boy bergan o'yinchi va uni qaytarib ololmaydigan vaqt
  lastLoser: string | null = null;
  loserLock = 0;
  // Top holatining qisqa tarixi (darvozabon reaksiya kechikishi uchun)
  ballTrail: { x: number; y: number }[] = [];

  // Navbatdagi kickoff'ni kim boshlaydi (haqiqiy futboldek: gol yegan jamoa boshlaydi)
  kickoffTeam: Team = Math.random() < 0.5 ? "A" : "B";

  // Bot qiyinlik darajasi: 1=oson, 2=o'rta, 3=qiyin
  botLevel = 2;
  // Top egasi harakatsiz turgan tick soni (muzlashning oldini olish uchun)
  ownerStillTicks = 0;
  // Yuborilishi kutilayotgan match hodisalari (index drain qiladi)
  pendingEvents: MatchEvent[] = [];

  state: GameState;

  constructor(code: string) {
    this.code = code;
    this.state = {
      code,
      status: "lobby",
      players: [],
      ball: { x: FIELD_W / 2, y: FIELD_H / 2, vx: 0, vy: 0, ownerId: null },
      score: { A: 0, B: 0 },
      timeLeftMs: DEFAULT_DURATION_SEC * 1000,
      countdownMs: 0,
      field: { w: FIELD_W, h: FIELD_H },
      winner: null,
    };
    this.addGoalkeepers();
  }

  get players(): Player[] {
    return this.state.players;
  }

  // Har jamoaga bitta avtomatik darvozabon (#1). O'quvchilar #2 dan boshlanadi.
  private addGoalkeepers() {
    for (const team of ["A", "B"] as Team[]) {
      const home = {
        x: team === "A" ? GK_X_OFFSET : FIELD_W - GK_X_OFFSET,
        y: FIELD_H / 2,
      };
      const gk: Player = {
        id: nanoid(8),
        name: "Darvozabon",
        team,
        number: 1,
        x: home.x,
        y: home.y,
        vx: 0,
        vy: 0,
        hasBall: false,
        isGK: true,
      };
      this.players.push(gk);
      this.extras.set(gk.id, { order: { type: "stop" }, home });
    }
  }

  private teamCount(team: Team): number {
    return this.players.filter((p) => p.team === team).length;
  }

  private nextNumber(team: Team): number {
    const used = new Set(
      this.players.filter((p) => p.team === team).map((p) => p.number)
    );
    let n = 1;
    while (used.has(n)) n++;
    return n;
  }

  // Formatsiya: A chap yarmda (o'ng darvozaga hujum), B o'ng yarmda.
  private homeFor(team: Team, slot: number): { x: number; y: number } {
    const rows = Math.max(3, TEAM_SIZE);
    const y = (FIELD_H * (slot + 1)) / (rows + 1);
    // slot bo'yicha chuqurlikni biroz o'zgartiramiz (bir chiziqda turmasin)
    const depth = 0.18 + (slot % 3) * 0.09; // 0.18..0.36
    const x = team === "A" ? FIELD_W * depth : FIELD_W * (1 - depth);
    return { x, y };
  }

  addPlayer(name: string, socketId: string): Player {
    // Kichikroq jamoaga qo'shamiz (balans)
    const team: Team = this.teamCount("A") <= this.teamCount("B") ? "A" : "B";
    const number = this.nextNumber(team);
    // Slot — darvozabonsiz o'yinchilar soni (formatsiya uchun)
    const slot = this.players.filter((p) => p.team === team && !p.isGK).length;
    const home = this.homeFor(team, slot);

    const player: Player = {
      id: nanoid(8),
      name: name.slice(0, 20) || `O'yinchi ${number}`,
      team,
      number,
      x: home.x,
      y: home.y,
      vx: 0,
      vy: 0,
      hasBall: false,
      goals: 0,
      stamina: STAMINA_MAX,
    };
    this.players.push(player);
    this.extras.set(player.id, { order: { type: "stop" }, home });
    this.socketByPlayer.set(player.id, socketId);
    this.playerBySocket.set(socketId, player.id);
    return player;
  }

  // --- AI botlar (maydon o'yinchilari) ---
  countBots(team: Team): number {
    return this.players.filter((p) => p.team === team && p.isBot).length;
  }

  addBot(team: Team): Player {
    const number = this.nextNumber(team);
    const slot = this.players.filter((p) => p.team === team && !p.isGK).length;
    const home = this.homeFor(team, slot);
    const bot: Player = {
      id: nanoid(8),
      name: "AI bot",
      team,
      number,
      x: home.x,
      y: home.y,
      vx: 0,
      vy: 0,
      hasBall: false,
      isBot: true,
      goals: 0,
      stamina: STAMINA_MAX,
    };
    this.players.push(bot);
    this.extras.set(bot.id, { order: { type: "stop" }, home });
    return bot;
  }

  private removeLastBot(team: Team): boolean {
    const bots = this.players.filter((p) => p.team === team && p.isBot);
    if (bots.length === 0) return false;
    this.removePlayer(bots[bots.length - 1].id);
    return true;
  }

  // Har jamoada aynan `perTeam` ta bot bo'lishini ta'minlaydi (0..5).
  setBotsPerTeam(perTeam: number) {
    const n = Math.max(0, Math.min(5, Math.round(perTeam) || 0));
    for (const team of ["A", "B"] as Team[]) {
      while (this.countBots(team) < n) this.addBot(team);
      while (this.countBots(team) > n) this.removeLastBot(team);
    }
  }

  // O'yinchini butunlay o'chirish (lobby'da chiqib ketsa yoki bot olib tashlansa)
  removePlayer(playerId: string): boolean {
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx < 0) return false;
    this.players.splice(idx, 1);
    this.extras.delete(playerId);
    const sock = this.socketByPlayer.get(playerId);
    if (sock) this.playerBySocket.delete(sock);
    this.socketByPlayer.delete(playerId);
    if (this.state.ball.ownerId === playerId) this.state.ball.ownerId = null;
    return true;
  }

  // Socket ulanishini o'yinchidan uzadi (o'yinchi obyekti saqlanadi — qayta ulanishi mumkin)
  detachSocket(socketId: string): string | null {
    const playerId = this.playerBySocket.get(socketId);
    if (!playerId) return null;
    this.playerBySocket.delete(socketId);
    if (this.socketByPlayer.get(playerId) === socketId) {
      this.socketByPlayer.delete(playerId);
    }
    return playerId;
  }

  // Qayta ulangan socketni mavjud o'yinchiga bog'laydi
  attachSocket(playerId: string, socketId: string) {
    const old = this.socketByPlayer.get(playerId);
    if (old) this.playerBySocket.delete(old);
    this.socketByPlayer.set(playerId, socketId);
    this.playerBySocket.set(socketId, playerId);
  }

  getPlayer(id: string): Player | undefined {
    return this.players.find((p) => p.id === id);
  }

  getExtra(id: string): PlayerExtra | undefined {
    return this.extras.get(id);
  }

  setOrder(playerId: string, action: ClientAction) {
    const extra = this.extras.get(playerId);
    if (extra) extra.order = action;
  }

  pushEvent(kind: MatchEvent["kind"], text: string, team?: Team) {
    this.pendingEvents.push({ kind, text, team, ts: Date.now() });
  }

  setInput(playerId: string, dx: number, dy: number, sprint = false) {
    const extra = this.extras.get(playerId);
    if (extra) {
      extra.input = { dx: Math.sign(dx), dy: Math.sign(dy) };
      extra.sprint = sprint;
    }
  }

  resetPositions() {
    for (const p of this.players) {
      const extra = this.extras.get(p.id);
      if (!extra) continue;
      p.x = extra.home.x;
      p.y = extra.home.y;
      p.vx = 0;
      p.vy = 0;
      p.hasBall = false;
      p.stamina = STAMINA_MAX;
      extra.order = { type: "stop" };
      extra.input = { dx: 0, dy: 0 };
      extra.sprint = false;
    }
    this.state.ball = {
      x: FIELD_W / 2,
      y: FIELD_H / 2,
      vx: 0,
      vy: 0,
      ownerId: null,
    };
    this.ballCooldown = 0;
    this.lastKicker = null;
    this.ownerStillTicks = 0;
    this.kickImmune = 0;
    this.tackleCooldown = 0;
    this.lastLoser = null;
    this.loserLock = 0;
    this.ballTrail = [];

    // Kickoff: ikkala jamoa markazda "talashib" yurmasin — to'p to'g'ridan-to'g'ri
    // boshlovchi jamoaning markazga eng yaqin maydon o'yinchisiga beriladi (haqiqiy futboldek).
    let starter: Player | null = null;
    let bd = Infinity;
    for (const p of this.players) {
      if (p.team !== this.kickoffTeam || p.isGK) continue;
      const d = Math.hypot(p.x - FIELD_W / 2, p.y - FIELD_H / 2);
      if (d < bd) {
        bd = d;
        starter = p;
      }
    }
    if (starter) {
      this.state.ball.ownerId = starter.id;
      starter.hasBall = true;
    }
  }

  start(durationSec: number) {
    this.state.score = { A: 0, B: 0 };
    this.state.winner = null;
    this.state.timeLeftMs = Math.max(10, durationSec) * 1000;
    for (const p of this.players) p.goals = 0; // statistika noldan
    this.kickoffTeam = Math.random() < 0.5 ? "A" : "B"; // o'yin boshida tasodifiy jamoa boshlaydi
    this.resetPositions();
    this.state.status = "playing";
    this.state.countdownMs = KICKOFF_COUNTDOWN_MS; // 3-2-1 sanog'i bilan boshlanadi
    this.pushEvent("start", "🏁 O'yin boshlandi!");
  }

  stop() {
    this.finish();
  }

  finish() {
    this.state.status = "finished";
    this.state.countdownMs = 0;
    const { A, B } = this.state.score;
    this.state.winner = A === B ? null : A > B ? "A" : "B";
    const text = this.state.winner
      ? `🏆 ${TEAM_NAMES[this.state.winner]} g'olib!`
      : "🤝 Durrang!";
    this.pushEvent("end", text, this.state.winner ?? undefined);
  }

  // Faqat darvozabonlar qolgan bo'lsa (odam yo'q) xona bo'sh hisoblanadi
  isEmpty(): boolean {
    return this.socketByPlayer.size === 0 && this.hostSocketId === null;
  }
}
