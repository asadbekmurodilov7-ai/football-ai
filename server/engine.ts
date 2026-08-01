// O'yin fizikasi: harakat, top egaligi, uzatish/zarba, gol, taймер.
// Server authoritative — har tick shu step() chaqiriladi.

import type { Player, Team } from "../shared/types";
import { Room } from "./room";
import {
  FIELD_W,
  FIELD_H,
  GOAL_HEIGHT,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  BALL_RADIUS,
  CONTROL_RADIUS,
  TACKLE_RADIUS,
  DRIBBLE_OFFSET,
  PASS_SPEED,
  SHOOT_SPEED,
  BALL_FRICTION,
  GK_X_OFFSET,
  GK_SPEED,
  GK_REACT_TICKS,
  GK_DEADZONE,
  GK_CATCH_RADIUS,
  GK_FAST_BALL,
  GK_SAVE_CHANCE,
  SHOT_SPREAD,
  KICK_IMMUNE_TICKS,
  TACKLE_COOLDOWN_TICKS,
  POSSESSION_GRACE_TICKS,
  LOSER_LOCK_TICKS,
  SPRINT_MULT,
  STAMINA_MAX,
  STAMINA_DRAIN,
  STAMINA_REGEN,
  SPRINT_MIN,
  HOLD_RELEASE_TICKS,
  TEAM_NAMES,
  KICKOFF_COUNTDOWN_MS,
} from "../shared/constants";

const GOAL_TOP = (FIELD_H - GOAL_HEIGHT) / 2;
const GOAL_BOTTOM = (FIELD_H + GOAL_HEIGHT) / 2;
const BALL_COOLDOWN_TICKS = 12;
const WALL_RESTITUTION = 0.6;

// Jamoaning hujum qiladigan darvozasi markazi
function attackGoal(team: Team): { x: number; y: number } {
  return { x: team === "A" ? FIELD_W : 0, y: FIELD_H / 2 };
}
function ownGoal(team: Team): { x: number; y: number } {
  return { x: team === "A" ? 0 : FIELD_W, y: FIELD_H / 2 };
}

function unit(dx: number, dy: number): { x: number; y: number } {
  const d = Math.hypot(dx, dy);
  if (d < 0.0001) return { x: 0, y: 0 };
  return { x: dx / d, y: dy / d };
}

// Bitta o'yinchi tezligini joriy buyruqqa qarab belgilaydi
function applyOrder(room: Room, p: Player) {
  const extra = room.getExtra(p.id);
  if (!extra) return;
  const order = extra.order;
  const ball = room.state.ball;

  const setVel = (ux: number, uy: number) => {
    p.vx = ux * PLAYER_SPEED;
    p.vy = uy * PLAYER_SPEED;
  };

  switch (order.type) {
    case "stop":
      p.vx = 0;
      p.vy = 0;
      return;
    case "pass":
    case "shoot": {
      // Topga ega bo'lmasa — top tomon yuguradi (kick egalik olgach bajariladi)
      if (ball.ownerId !== p.id) {
        const u = unit(ball.x - p.x, ball.y - p.y);
        setVel(u.x, u.y);
      } else {
        p.vx = 0;
        p.vy = 0;
      }
      return;
    }
    case "move": {
      const dir = order.direction ?? "ball";
      let ux = 0;
      let uy = 0;
      switch (dir) {
        case "up":
          uy = -1;
          break;
        case "down":
          uy = 1;
          break;
        case "left":
          ux = -1;
          break;
        case "right":
          ux = 1;
          break;
        case "goal": {
          const g = attackGoal(p.team);
          const u = unit(g.x - p.x, g.y - p.y);
          ux = u.x;
          uy = u.y;
          break;
        }
        case "own_goal": {
          const g = ownGoal(p.team);
          const u = unit(g.x - p.x, g.y - p.y);
          ux = u.x;
          uy = u.y;
          break;
        }
        case "ball":
        default: {
          const u = unit(ball.x - p.x, ball.y - p.y);
          ux = u.x;
          uy = u.y;
          break;
        }
      }
      setVel(ux, uy);
      return;
    }
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function gkLineX(team: Team): number {
  return team === "A" ? GK_X_OFFSET : FIELD_W - GK_X_OFFSET;
}

// Zarba nishoni: darvozabondan bo'sh tomonga uriladi, lekin bu aniqlikka (accuracy 0..1)
// bog'liq — aks holda darvozabon hech qachon to'sa olmaydi. Past aniqlik = markazroq/tasodifiyroq zarba.
function shotTarget(
  players: Player[],
  p: Player,
  accuracy: number
): { x: number; y: number } {
  const g = attackGoal(p.team);
  const lo = GOAL_TOP + BALL_RADIUS + 8;
  const hi = GOAL_BOTTOM - BALL_RADIUS - 8;
  const mid = FIELD_H / 2;
  const half = hi - mid; // markazdan darvoza ustunigacha bo'lgan masofa

  const gk = players.find((q) => q.isGK && q.team !== p.team);
  let dir: 1 | -1;
  // Faqat "accuracy" ehtimoli bilan darvozabondan bo'sh tomonni to'g'ri o'qiydi
  if (gk && Math.abs(gk.y - mid) > 4 && Math.random() < accuracy) {
    dir = gk.y > mid ? -1 : 1;
  } else {
    dir = Math.random() < 0.5 ? 1 : -1;
  }
  const power = clamp(0.2 + accuracy * 0.55 + Math.random() * 0.2, 0.15, 0.95);

  const dist = Math.hypot(g.x - p.x, g.y - p.y);
  const err = (Math.random() * 2 - 1) * SHOT_SPREAD * (dist / FIELD_W) * (1.4 - accuracy);
  return { x: g.x, y: clamp(mid + dir * half * power + err, lo, hi) };
}

// Top tepildi/qo'ldan chiqdi: egasiz qoladi va qisqa vaqt "havoda" uchadi.
// Tezlik chaqiruvchi tomonidan oldindan berilgan bo'ladi.
function releaseBall(room: Room, kickerId: string | null) {
  room.state.ball.ownerId = null;
  room.lastKicker = kickerId;
  room.ballCooldown = BALL_COOLDOWN_TICKS;
  room.kickImmune = KICK_IMMUNE_TICKS;
  room.ownerStillTicks = 0;
}

// Tortib olish (tackle) — cooldown bilan: egalik almashgach qisqa vaqt
// hech kim topni qaytarib tortolmaydi, aks holda top qo'ldan-qo'lga sakraydi.
function tryTackle(room: Room, taker: Player, owner: Player): boolean {
  if (room.tackleCooldown > 0) return false;
  if (room.loserLock > 0 && taker.id === room.lastLoser) return false;
  room.state.ball.ownerId = taker.id;
  room.lastLoser = owner.id;
  room.loserLock = LOSER_LOCK_TICKS;
  room.tackleCooldown = TACKLE_COOLDOWN_TICKS;
  room.lastKicker = null;
  room.ballCooldown = 0;
  room.ownerStillTicks = 0;
  return true;
}

// Darvozabon boti: chizig'ida turib topni kuzatadi, lekin mukammal emas —
// reaksiyasi kechikadi, sekinroq harakatlanadi va top uzoqda bo'lsa markazga qaytadi.
function gkVelocity(room: Room, p: Player) {
  const ball = room.state.ball;
  const lineX = gkLineX(p.team);
  // Reaksiya kechikishi: topning ~GK_REACT_TICKS tick oldingi holati
  const seen = room.ballTrail[0] ?? { x: ball.x, y: ball.y };
  // Top o'z yarmida bo'lmasa — oldindan pozitsiya olmaydi, markazga qaytadi
  const ownHalf = p.team === "A" ? seen.x < FIELD_W / 2 : seen.x > FIELD_W / 2;
  const targetY = ownHalf
    ? clamp(seen.y, GOAL_TOP + PLAYER_RADIUS, GOAL_BOTTOM - PLAYER_RADIUS)
    : FIELD_H / 2;

  const dy = targetY - p.y;
  p.vx = clamp(lineX - p.x, -GK_SPEED, GK_SPEED);
  p.vy = Math.abs(dy) < GK_DEADZONE ? 0 : clamp(dy, -GK_SPEED, GK_SPEED);
}

// Bot qiyinlik darajasi parametrlari (1=oson, 2=o'rta, 3=qiyin)
// accuracy: zarba aniqligi (0..1) — past daraja ko'proq darvozabonga to'g'ridan tepadi
function botParams(level: number) {
  switch (level) {
    case 1:
      return { speed: 0.82, tackle: 0.02, shootRange: 210, pass: 0, accuracy: 0.35 };
    case 3:
      return { speed: 1.15, tackle: 0.07, shootRange: 300, pass: 0.04, accuracy: 0.8 };
    default:
      return { speed: 1.0, tackle: 0.04, shootRange: 260, pass: 0.02, accuracy: 0.55 };
  }
}

// Inson o'yinchisi zarbasining aniqligi (bot darajalari orasida, o'rtacha)
const HUMAN_SHOT_ACCURACY = 0.6;

// Pas uchun eng yaxshi jamoadosh: oldinda (hujum tomon) turgan eng yaqini,
// bo'lmasa umuman eng yaqin jamoadosh.
function bestForwardTeammate(players: Player[], p: Player): Player | null {
  const forward = (m: Player) =>
    p.team === "A" ? m.x > p.x + 8 : m.x < p.x - 8;
  let best: Player | null = null;
  let bd = Infinity;
  let any: Player | null = null;
  let ad = Infinity;
  for (const m of players) {
    if (m.id === p.id || m.team !== p.team || m.isGK) continue;
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    if (d < ad) {
      ad = d;
      any = m;
    }
    if (forward(m) && d < bd) {
      bd = d;
      best = m;
    }
  }
  return best || any;
}

// Top egasining oldida (hujum yo'nalishida) yo'lini to'sib turgan eng yaqin raqib
function nearestPresser(players: Player[], p: Player): Player | null {
  const ahead = (q: Player) => (p.team === "A" ? q.x > p.x - 6 : q.x < p.x + 6);
  let best: Player | null = null;
  let bd = 52; // shu masofadan yaqin bo'lsa "bosim" hisoblanadi
  for (const q of players) {
    if (q.team === p.team || q.isGK || !ahead(q)) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}

// Jamoadagi (darvozabonsiz) topga eng yaqin o'yinchi id'si — kim quvishini hal qilish uchun
function nearestOutfieldToBallId(
  players: Player[],
  team: Team,
  ball: { x: number; y: number }
): string | null {
  let best: string | null = null;
  let bd = Infinity;
  for (const p of players) {
    if (p.team !== team || p.isGK) continue;
    const d = Math.hypot(ball.x - p.x, ball.y - p.y);
    if (d < bd) {
      bd = d;
      best = p.id;
    }
  }
  return best;
}

// AI bot maydon o'yinchisi: topni quvadi, egallasa darvoza tomon suradi/pas beradi, yaqinlashsa zarba uradi.
function botControl(room: Room, p: Player) {
  const s = room.state;
  const ball = s.ball;
  const extra = room.getExtra(p.id);
  const cfg = botParams(room.botLevel);
  const setVel = (ux: number, uy: number) => {
    p.vx = ux * PLAYER_SPEED * cfg.speed;
    p.vy = uy * PLAYER_SPEED * cfg.speed;
  };
  const toward = (tx: number, ty: number) => {
    const u = unit(tx - p.x, ty - p.y);
    setVel(u.x, u.y);
  };
  const g = attackGoal(p.team);
  const home = extra ? extra.home : { x: p.x, y: p.y };

  // Botning o'zi topga ega
  if (ball.ownerId === p.id) {
    const dg = Math.hypot(g.x - p.x, g.y - p.y);
    if (dg < cfg.shootRange) {
      if (extra) extra.order = { type: "shoot" }; // kick logikasi bajaradi
      setVel(0, 0);
      return;
    }
    // Oldinda raqib bormi? (hujum yo'nalishida, yaqin masofada)
    const presser = nearestPresser(s.players, p);
    // Bosim ostida ko'proq pas beradi, aks holda daraja bo'yicha ba'zan
    const passChance = presser ? 0.35 : cfg.pass;
    if (passChance > 0 && Math.random() < passChance) {
      const mate = bestForwardTeammate(s.players, p);
      if (mate) {
        if (extra) extra.order = { type: "pass", targetNumber: mate.number };
        setVel(0, 0);
        return;
      }
    }
    if (extra) extra.order = { type: "stop" };
    if (presser) {
      // Raqibga to'g'ri kirmaydi — undan uzoq yon tomonga burilib o'tadi
      const away = presser.y > p.y ? -1 : 1;
      toward(g.x, clamp(p.y + away * 120, PLAYER_RADIUS, FIELD_H - PLAYER_RADIUS));
      return;
    }
    toward(g.x, g.y); // darvoza tomon dribbling
    return;
  }

  if (extra) extra.order = { type: "stop" };
  const owner = ball.ownerId ? room.getPlayer(ball.ownerId) : null;
  const teamOwns = !!owner && owner.team === p.team;

  if (teamOwns) {
    // Jamoadosh topda — hujumga o'tamiz, lekin o'z chizig'imizni saqlaymiz
    toward(g.x, home.y);
    return;
  }

  // Top raqibda yoki bo'sh — eng yaqin bot quvadi, qolganlar joyiga qaytadi
  const chaser = nearestOutfieldToBallId(s.players, p.team, ball);
  if (chaser === p.id) {
    toward(ball.x, ball.y);
    // Raqib topni ushlab tursa va yaqin bo'lsa — ehtimol bilan tortib oladi (challenge)
    if (owner && owner.team !== p.team && !owner.isGK) {
      const d = Math.hypot(owner.x - p.x, owner.y - p.y);
      if (d < TACKLE_RADIUS && Math.random() < cfg.tackle) {
        tryTackle(room, p, owner);
      }
    }
  } else {
    const dh = Math.hypot(home.x - p.x, home.y - p.y);
    if (dh > 14) toward(home.x, home.y);
    else setVel(0, 0);
  }
}

// O'yinchilar bir-birining ustiga chiqmasligi (jamoalar aralashmasligi)
function resolveCollisions(players: Player[]) {
  const minDist = PLAYER_RADIUS * 2;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d === 0) {
        dx = Math.random() - 0.5;
        dy = Math.random() - 0.5;
        d = Math.hypot(dx, dy) || 1;
      }
      if (d < minDist) {
        const overlap = (minDist - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        // Darvozabonni chizig'idan surmaymiz — faqat maydon o'yinchilarini itaramiz
        const aMove = a.isGK ? 0 : 1;
        const bMove = b.isGK ? 0 : 1;
        const total = aMove + bMove || 1;
        a.x -= ux * overlap * (aMove * 2) / total;
        a.y -= uy * overlap * (aMove * 2) / total;
        b.x += ux * overlap * (bMove * 2) / total;
        b.y += uy * overlap * (bMove * 2) / total;
      }
    }
  }
}

export function step(room: Room, dtMs: number) {
  const s = room.state;
  if (s.status !== "playing") return;

  // Kickoff sanog'i: 3-2-1 davomida o'yin "muzlaydi" — fizika ham, taймер ham
  // ishlamaydi. Top boshlovchi o'yinchida qotib turadi (resetPositions bergan).
  if (s.countdownMs > 0) {
    s.countdownMs -= dtMs;
    if (s.countdownMs < 0) s.countdownMs = 0;
    return;
  }

  // Taймер
  s.timeLeftMs -= dtMs;
  if (s.timeLeftMs <= 0) {
    s.timeLeftMs = 0;
    room.finish();
    return;
  }

  if (room.ballCooldown > 0) room.ballCooldown--;
  if (room.kickImmune > 0) room.kickImmune--;
  if (room.tackleCooldown > 0) room.tackleCooldown--;
  if (room.loserLock > 0) {
    room.loserLock--;
    if (room.loserLock === 0) room.lastLoser = null;
  }

  // Top holati tarixi — darvozabon shu kechikkan holatga qarab harakat qiladi
  room.ballTrail.push({ x: s.ball.x, y: s.ball.y });
  while (room.ballTrail.length > GK_REACT_TICKS + 1) room.ballTrail.shift();

  // 1) Tezliklar (darvozabon — bot; AI bot — botControl; qolganlar — klaviatura yoki buyruq)
  for (const p of s.players) {
    if (p.isGK) {
      gkVelocity(room, p);
    } else if (p.isBot) {
      botControl(room, p);
    } else {
      // Klaviatura/touch harakati bo'lsa (dx/dy != 0) u ustunlik qiladi; aks holda prompt buyrug'i
      const extra = room.getExtra(p.id);
      const inp = extra?.input;
      if (inp && (inp.dx !== 0 || inp.dy !== 0)) {
        const u = unit(inp.dx, inp.dy);
        let speed = PLAYER_SPEED;
        const stam = p.stamina ?? STAMINA_MAX;
        if (extra?.sprint && stam > SPRINT_MIN) {
          speed *= SPRINT_MULT;
          p.stamina = Math.max(0, stam - STAMINA_DRAIN);
        } else {
          p.stamina = Math.min(STAMINA_MAX, stam + STAMINA_REGEN);
        }
        p.vx = u.x * speed;
        p.vy = u.y * speed;
      } else {
        p.stamina = Math.min(STAMINA_MAX, (p.stamina ?? STAMINA_MAX) + STAMINA_REGEN);
        applyOrder(room, p);
      }
    }
  }

  // 2) O'yinchilarni harakatlantirish + maydon ichida ushlab turish
  for (const p of s.players) {
    p.x = clamp(p.x + p.vx, PLAYER_RADIUS, FIELD_W - PLAYER_RADIUS);
    p.y = clamp(p.y + p.vy, PLAYER_RADIUS, FIELD_H - PLAYER_RADIUS);
  }

  // 2b) To'qnashuv — o'yinchilar bir-biriga kirib ketmaydi
  resolveCollisions(s.players);
  for (const p of s.players) {
    if (p.isGK) {
      // Darvozabonni chizig'ida va darvoza oldida ushlab turamiz
      p.x = gkLineX(p.team);
      p.y = clamp(p.y, GOAL_TOP - 10, GOAL_BOTTOM + 10);
    }
    p.x = clamp(p.x, PLAYER_RADIUS, FIELD_W - PLAYER_RADIUS);
    p.y = clamp(p.y, PLAYER_RADIUS, FIELD_H - PLAYER_RADIUS);
  }

  const ball = s.ball;

  // 3) Egalik olish (top bo'sh bo'lsa, eng yaqin o'yinchi oladi)
  if (ball.ownerId === null) {
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    let best: Player | null = null;
    let bestD = Infinity;
    for (const p of s.players) {
      if (room.ballCooldown > 0 && p.id === room.lastKicker) continue;
      // Top hali "havoda" — faqat darvozabon to'sa oladi
      if (room.kickImmune > 0 && !p.isGK) continue;
      // Topni endigina boy bergan o'yinchi uni darhol qaytarib ololmaydi
      if (room.loserLock > 0 && p.id === room.lastLoser) continue;
      // Darvozabon kichikroq radius bilan ushlaydi, kuchli zarbani esa ehtimol bilan
      const radius = p.isGK ? GK_CATCH_RADIUS : CONTROL_RADIUS;
      const d = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (d > radius || d >= bestD) continue;
      if (p.isGK && ballSpeed > GK_FAST_BALL && Math.random() > GK_SAVE_CHANCE) {
        continue; // zarba darvozabon yonidan o'tib ketdi
      }
      best = p;
      bestD = d;
    }
    if (best) {
      ball.ownerId = best.id;
      // Endigina topni olgan o'yinchi qisqa vaqt himoyalanadi
      if (!best.isGK) {
        room.tackleCooldown = Math.max(room.tackleCooldown, POSSESSION_GRACE_TICKS);
      }
    }
  }

  // 3b) Darvozabon topni ushlasa — jamoadoshiga uzatib o'yinni davom ettiradi
  if (ball.ownerId !== null) {
    const owner = room.getPlayer(ball.ownerId);
    if (owner && owner.isGK) {
      const mate = bestForwardTeammate(s.players, owner);
      const target = mate
        ? { x: mate.x, y: mate.y }
        : {
            x: FIELD_W / 2,
            y: clamp(FIELD_H / 2 + (Math.random() * 2 - 1) * 180, 40, FIELD_H - 40),
          };
      const u = unit(target.x - ball.x, target.y - ball.y);
      ball.vx = u.x * PASS_SPEED * 1.1;
      ball.vy = u.y * PASS_SPEED * 1.1;
      releaseBall(room, owner.id);
    }
  }

  // 4) Kick (pass/shoot) — faqat topga ega o'yinchi bajaradi
  for (const p of s.players) {
    const extra = room.getExtra(p.id);
    if (!extra) continue;
    const order = extra.order;
    if ((order.type === "pass" || order.type === "shoot") && ball.ownerId === p.id) {
      if (order.type === "shoot") {
        // Darvoza markaziga emas — darvozabondan bo'sh tomonga uriladi (aniqlikka bog'liq)
        const accuracy = p.isBot ? botParams(room.botLevel).accuracy : HUMAN_SHOT_ACCURACY;
        const t = shotTarget(s.players, p, accuracy);
        const u = unit(t.x - ball.x, t.y - ball.y);
        ball.vx = u.x * SHOOT_SPEED;
        ball.vy = u.y * SHOOT_SPEED;
      } else {
        // pass: raqamli jamoadoshga
        const mate = s.players.find(
          (q) => q.team === p.team && q.number === order.targetNumber && q.id !== p.id
        );
        const target = mate ? { x: mate.x, y: mate.y } : attackGoal(p.team);
        const u = unit(target.x - ball.x, target.y - ball.y);
        ball.vx = u.x * PASS_SPEED;
        ball.vy = u.y * PASS_SPEED;
      }
      releaseBall(room, p.id);
      extra.order = { type: "stop" };
    }
  }

  // 5) Top harakati
  if (ball.ownerId !== null) {
    const owner = room.getPlayer(ball.ownerId);
    if (!owner) {
      ball.ownerId = null;
    } else {
      // Egasi oldida (hujum tomon) dribbling
      const dirX = owner.team === "A" ? 1 : -1;
      ball.x = clamp(owner.x + dirX * DRIBBLE_OFFSET, BALL_RADIUS, FIELD_W - BALL_RADIUS);
      ball.y = owner.y;
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  if (ball.ownerId === null) {
    ball.x += ball.vx;
    ball.y += ball.vy;
    ball.vx *= BALL_FRICTION;
    ball.vy *= BALL_FRICTION;
    if (Math.abs(ball.vx) < 0.05) ball.vx = 0;
    if (Math.abs(ball.vy) < 0.05) ball.vy = 0;

    // Yuqori/pastki devor
    if (ball.y < BALL_RADIUS) {
      ball.y = BALL_RADIUS;
      ball.vy = -ball.vy * WALL_RESTITUTION;
    } else if (ball.y > FIELD_H - BALL_RADIUS) {
      ball.y = FIELD_H - BALL_RADIUS;
      ball.vy = -ball.vy * WALL_RESTITUTION;
    }

    // Chap/o'ng: darvoza yoki devor
    const inMouth = ball.y >= GOAL_TOP && ball.y <= GOAL_BOTTOM;
    if (ball.x <= BALL_RADIUS) {
      if (inMouth) {
        // Chap darvoza -> B gol urdi (B chapga hujum qiladi)
        onGoal(room, "B");
        return;
      }
      ball.x = BALL_RADIUS;
      ball.vx = -ball.vx * WALL_RESTITUTION;
    } else if (ball.x >= FIELD_W - BALL_RADIUS) {
      if (inMouth) {
        // O'ng darvoza -> A gol urdi
        onGoal(room, "A");
        return;
      }
      ball.x = FIELD_W - BALL_RADIUS;
      ball.vx = -ball.vx * WALL_RESTITUTION;
    }
  }

  // 5b) Muzlash himoyasi: top egasi juda uzoq harakatsiz tursa — top bo'shaydi
  if (ball.ownerId !== null) {
    const owner = room.getPlayer(ball.ownerId);
    const spd = owner ? Math.hypot(owner.vx, owner.vy) : 99;
    if (spd < 0.5) room.ownerStillTicks++;
    else room.ownerStillTicks = 0;
    if (room.ownerStillTicks > HOLD_RELEASE_TICKS) {
      const ang = Math.random() * Math.PI * 2;
      ball.vx = Math.cos(ang) * 4.5;
      ball.vy = Math.sin(ang) * 4.5;
      releaseBall(room, ball.ownerId); // egasi darhol qayta olmasin
    }
  } else {
    room.ownerStillTicks = 0;
  }

  // 6) hasBall bayroqlari
  for (const p of s.players) p.hasBall = ball.ownerId === p.id;
}

function onGoal(room: Room, scorer: Team) {
  room.state.score[scorer]++;
  // Gol muallifi: oxirgi urgan o'yinchi (agar u gol urgan jamoada bo'lsa)
  let text = `⚽ Gol! ${TEAM_NAMES[scorer]}`;
  const kicker = room.lastKicker ? room.getPlayer(room.lastKicker) : null;
  if (kicker && kicker.team === scorer && !kicker.isGK) {
    kicker.goals = (kicker.goals ?? 0) + 1;
    const who = kicker.isBot ? "AI bot" : kicker.name;
    text = `⚽ ${who} gol urdi! (${TEAM_NAMES[scorer]})`;
  }
  room.pushEvent("goal", text, scorer);
  // Haqiqiy futboldek: gol yegan jamoa keyingi kickoffni boshlaydi
  room.kickoffTeam = scorer === "A" ? "B" : "A";
  room.resetPositions();
  room.state.countdownMs = KICKOFF_COUNTDOWN_MS; // gol'dan keyin ham 3-2-1 sanoq
}

// Pas: topga ega bo'lsa eng yaxshi oldindagi jamoadoshga uzatadi (bo'lmasa zarba)
export function passAction(room: Room, playerId: string) {
  const s = room.state;
  if (s.status !== "playing") return;
  const p = room.getPlayer(playerId);
  if (!p || s.ball.ownerId !== p.id) return;
  const mate = bestForwardTeammate(s.players, p);
  if (mate) room.setOrder(playerId, { type: "pass", targetNumber: mate.number });
  else room.setOrder(playerId, { type: "shoot" });
}

// SPACE tugmasi: kontekstga qarab zarba / tortib olish / topni olish
export function spaceAction(room: Room, playerId: string) {
  const s = room.state;
  if (s.status !== "playing") return;
  const p = room.getPlayer(playerId);
  if (!p) return;
  const ball = s.ball;

  // Topga egamiz — zarba uramiz (engine kick logikasi keyingi tikda bajaradi)
  if (ball.ownerId === p.id) {
    room.setOrder(playerId, { type: "shoot" });
    return;
  }

  const owner = ball.ownerId ? room.getPlayer(ball.ownerId) : null;
  if (owner && owner.team !== p.team) {
    // Raqibda top — yaqin bo'lsak tortib olamiz (cooldown bo'lmasa)
    if (Math.hypot(owner.x - p.x, owner.y - p.y) < TACKLE_RADIUS) {
      tryTackle(room, p, owner);
    }
  } else if (!owner) {
    // Top bo'sh — yaqin bo'lsak olamiz
    if (
      Math.hypot(ball.x - p.x, ball.y - p.y) < TACKLE_RADIUS &&
      !(room.loserLock > 0 && p.id === room.lastLoser)
    ) {
      ball.ownerId = p.id;
    }
  }
}
