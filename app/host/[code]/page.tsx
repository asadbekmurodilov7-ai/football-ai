"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getSocket } from "@/lib/socket";
import { unlockAudio, playGoal, playWhistle, playCountdownTick } from "@/lib/sound";
import Field from "@/components/Field";
import Scoreboard from "@/components/Scoreboard";
import Lobby from "@/components/Lobby";
import TeamFeed from "@/components/TeamFeed";
import type { GameState, Player, FeedEntry, Team } from "@shared/types";
import { TEAM_NAMES, DEFAULT_DURATION_SEC } from "@shared/constants";

interface MatchEvent {
  kind: "goal" | "start" | "end";
  text: string;
  team?: Team;
  ts: number;
}

const BOT_LEVELS = [
  { v: 1, label: "Oson" },
  { v: 2, label: "O'rta" },
  { v: 3, label: "Qiyin" },
];

export default function HostPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [state, setState] = useState<GameState | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [status, setStatus] = useState<string>("lobby");
  const [notFound, setNotFound] = useState(false);
  const [minutes, setMinutes] = useState(DEFAULT_DURATION_SEC / 60);
  const [feed, setFeed] = useState<FeedEntry[]>([]);
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [botLevel, setBotLevel] = useState(2);
  const prevScore = useRef(0);
  const prevStatus = useRef<string>("lobby");
  const prevCountNum = useRef(0); // sanoq "bip"i uchun
  // Egalik foizi — klient tomonida hasBall'dan taxminiy hisoblanadi (server o'zgarmaydi)
  const possessionTicks = useRef({ A: 0, B: 0 });
  const [possession, setPossession] = useState({ A: 50, B: 50 });

  useEffect(() => {
    const socket = getSocket();
    const watch = () =>
      socket.emit("host:watch", { code }, (res) => {
        if (!res.ok) setNotFound(true);
      });
    watch();
    socket.on("connect", watch);

    const onState = (s: GameState) => {
      setState(s);
      setPlayers(s.players);
      setStatus(s.status);
      const total = s.score.A + s.score.B;
      if (total > prevScore.current && prevStatus.current === "playing") {
        playGoal();
      }
      prevScore.current = total;
      if (prevStatus.current !== "playing" && s.status === "playing") {
        playWhistle();
        possessionTicks.current = { A: 0, B: 0 }; // yangi o'yin — statistika noldan
      } else if (prevStatus.current === "playing" && s.status === "finished") {
        playWhistle();
      }
      prevStatus.current = s.status;

      // Sanoq "bip"i: raqam o'zgarganda (3→2→1) qisqa ton, tugaganda "go" toni
      const countNum = s.countdownMs > 0 ? Math.ceil(s.countdownMs / 1000) : 0;
      if (countNum !== prevCountNum.current) {
        if (countNum > 0) playCountdownTick(false);
        else if (prevCountNum.current > 0) playCountdownTick(true);
        prevCountNum.current = countNum;
      }

      // Egalik foizi — top kimda bo'lsa shu jamoaning hisoblagichi oshadi
      if (s.status === "playing" && s.ball.ownerId) {
        const owner = s.players.find((p) => p.id === s.ball.ownerId);
        if (owner) possessionTicks.current[owner.team]++;
        const { A, B } = possessionTicks.current;
        const sum = A + B;
        if (sum > 0) setPossession({ A: (A / sum) * 100, B: (B / sum) * 100 });
      }
    };
    const onLobby = (d: { players: Player[]; status: string }) => {
      setPlayers(d.players);
      setStatus(d.status);
    };
    const onFeed = (entry: FeedEntry) =>
      setFeed((prev) => [entry, ...prev].slice(0, 20));
    const onEvent = (ev: MatchEvent) =>
      setEvents((prev) => [ev, ...prev].slice(0, 12));
    socket.on("state", onState);
    socket.on("lobby", onLobby);
    socket.on("team:feed", onFeed);
    socket.on("match:event", onEvent);
    return () => {
      socket.off("state", onState);
      socket.off("lobby", onLobby);
      socket.off("team:feed", onFeed);
      socket.off("match:event", onEvent);
      socket.off("connect", watch);
    };
  }, [code]);

  const start = () => {
    unlockAudio();
    getSocket().emit("host:start", {
      code,
      durationSec: Math.round(minutes * 60),
    });
  };
  const stop = () => getSocket().emit("host:stop", { code });

  const winner = state?.winner;
  const humans = players.filter((p) => !p.isGK && !p.isBot).length;
  const botsPerTeam = players.filter((p) => p.team === "A" && p.isBot).length;
  const outA = players.filter((p) => p.team === "A" && !p.isGK).length;
  const outB = players.filter((p) => p.team === "B" && !p.isGK).length;
  const canStart = humans >= 1 && outA >= 1 && outB >= 1;

  const changeBots = (delta: number) => {
    const v = Math.max(0, Math.min(5, botsPerTeam + delta));
    getSocket().emit("host:setBots", { code, perTeam: v });
  };

  const changeBotLevel = (lvl: number) => {
    setBotLevel(lvl);
    getSocket().emit("host:setBotLevel", { code, level: lvl });
  };

  if (notFound) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg">Bunday kodli o'yin topilmadi.</p>
        <Link href="/" className="text-emerald-400 underline">
          Bosh sahifaga qaytish
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="text-xl font-black">
          Football<span className="text-emerald-400">.ai</span>
        </Link>
        <div className="flex items-center gap-3 rounded-xl bg-[#111a2e] px-4 py-2">
          <span className="text-sm text-slate-400">O'yin kodi:</span>
          <span className="font-mono text-2xl font-bold tracking-[0.3em] text-emerald-400">
            {code}
          </span>
        </div>
      </div>

      <div className="mb-4 flex justify-center">
        <Scoreboard state={state} big possession={possession} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          <div className="stadium-frame">
            <Field state={state} />
          </div>
          {winner !== undefined && status === "finished" && (
            <div className="mt-4 rounded-xl bg-emerald-500/15 p-4 text-center text-lg font-semibold text-emerald-300">
              {winner
                ? `🏆 G'olib: ${TEAM_NAMES[winner]}!`
                : "🤝 Durrang!"}
            </div>
          )}
        </div>

        <aside className="space-y-4">
          {/* Boshqaruv */}
          <div className="rounded-xl bg-[#111a2e] p-4">
            {status !== "playing" ? (
              <>
                <label className="mb-2 block text-sm text-slate-400">
                  O'yin davomiyligi (daqiqa)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                  className="mb-3 w-full rounded-lg bg-black/40 px-3 py-2 outline-none ring-1 ring-white/10 focus:ring-emerald-400"
                />
                {/* AI botlar — 1 kishi ham o'ynay olishi uchun */}
                <div className="mb-3 rounded-lg bg-black/20 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">🤖 AI botlar</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => changeBots(-1)}
                        disabled={botsPerTeam <= 0}
                        className="h-7 w-7 rounded-lg bg-white/10 text-lg font-bold leading-none hover:bg-white/20 disabled:opacity-30"
                      >
                        −
                      </button>
                      <span className="w-6 text-center font-mono text-lg">{botsPerTeam}</span>
                      <button
                        onClick={() => changeBots(1)}
                        disabled={botsPerTeam >= 5}
                        className="h-7 w-7 rounded-lg bg-white/10 text-lg font-bold leading-none hover:bg-white/20 disabled:opacity-30"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">
                    Har jamoaga qo'shiladi. Yolg'iz bo'lsangiz bot qo'shib o'ynayvering.
                  </p>
                  {botsPerTeam > 0 && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <span className="text-xs text-slate-400">Qiyinlik:</span>
                      {BOT_LEVELS.map((l) => (
                        <button
                          key={l.v}
                          onClick={() => changeBotLevel(l.v)}
                          className={`rounded-md px-2 py-0.5 text-xs ${
                            botLevel === l.v
                              ? "bg-emerald-500 font-semibold text-black"
                              : "bg-white/10 text-slate-200 hover:bg-white/20"
                          }`}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  onClick={start}
                  disabled={!canStart}
                  className="w-full rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
                >
                  {status === "finished" ? "Qayta boshlash" : "O'yinni boshlash"}
                </button>
                {!canStart && (
                  <p className="mt-2 text-center text-xs text-slate-500">
                    Kamida 1 o'yinchi va har ikkala jamoada o'yinchi/bot kerak
                  </p>
                )}
              </>
            ) : (
              <button
                onClick={stop}
                className="w-full rounded-xl bg-red-500 px-4 py-3 font-semibold text-white hover:bg-red-400"
              >
                O'yinni to'xtatish
              </button>
            )}
          </div>

          {/* Jamoalar */}
          <Lobby players={players} />

          {/* Match hodisalari (gol, boshlanish, tugash) */}
          {events.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#0f1830]/95 p-3">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Match hodisalari
              </div>
              <ul className="space-y-1 text-sm text-slate-200">
                {events.map((e) => (
                  <li key={e.ts + e.text}>{e.text}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Eng ko'p gol urganlar */}
          {(() => {
            const scorers = players
              .filter((p) => (p.goals ?? 0) > 0)
              .sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0))
              .slice(0, 5);
            if (scorers.length === 0) return null;
            return (
              <div className="rounded-2xl border border-white/10 bg-[#0f1830]/95 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  ⚽ Eng ko'p gol
                </div>
                <ul className="space-y-1 text-sm text-slate-200">
                  {scorers.map((p) => (
                    <li key={p.id} className="flex justify-between">
                      <span>
                        {p.isBot ? "🤖 AI bot" : p.name} · {TEAM_NAMES[p.team]}
                      </span>
                      <span className="font-bold">{p.goals}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}

          {/* Buyruqlar oqimi — ustoz ikkala jamoani ko'radi */}
          <TeamFeed
            entries={feed}
            showTeam
            title="Buyruqlar oqimi (ikkala jamoa)"
          />
        </aside>
      </div>
    </main>
  );
}
