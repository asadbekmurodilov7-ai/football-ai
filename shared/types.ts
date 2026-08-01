// Football.ai — frontend va server uchun umumiy tiplar

export type Team = "A" | "B";

export type GameStatus = "lobby" | "playing" | "finished";

export interface Player {
  id: string;
  name: string;
  team: Team;
  number: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  // Harakat maqsadi (target). Yo'q bo'lsa o'yinchi turibdi.
  targetX?: number;
  targetY?: number;
  hasBall: boolean;
  isGK?: boolean; // darvozabon (avtomatik bot)
  isBot?: boolean; // AI boshqaradigan maydon o'yinchisi
  goals?: number; // urgan gollari (statistika)
  stamina?: number; // 0..100 (sprint quvvati)
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ownerId: string | null;
}

export interface GameState {
  code: string;
  status: GameStatus;
  players: Player[];
  ball: Ball;
  score: { A: number; B: number };
  timeLeftMs: number;
  // Kickoff sanog'i (ms). > 0 bo'lsa o'yin "muzlagan" — top/o'yinchi qotib turadi,
  // taймер to'xtaydi, ekranda 3-2-1 chiqadi. 0 bo'lsa o'yin normal ketadi.
  countdownMs: number;
  field: { w: number; h: number };
  winner: Team | null; // status === 'finished' bo'lganda
}

// Gemini (yoki fallback parser) qaytaradigan buyruq
export type ActionType = "move" | "pass" | "shoot" | "stop";
export type Direction =
  | "up"
  | "down"
  | "left"
  | "right"
  | "goal" // raqib darvozasi tomon
  | "own_goal" // o'z darvozasi tomon (himoya)
  | "ball"; // top tomon yugur

export interface ClientAction {
  type: ActionType;
  direction?: Direction;
  targetNumber?: number; // pass uchun jamoadosh raqami
}

// Jamoa ichidagi buyruq/aloqa yozuvi — faqat jamoadoshlarga (va ustozga)
// yuboriladi, raqib jamoa ko'rmaydi.
export interface FeedEntry {
  id: string;
  playerId: string;
  team: Team;
  number: number;
  name: string;
  text: string; // o'quvchi yozgan xom buyruq
  message: string; // qanday tushunilgani (🔤/🤖 bilan)
  ts: number;
}

// ---- Socket hodisalari ----

export interface ServerToClientEvents {
  state: (state: GameState) => void;
  lobby: (data: { players: Player[]; status: GameStatus }) => void;
  "action:result": (data: {
    ok: boolean;
    action?: ClientAction;
    message: string;
  }) => void;
  "team:feed": (entry: FeedEntry) => void;
  // Match hodisasi (gol, boshlanish, tugash) — hammaga ko'rinadi
  "match:event": (event: {
    kind: "goal" | "start" | "end";
    text: string;
    team?: Team;
    ts: number;
  }) => void;
  error: (data: { message: string }) => void;
}

export interface ClientToServerEvents {
  "host:create": (
    cb: (res: { code: string }) => void
  ) => void;
  "host:watch": (
    data: { code: string },
    cb: (res: { ok: boolean; message?: string }) => void
  ) => void;
  "host:start": (data: { code: string; durationSec: number }) => void;
  "host:stop": (data: { code: string }) => void;
  // Har jamoaga nechta AI bot bo'lsin (0..5). Faqat lobby'da o'zgartiriladi.
  "host:setBots": (data: { code: string; perTeam: number }) => void;
  // Bot qiyinlik darajasi: 1=oson, 2=o'rta, 3=qiyin
  "host:setBotLevel": (data: { code: string; level: number }) => void;
  "player:join": (
    data: { code: string; name: string },
    cb: (
      res:
        | { ok: true; playerId: string; team: Team; number: number }
        | { ok: false; message: string }
    ) => void
  ) => void;
  // Socket uzilib qayta ulanganda o'yinchini eski identifikator bilan qaytarish
  "player:rejoin": (
    data: { code: string; playerId: string },
    cb: (
      res:
        | { ok: true; playerId: string; team: Team; number: number }
        | { ok: false }
    ) => void
  ) => void;
  "player:prompt": (data: { code: string; text: string }) => void;
  // Klaviatura/touch boshqaruvi: harakat vektori (dx,dy ∈ -1..1) + sprint (Shift)
  "player:input": (data: {
    code: string;
    dx: number;
    dy: number;
    sprint?: boolean;
  }) => void;
  // SPACE tugmasi: topga ega bo'lsa zarba, raqibda bo'lsa tortib olish, bo'sh bo'lsa olish
  "player:space": (data: { code: string }) => void;
  // Pas: topga ega bo'lsa eng yaxshi oldindagi jamoadoshga uzatadi
  "player:pass": (data: { code: string }) => void;
}
