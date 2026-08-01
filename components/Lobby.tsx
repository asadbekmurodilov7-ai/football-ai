"use client";

import type { Player } from "@shared/types";
import { TEAM_COLORS, TEAM_NAMES } from "@shared/constants";

export default function Lobby({ players }: { players: Player[] }) {
  const teams: ("A" | "B")[] = ["A", "B"];
  return (
    <div className="grid grid-cols-2 gap-4">
      {teams.map((t) => {
        const list = players
          .filter((p) => p.team === t && !p.isGK)
          .sort((a, b) => a.number - b.number);
        return (
          <div
            key={t}
            className="overflow-hidden rounded-xl bg-[#111a2e] p-4"
            style={{
              borderTop: `2px solid ${TEAM_COLORS[t]}`,
              background: `linear-gradient(180deg, ${TEAM_COLORS[t]}14, transparent 40%), #111a2e`,
            }}
          >
            <div className="mb-3 flex items-center gap-2">
              <span
                className="inline-block h-3 w-3 rounded-full"
                style={{ background: TEAM_COLORS[t] }}
              />
              <span className="font-semibold">{TEAM_NAMES[t]}</span>
              <span className="ml-auto text-sm text-slate-400">
                {list.length} o'yinchi
              </span>
            </div>
            <ul className="space-y-1.5">
              {list.length === 0 && (
                <li className="text-sm text-slate-500">Hali hech kim yo'q…</li>
              )}
              {list.map((p) => (
                <li
                  key={p.id}
                  className={`flex animate-row-in items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${
                    p.isBot ? "bg-black/10 text-slate-400" : "bg-black/20"
                  }`}
                >
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ background: TEAM_COLORS[t] }}
                  >
                    {p.number}
                  </span>
                  <span className="truncate">{p.isBot ? "🤖 AI bot" : p.name}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
