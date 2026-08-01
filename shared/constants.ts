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
export const GK_SPEED = 2.9; // maydon o'yinchisidan sekinroq — gol urish imkoni bo'lsin
export const GK_REACT_TICKS = 5; // reaksiya kechikishi (~0.17s): topning oldingi holatiga qaraydi
export const GK_DEADZONE = 6; // shu farqdan kichik bo'lsa qimirlamaydi (mukammal kuzatmaydi)
export const GK_CATCH_RADIUS = 24; // topni ushlash radiusi
export const GK_FAST_BALL = 9; // shundan tez top — "kuchli zarba"
export const GK_SAVE_CHANCE = 0.7; // kuchli zarbani ushlab qolish ehtimoli

// Egalik (top qo'lga o'tishi) radiusi
export const CONTROL_RADIUS = 26;
// Tackle (SPACE bilan raqibdan topni tortib olish) radiusi
export const TACKLE_RADIUS = 34;
// Egalikdagi top o'yinchidan shu masofada oldinda turadi
export const DRIBBLE_OFFSET = 22;

// Zarba darvoza burchagiga uriladi; masofaga qarab shuncha xato qo'shiladi
export const SHOT_SPREAD = 26;

// Egalik almashgach shu vaqt davomida yangi tortib olish bo'lmaydi (ping-pongni to'xtatadi)
export const TACKLE_COOLDOWN_TICKS = 26; // ~0.85s
// Bo'sh topni olgan o'yinchi ham shuncha vaqt himoyalanadi (darhol tortib olinmaydi)
export const POSSESSION_GRACE_TICKS = 12; // ~0.4s
// Tepilgan top shu vaqt davomida "havoda" — maydon o'yinchilari uni ushlay olmaydi
// (faqat darvozabon to'sa oladi). Bo'lmasa pas/zarba qarshidagi raqibga yopishib qoladi.
export const KICK_IMMUNE_TICKS = 8; // ~0.27s
// Topni yo'qotgan o'yinchi shu vaqt ichida uni qaytarib ololmaydi
export const LOSER_LOCK_TICKS = 20; // ~0.7s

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

// Kickoff sanog'i: o'yin boshlanishida va gol'dan keyin shuncha vaqt "muzlash"
// (3 → 2 → 1). Bu vaqtda o'yinchi/top qotib turadi va taймер to'xtaydi.
export const KICKOFF_COUNTDOWN_MS = 3000;

// Jamoa ranglari
export const TEAM_COLORS: Record<"A" | "B", string> = {
  A: "#2563eb", // ko'k
  B: "#dc2626", // qizil
};

export const TEAM_NAMES: Record<"A" | "B", string> = {
  A: "Ko'k jamoa",
  B: "Qizil jamoa",
};
