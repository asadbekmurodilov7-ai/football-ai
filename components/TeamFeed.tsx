"use client";

import { useEffect, useRef } from "react";
import type { FeedEntry } from "@shared/types";
import { TEAM_COLORS, TEAM_NAMES } from "@shared/constants";

// Jamoa aloqasi paneli — jamoadoshlar yozgan buyruqlar jonli ko'rinadi.
// Raqib jamoa bu yozuvlarni umuman olmaydi (server team-channel bilan ajratadi).
export default function TeamFeed({
  entries,
  myPlayerId,
  showTeam = false,
  title = "Jamoa aloqasi",
  className = "",
}: {
  entries: FeedEntry[];
  myPlayerId?: string;
  showTeam?: boolean; // ustoz ko'rinishida ikkala jamoa uchun rang/yorliq
  title?: string;
  className?: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const newestId = entries[0]?.id;

  // Yangi xabar kelganda ro'yxatning tepasiga (eng yangisi shu yerda) qaytadi
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [newestId]);

  return (
    <div
      className={`rounded-2xl border border-white/10 bg-[#0f1830]/95 p-3 ${className}`}
    >
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
        {title}
      </div>

      {entries.length === 0 ? (
        <p className="px-1 py-2 text-xs text-slate-500">
          Hali buyruq yo'q. Jamoadoshlaringiz yozganda shu yerda ko'rinadi.
        </p>
      ) : (
        <ul
          ref={listRef}
          className="flex max-h-52 flex-col gap-1.5 overflow-y-auto pr-1"
        >
          {entries.map((e) => {
            const mine = e.playerId === myPlayerId;
            const color = TEAM_COLORS[e.team];
            return (
              <li
                key={e.id}
                className={`animate-feed-in rounded-lg px-2.5 py-1.5 text-sm ${
                  mine ? "bg-emerald-500/15 ring-1 ring-emerald-400/40" : "bg-white/5"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                    style={{ background: color }}
                  >
                    {e.number}
                  </span>
                  <span className="truncate text-xs font-semibold text-slate-200">
                    {mine ? "Siz" : e.name}
                    {showTeam && (
                      <span className="ml-1 text-[10px] font-normal text-slate-400">
                        · {TEAM_NAMES[e.team]}
                      </span>
                    )}
                  </span>
                </div>
                <div className="mt-0.5 pl-7">
                  <span className="text-slate-100">“{e.text}”</span>
                  <span className="ml-1 text-[11px] text-slate-400">{e.message}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
