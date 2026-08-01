"use client";

import { useEffect, useRef, useState } from "react";
import type { GameState } from "@shared/types";
import { TEAM_COLORS, TEAM_NAMES } from "@shared/constants";

function fmt(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

export default function Scoreboard({
  state,
  big = false,
  possession,
}: {
  state: GameState | null;
  big?: boolean;
  // Egalik foizi (0..100), yig'indisi ~100. Berilmasa panel ko'rsatilmaydi.
  possession?: { A: number; B: number };
}) {
  const score = state?.score ?? { A: 0, B: 0 };
  const time = state?.timeLeftMs ?? 0;
  const status = state?.status ?? "lobby";
  const low = status === "playing" && time <= 30000; // oxirgi 30s — vaqt qizil

  const prevScore = useRef({ A: 0, B: 0 });
  const [flashTeam, setFlashTeam] = useState<"A" | "B" | null>(null);

  useEffect(() => {
    const prev = prevScore.current;
    if (score.A > prev.A) setFlashTeam("A");
    else if (score.B > prev.B) setFlashTeam("B");
    prevScore.current = score;
  }, [score.A, score.B]);

  useEffect(() => {
    if (!flashTeam) return;
    const t = setTimeout(() => setFlashTeam(null), 900);
    return () => clearTimeout(t);
  }, [flashTeam]);

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-2xl bg-[#111a2e] shadow-lg ${
        big ? "gap-6 px-8 py-4 sm:gap-14" : "gap-4 px-5 py-3 sm:gap-8"
      } ${flashTeam ? "animate-score-flash" : ""}`}
      style={
        flashTeam
          ? ({ "--flash-color": `${TEAM_COLORS[flashTeam]}55` } as React.CSSProperties)
          : undefined
      }
    >
      <TeamScore team="A" value={score.A} big={big} />
      <div className={`text-center ${big ? "min-w-[150px]" : "min-w-[90px]"}`}>
        <div
          className={`font-mono font-bold tabular-nums ${
            big ? "text-5xl sm:text-7xl" : "text-2xl sm:text-3xl"
          } ${low ? "text-red-400" : ""}`}
        >
          {fmt(time)}
        </div>
        <div
          className={`uppercase tracking-wide text-slate-400 ${
            big ? "text-sm" : "text-[11px]"
          }`}
        >
          {status === "playing"
            ? "o'yin ketmoqda"
            : status === "finished"
            ? "tugadi"
            : "kutilmoqda"}
        </div>
      </div>
      <TeamScore team="B" value={score.B} big={big} />

      {possession && (
        <div className="absolute inset-x-0 bottom-0 flex h-1">
          <div
            className="h-full transition-[width] duration-500"
            style={{ width: `${possession.A}%`, background: TEAM_COLORS.A }}
          />
          <div
            className="h-full transition-[width] duration-500"
            style={{ width: `${possession.B}%`, background: TEAM_COLORS.B }}
          />
        </div>
      )}
    </div>
  );
}

function TeamScore({
  team,
  value,
  big,
}: {
  team: "A" | "B";
  value: number;
  big: boolean;
}) {
  const num = (
    <span
      key={value}
      className={`inline-block animate-score-pop font-bold tabular-nums ${
        big ? "text-6xl sm:text-8xl" : "text-3xl sm:text-4xl"
      }`}
    >
      {value}
    </span>
  );
  return (
    <div className={`flex items-center ${big ? "gap-4" : "gap-3"}`}>
      {team === "B" && num}
      <div className="flex items-center gap-2">
        <span
          className={`inline-block rounded-full ${big ? "h-6 w-6" : "h-4 w-4"}`}
          style={{ background: TEAM_COLORS[team] }}
        />
        <span
          className={`hidden sm:inline text-slate-300 ${
            big ? "text-lg font-semibold" : "text-sm"
          }`}
        >
          {TEAM_NAMES[team]}
        </span>
      </div>
      {team === "A" && num}
    </div>
  );
}
