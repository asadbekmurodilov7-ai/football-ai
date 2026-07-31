// Football.ai — o'yin konstantalari (frontend va server umumiy ishlatadi)

// Maydon o'lchami (mantiqiy birlik). Canvas shu nisbatda chiziladi.
export const FIELD_W = 1050;
export const FIELD_H = 680;

// Darvoza balandligi (maydon o'rtasida, chap va o'ng devorda)
export const GOAL_HEIGHT = 200;

// Tick (server yangilanish chastotasi)
export const TICK_HZ = 30;
export const TICK_MS = 1000 / TICK_HZ;

// O'yinchi
export const PLAYER_RADIUS = 16;
export const PLAYER_SPEED = 3.2; // birlik/tick
export const BALL_RADIUS = 10;

// Darvozabon (avtomatik bot)
export const GK_X_OFFSET = 46; // darvoza chizig'idan oldinda turadi
export const GK_SPEED = 3.8; // topni to'sish uchun biroz tezroq

// Egalik (top qo'lga o'tishi) radiusi
export const CONTROL_RADIUS = 26;
// Tackle (SPACE bilan raqibdan topni tortib olish) radiusi
export const TACKLE_RADIUS = 34;
// Egalikdagi top o'yinchidan shu masofada oldinda turadi
export const DRIBBLE_OFFSET = 22;

// Top fizikasi
export const PASS_SPEED = 11;
export const SHOOT_SPEED = 16;
export const BALL_FRICTION = 0.97; // har tick tezlik shu koeffitsientga ko'paytiriladi

// Har jamoada nechta o'rin (raqamlar 1..TEAM_SIZE)
export const TEAM_SIZE = 6;

// Sprint (Shift) — tezlik va stamina
export const SPRINT_MULT = 1.7;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 0.9; // sprint paytida har tick
export const STAMINA_REGEN = 0.5; // sprint qilmaganda har tick tiklanadi
export const SPRINT_MIN = 8; // shu qiymatdan past bo'lsa sprint ishlamaydi

// Top egasi shu tick ichida harakatsiz tursa — top bo'shab qoladi (muzlashning oldini oladi)
export const HOLD_RELEASE_TICKS = 54; // ~1.8s (30 FPS)

// Standart o'yin davomiyligi (soniya)
export const DEFAULT_DURATION_SEC = 300;

// Jamoa ranglari
export const TEAM_COLORS: Record<"A" | "B", string> = {
  A: "#2563eb", // ko'k
  B: "#dc2626", // qizil
};

export const TEAM_NAMES: Record<"A" | "B", string> = {
  A: "Ko'k jamoa",
  B: "Qizil jamoa",
};
