"use client";

import { useEffect, useRef } from "react";
import type { GameState, Player } from "@shared/types";
import {
  FIELD_W,
  FIELD_H,
  GOAL_HEIGHT,
  PLAYER_RADIUS,
  BALL_RADIUS,
  TEAM_COLORS,
} from "@shared/constants";

interface RenderEnt {
  x: number;
  y: number;
  phase: number; // yugurish animatsiyasi fazasi
  face: number; // 1 = o'ngga qaragan, -1 = chapga
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  born: number;
  life: number; // ms
  size: number;
}

interface ImpactRing {
  x: number;
  y: number;
  born: number;
}

const CONFETTI_LIFE = 1300;
const IMPACT_LIFE = 260;
const TRAIL_LEN = 8;

export default function Field({
  state,
  highlightPlayerId,
}: {
  state: GameState | null;
  highlightPlayerId?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(state);
  const ents = useRef<Map<string, RenderEnt>>(new Map());
  const ball = useRef<RenderEnt>({ x: FIELD_W / 2, y: FIELD_H / 2, phase: 0, face: 1 });
  const prevTotal = useRef(0);
  const prevScore = useRef<{ A: number; B: number }>({ A: 0, B: 0 });
  const flashUntil = useRef(0);
  const shakeUntil = useRef(0);
  const particles = useRef<Particle[]>([]);
  const ballTrail = useRef<{ x: number; y: number }[]>([]);
  const prevOwnerTeam = useRef<"A" | "B" | null>(null);
  const impacts = useRef<ImpactRing[]>([]);
  // Kickoff sanog'i (3-2-1) — server countdownMs'ini kuzatib "BOSHLADIK!" chaqnashi uchun
  const prevCountdown = useRef(0);
  const goUntil = useRef(0);

  stateRef.current = state;

  const spawnConfetti = (team: "A" | "B") => {
    const color = TEAM_COLORS[team];
    const gx = team === "A" ? FIELD_W - 14 : 14; // gol urilgan darvoza
    const now = performance.now();
    for (let i = 0; i < 50; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4;
      particles.current.push({
        x: gx,
        y: FIELD_H / 2 + (Math.random() * 2 - 1) * 60,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        color: Math.random() < 0.6 ? color : "#f8fafc",
        born: now,
        life: CONFETTI_LIFE * (0.7 + Math.random() * 0.5),
        size: 2.5 + Math.random() * 2.5,
      });
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const draw = () => {
      const s = stateRef.current;
      const now = performance.now();

      // Ekran silkinishi — gol payti qisqa, so'nuvchi tasodifiy siljish
      ctx.save();
      const shakeLeft = shakeUntil.current - now;
      if (shakeLeft > 0) {
        const amp = 6 * (shakeLeft / 320);
        ctx.translate((Math.random() * 2 - 1) * amp, (Math.random() * 2 - 1) * amp);
      }

      drawField(ctx);

      if (s) {
        const total = s.score.A + s.score.B;
        if (total > prevTotal.current) {
          flashUntil.current = now + 1400;
          shakeUntil.current = now + 320;
          // Kim urganini avvalgi hisob bilan solishtirib topamiz
          const scorer: "A" | "B" = s.score.A > (prevScore.current.A ?? 0) ? "A" : "B";
          spawnConfetti(scorer);
        }
        prevTotal.current = total;
        prevScore.current = { A: s.score.A, B: s.score.B };

        // Pozitsiyalarni silliq yangilash + animatsiya
        const alive = new Set<string>();
        for (const p of s.players) {
          alive.add(p.id);
          let e = ents.current.get(p.id);
          if (!e) {
            e = { x: p.x, y: p.y, phase: Math.random() * 6, face: p.team === "A" ? 1 : -1 };
            ents.current.set(p.id, e);
          }
          const dist = Math.hypot(p.x - e.x, p.y - e.y);
          if (dist > 160) {
            e.x = p.x;
            e.y = p.y;
          } else {
            const nx = lerp(e.x, p.x, 0.28);
            const ny = lerp(e.y, p.y, 0.28);
            const vx = nx - e.x;
            const vy = ny - e.y;
            const spd = Math.hypot(vx, vy);
            if (spd > 0.35) {
              e.phase += spd * 0.55;
              if (Math.abs(vx) > 0.3) e.face = vx > 0 ? 1 : -1;
            }
            e.x = nx;
            e.y = ny;
          }
        }
        for (const id of [...ents.current.keys()])
          if (!alive.has(id)) ents.current.delete(id);

        // Top
        let ballSpeed = 0;
        {
          const b = ball.current;
          const dist = Math.hypot(s.ball.x - b.x, s.ball.y - b.y);
          const prevX = b.x;
          const prevY = b.y;
          if (dist > 160) {
            b.x = s.ball.x;
            b.y = s.ball.y;
          } else {
            b.x = lerp(b.x, s.ball.x, 0.35);
            b.y = lerp(b.y, s.ball.y, 0.35);
          }
          ballSpeed = Math.hypot(b.x - prevX, b.y - prevY);

          // Top izi — tez harakatlanganda oxirgi pozitsiyalarni saqlaymiz
          if (ballSpeed > 1.2) {
            ballTrail.current.push({ x: b.x, y: b.y });
            if (ballTrail.current.length > TRAIL_LEN) ballTrail.current.shift();
          } else {
            ballTrail.current.length = 0;
          }

          // Egalik jamoasi o'zgardi (tackle) yoki top tez uchdi (kick) — urish effekti
          const owner = s.ball.ownerId
            ? s.players.find((pp) => pp.id === s.ball.ownerId)
            : null;
          const ownerTeam = owner ? owner.team : null;
          if (ownerTeam !== prevOwnerTeam.current) {
            if (ownerTeam) {
              impacts.current.push({ x: s.ball.x, y: s.ball.y, born: now });
            }
            prevOwnerTeam.current = ownerTeam;
          }
        }

        // Chizish tartibi: maydon effektlari → top izi → o'yinchilar → top → urish/gol effektlari
        drawBallTrail(ctx, ballTrail.current);

        const order = [...s.players].sort(
          (a, b) => ents.current.get(a.id)!.y - ents.current.get(b.id)!.y
        );
        for (const p of order)
          drawPlayer(ctx, ents.current.get(p.id)!, p, p.id === highlightPlayerId);

        drawBall(ctx, ball.current);

        impacts.current = impacts.current.filter((im) => now - im.born < IMPACT_LIFE);
        for (const im of impacts.current) drawImpactRing(ctx, im, now);

        particles.current = particles.current.filter((pt) => now - pt.born < pt.life);
        drawParticles(ctx, particles.current, now);

        if (now < flashUntil.current) drawGoalFlash(ctx);

        // Kickoff sanog'i (3-2-1) — hamma effektlar ustidan chiziladi.
        // countdownMs > 0'dan 0'ga o'tganda "BOSHLADIK!" chaqnashini boshlaymiz.
        const cd = s.countdownMs ?? 0;
        if (prevCountdown.current > 0 && cd === 0) goUntil.current = now + 750;
        prevCountdown.current = cd;
        if (cd > 0) drawCountdown(ctx, cd);
        else if (now < goUntil.current) drawGo(ctx, goUntil.current - now);
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [highlightPlayerId]);

  return (
    <canvas
      ref={canvasRef}
      width={FIELD_W}
      height={FIELD_H}
      style={{
        width: "100%",
        height: "auto",
        display: "block",
        borderRadius: 14,
        boxShadow: "0 12px 44px rgba(0,0,0,0.55)",
      }}
    />
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- Kickoff sanog'i (3-2-1) ----------
function drawCountdown(ctx: CanvasRenderingContext2D, cd: number) {
  const num = Math.ceil(cd / 1000); // 3, 2, 1
  const sub = cd - (num - 1) * 1000; // shu raqam uchun qolgan ms, (0..1000]
  const age = 1000 - sub; // raqam paydo bo'lganidan beri o'tgan ms, [0..1000)
  // Pop-in: 1.7 → 1.0 (~260ms), keyin oxirida biroz so'nadi
  const inT = Math.min(1, age / 260);
  const ease = 1 - Math.pow(1 - inT, 3);
  const scale = 1.7 - 0.7 * ease;
  let alpha = 1;
  if (age < 140) alpha = age / 140;
  else if (sub < 220) alpha = sub / 220;

  const cx = FIELD_W / 2;
  const cy = FIELD_H / 2;

  ctx.save();
  // Maydonni biroz qoraytiramiz (raqam yaxshi ko'rinsin)
  ctx.fillStyle = `rgba(0,0,0,${(0.3 * alpha).toFixed(3)})`;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  // Kengayuvchi halqa
  const ringT = Math.min(1, age / 720);
  ctx.beginPath();
  ctx.arc(cx, cy, 78 + ringT * 130, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(52,211,153,${(0.55 * (1 - ringT) * alpha).toFixed(3)})`;
  ctx.lineWidth = 7 * (1 - ringT) + 1;
  ctx.stroke();

  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.font = "900 230px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 12;
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.strokeText(String(num), 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(String(num), 0, 0);
  ctx.restore();
}

// ---------- "BOSHLADIK!" chaqnashi (sanoq tugagach) ----------
function drawGo(ctx: CanvasRenderingContext2D, remain: number) {
  const t = remain / 750; // 1 → 0
  const alpha = Math.min(1, t * 1.5);
  const scale = 1 + (1 - t) * 0.35;
  ctx.save();
  ctx.translate(FIELD_W / 2, FIELD_H / 2);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.font = "900 96px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 9;
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.strokeText("BOSHLADIK!", 0, 0);
  ctx.fillStyle = "#34d399";
  ctx.fillText("BOSHLADIK!", 0, 0);
  ctx.restore();
}

// ---------- Top izi ----------
function drawBallTrail(ctx: CanvasRenderingContext2D, trail: { x: number; y: number }[]) {
  if (trail.length < 2) return;
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    const alpha = ((i + 1) / trail.length) * 0.35;
    const r = BALL_RADIUS * (0.35 + 0.5 * ((i + 1) / trail.length));
    ctx.beginPath();
    ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    ctx.fill();
  }
}

// ---------- Urish (tackle/kick) halqasi ----------
function drawImpactRing(
  ctx: CanvasRenderingContext2D,
  im: ImpactRing,
  now: number
) {
  const t = (now - im.born) / IMPACT_LIFE; // 0..1
  const r = 6 + t * 22;
  ctx.beginPath();
  ctx.arc(im.x, im.y, r, 0, Math.PI * 2);
  ctx.lineWidth = 2.5 * (1 - t);
  ctx.strokeStyle = `rgba(255,255,255,${(0.7 * (1 - t)).toFixed(3)})`;
  ctx.stroke();
}

// ---------- Konfetti (gol zarrachalari) ----------
function drawParticles(ctx: CanvasRenderingContext2D, list: Particle[], now: number) {
  for (const pt of list) {
    const t = (now - pt.born) / pt.life; // 0..1
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.12; // gravitatsiya
    pt.vx *= 0.98;
    const alpha = 1 - t;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(pt.x, pt.y);
    ctx.rotate((pt.x + pt.y) * 0.05);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
    ctx.restore();
  }
}

// ---------- Maydon ----------
function drawField(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  g.addColorStop(0, "#1a7a3e");
  g.addColorStop(1, "#12602f");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  const stripes = 14;
  const sw = FIELD_W / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.03)";
    ctx.fillRect(i * sw, 0, sw, FIELD_H);
  }
  // O't o'rish nusxasi — ko'ndalang xira chiziqlar (mow pattern), chorsimon hissi beradi
  const mowRows = 9;
  const mh = FIELD_H / mowRows;
  for (let i = 0; i < mowRows; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.02)";
    ctx.fillRect(0, i * mh, FIELD_W, mh);
  }

  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 3;
  const m = 14;
  ctx.strokeRect(m, m, FIELD_W - 2 * m, FIELD_H - 2 * m);

  ctx.beginPath();
  ctx.moveTo(FIELD_W / 2, m);
  ctx.lineTo(FIELD_W / 2, FIELD_H - m);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(FIELD_W / 2, FIELD_H / 2, 72, 0, Math.PI * 2);
  ctx.stroke();
  dot(ctx, FIELD_W / 2, FIELD_H / 2);

  const goalTop = (FIELD_H - GOAL_HEIGHT) / 2;
  for (const side of [0, 1]) {
    const boxW = 150;
    const boxH = GOAL_HEIGHT + 150;
    const smallW = 60;
    const smallH = GOAL_HEIGHT + 40;
    const bx = side === 0 ? m : FIELD_W - m - boxW;
    const sx = side === 0 ? m : FIELD_W - m - smallW;
    ctx.strokeRect(bx, (FIELD_H - boxH) / 2, boxW, boxH);
    ctx.strokeRect(sx, (FIELD_H - smallH) / 2, smallW, smallH);
    const px = side === 0 ? m + 105 : FIELD_W - m - 105;
    dot(ctx, px, FIELD_H / 2);
    ctx.beginPath();
    const start = side === 0 ? -Math.PI / 2.6 : Math.PI - Math.PI / 2.6;
    const end = side === 0 ? Math.PI / 2.6 : Math.PI + Math.PI / 2.6;
    ctx.arc(px, FIELD_H / 2, 60, start, end);
    ctx.stroke();
  }

  for (const [cx, cy, a0] of [
    [m, m, 0],
    [FIELD_W - m, m, Math.PI / 2],
    [FIELD_W - m, FIELD_H - m, Math.PI],
    [m, FIELD_H - m, -Math.PI / 2],
  ] as [number, number, number][]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }

  ctx.lineWidth = 6;
  ctx.strokeStyle = "#f8fafc";
  ctx.beginPath();
  ctx.moveTo(m, goalTop);
  ctx.lineTo(m, goalTop + GOAL_HEIGHT);
  ctx.moveTo(FIELD_W - m, goalTop);
  ctx.lineTo(FIELD_W - m, goalTop + GOAL_HEIGHT);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 1;
  for (const side of [0, 1]) {
    const gx = side === 0 ? m : FIELD_W - m;
    const dir = side === 0 ? -1 : 1;
    for (let y = goalTop; y <= goalTop + GOAL_HEIGHT; y += 10) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + dir * 14, y);
      ctx.stroke();
    }
  }

  // Vinyetka — chetlarni xiyol qorong'ilashtirib, floodlight/chuqurlik hissi beradi
  const vg = ctx.createRadialGradient(
    FIELD_W / 2,
    FIELD_H / 2,
    FIELD_H * 0.35,
    FIELD_W / 2,
    FIELD_H / 2,
    FIELD_H * 0.85
  );
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.32)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fill();
}

// ---------- O'yinchi (2D odamcha personaj) ----------
function drawPlayer(
  ctx: CanvasRenderingContext2D,
  e: RenderEnt,
  p: Player,
  highlight: boolean
) {
  const R = PLAYER_RADIUS;
  const color = TEAM_COLORS[p.team];
  const x = e.x;
  const y = e.y;
  const face = e.face || 1;
  const run = Math.sin(e.phase);
  const run2 = Math.sin(e.phase + Math.PI);

  ctx.lineCap = "round";

  // Soya
  ctx.beginPath();
  ctx.ellipse(x, y + R * 1.35, R * 0.85, R * 0.38, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fill();

  // O'z o'yinchisi belgisi (oyoq ostida)
  if (highlight) {
    ctx.beginPath();
    ctx.ellipse(x, y + R * 1.35, R * 1.05, R * 0.5, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(250,204,21,0.9)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Topga egalik halqasi
  if (p.hasBall) {
    ctx.beginPath();
    ctx.ellipse(x, y + R * 1.35, R * 1.25, R * 0.6, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(250,204,21,0.95)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  const hip = y + R * 0.3;
  const foot = y + R * 1.25;
  const swing = R * 0.45;

  // Oyoqlar (yugurish)
  ctx.strokeStyle = "#e5e7eb"; // paypoq/oyoq
  ctx.lineWidth = R * 0.32;
  ctx.beginPath();
  ctx.moveTo(x - R * 0.22, hip);
  ctx.lineTo(x - R * 0.22 + run * swing, foot);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + R * 0.22, hip);
  ctx.lineTo(x + R * 0.22 + run2 * swing, foot);
  ctx.stroke();
  // Butsalar
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.ellipse(x - R * 0.22 + run * swing + face * R * 0.12, foot, R * 0.2, R * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + R * 0.22 + run2 * swing + face * R * 0.12, foot, R * 0.2, R * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shortik
  ctx.fillStyle = "#f8fafc";
  roundRect(ctx, x - R * 0.62, y + R * 0.15, R * 1.24, R * 0.5, R * 0.18);
  ctx.fill();

  // Qo'llar (forma rangida, tebranadi)
  ctx.strokeStyle = color;
  ctx.lineWidth = R * 0.26;
  ctx.beginPath();
  ctx.moveTo(x - R * 0.58, y - R * 0.35);
  ctx.lineTo(x - R * 0.85 + run2 * R * 0.25, y + R * 0.25);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + R * 0.58, y - R * 0.35);
  ctx.lineTo(x + R * 0.85 + run * R * 0.25, y + R * 0.25);
  ctx.stroke();
  // Qo'l uchlari (teri yoki darvozabonda sariq qo'lqop)
  const handColor = p.isGK ? "#fde047" : "#f1c27d";
  ctx.fillStyle = handColor;
  for (const [ax, ay] of [
    [x - R * 0.85 + run2 * R * 0.25, y + R * 0.25],
    [x + R * 0.85 + run * R * 0.25, y + R * 0.25],
  ] as [number, number][]) {
    ctx.beginPath();
    ctx.arc(ax, ay, R * (p.isGK ? 0.19 : 0.14), 0, Math.PI * 2);
    ctx.fill();
  }

  // Tana (forma)
  ctx.fillStyle = color;
  roundRect(ctx, x - R * 0.68, y - R * 0.72, R * 1.36, R * 1.05, R * 0.32);
  ctx.fill();
  ctx.lineWidth = p.isGK ? 3 : 1.5;
  ctx.strokeStyle = p.isGK ? "#fde047" : "rgba(0,0,0,0.25)";
  ctx.stroke();

  // Raqam formada
  ctx.fillStyle = "#fff";
  ctx.font = `bold ${Math.round(R * 0.72)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(p.number), x, y - R * 0.12);

  // Bosh
  const hx = x;
  const hy = y - R * 1.15;
  ctx.beginPath();
  ctx.arc(hx, hy, R * 0.5, 0, Math.PI * 2);
  ctx.fillStyle = "#f1c27d";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.stroke();
  // Soch
  ctx.fillStyle = "#3b2417";
  ctx.beginPath();
  ctx.arc(hx, hy - R * 0.06, R * 0.5, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();
  // Yuz yo'nalishi (ko'z/burun)
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.arc(hx + face * R * 0.24, hy + R * 0.08, R * 0.07, 0, Math.PI * 2);
  ctx.fill();

  // Ism (tepada)
  if (p.name && !p.isGK) {
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.textBaseline = "alphabetic";
    const label = p.name.length > 10 ? p.name.slice(0, 10) + "…" : p.name;
    const w = ctx.measureText(label).width;
    const ny = hy - R * 0.7 - 5;
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(x - w / 2 - 4, ny - 12, w + 8, 16);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(label, x, ny);
  } else if (p.isGK) {
    // Darvozabon yorlig'i
    ctx.font = "700 11px system-ui, sans-serif";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(x - 15, hy - R * 0.7 - 17, 30, 16);
    ctx.fillStyle = "#fde047";
    ctx.textAlign = "center";
    ctx.fillText("GK", x, hy - R * 0.7 - 5);
  }
}

// ---------- Top ----------
function drawBall(ctx: CanvasRenderingContext2D, e: RenderEnt) {
  ctx.beginPath();
  ctx.ellipse(e.x, e.y + BALL_RADIUS * 0.8, BALL_RADIUS * 0.9, BALL_RADIUS * 0.45, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(e.x, e.y, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#0f172a";
  ctx.stroke();
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(e.x, e.y, BALL_RADIUS * 0.42, 0, Math.PI * 2);
  ctx.fill();
}

// ---------- Gol effekti ----------
function drawGoalFlash(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.font = "bold 120px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.strokeText("GOL!", FIELD_W / 2, FIELD_H / 2);
  ctx.fillStyle = "#facc15";
  ctx.fillText("GOL!", FIELD_W / 2, FIELD_H / 2);
  ctx.restore();
}
