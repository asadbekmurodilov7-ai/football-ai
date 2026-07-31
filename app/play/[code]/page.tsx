"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getSocket } from "@/lib/socket";
import { unlockAudio, playGoal, playWhistle } from "@/lib/sound";
import Field from "@/components/Field";
import Scoreboard from "@/components/Scoreboard";
import PromptBox from "@/components/PromptBox";
import TeamFeed from "@/components/TeamFeed";
import type { GameState, Team, FeedEntry } from "@shared/types";
import { TEAM_COLORS, TEAM_NAMES } from "@shared/constants";

interface Me {
  playerId: string;
  team: Team;
  number: number;
}

export default function PlayPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [me, setMe] = useState<Me | null>(null);
  const [name, setName] = useState("");
  const [state, setState] = useState<GameState | null>(null);
  const [lastResult, setLastResult] = useState<string>("");
  const [feed, setFeed] = useState<FeedEntry[]>([]);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const joinedRef = useRef(false);
  // Ovoz effektlari uchun oldingi holatni kuzatamiz
  const prevScore = useRef(0);
  const prevStatus = useRef<string>("lobby");

  useEffect(() => {
    const saved = sessionStorage.getItem("fb_name");
    if (saved) setName(saved);
  }, []);

  // Socket uzilib qayta ulanganda (telefon uxlashi, tarmoq almashishi) o'yinchini
  // avtomatik tiklaymiz — aks holda promptlar ishlamay qoladi.
  useEffect(() => {
    const socket = getSocket();
    const tryRejoin = () => {
      const raw = sessionStorage.getItem(`fb_me_${code}`);
      if (!raw) return;
      let saved: Me;
      try {
        saved = JSON.parse(raw);
      } catch {
        return;
      }
      socket.emit("player:rejoin", { code, playerId: saved.playerId }, (res) => {
        if (res.ok) {
          joinedRef.current = true;
          setMe({ playerId: res.playerId, team: res.team, number: res.number });
        } else {
          // O'yinchi endi mavjud emas (server qayta ishga tushgan yoki xona yopilgan)
          sessionStorage.removeItem(`fb_me_${code}`);
        }
      });
    };
    if (socket.connected) tryRejoin();
    socket.on("connect", tryRejoin);
    return () => {
      socket.off("connect", tryRejoin);
    };
  }, [code]);

  useEffect(() => {
    const socket = getSocket();
    const onState = (s: GameState) => {
      setState(s);
      // Gol ovozi — umumiy hisob oshsa
      const total = s.score.A + s.score.B;
      if (total > prevScore.current && prevStatus.current === "playing") {
        playGoal();
      }
      prevScore.current = total;
      // Hushtak — o'yin boshlanganda/tugaganda
      if (prevStatus.current !== "playing" && s.status === "playing") {
        playWhistle();
      } else if (prevStatus.current === "playing" && s.status === "finished") {
        playWhistle();
      }
      prevStatus.current = s.status;
    };
    const onResult = (d: { ok: boolean; message: string }) =>
      setLastResult(d.message);
    const onFeed = (entry: FeedEntry) =>
      setFeed((prev) => [entry, ...prev].slice(0, 12));
    socket.on("state", onState);
    socket.on("action:result", onResult);
    socket.on("team:feed", onFeed);
    return () => {
      socket.off("state", onState);
      socket.off("action:result", onResult);
      socket.off("team:feed", onFeed);
    };
  }, []);

  // Klaviatura boshqaruvi: strelka/WASD — harakat, SPACE — top olish/zarba.
  // Matn maydoniga yozayotganda ishlamaydi (prompt yozishga xalaqit bermaydi).
  useEffect(() => {
    if (!me) return;
    const MOVE = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD"];
    const keys = new Set<string>();
    let last = { dx: 0, dy: 0 };
    const sendInput = () => {
      let dx = 0;
      let dy = 0;
      if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= 1;
      if (keys.has("ArrowRight") || keys.has("KeyD")) dx += 1;
      if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= 1;
      if (keys.has("ArrowDown") || keys.has("KeyS")) dy += 1;
      if (dx !== last.dx || dy !== last.dy) {
        last = { dx, dy };
        getSocket().emit("player:input", { code, dx, dy });
      }
    };
    const typing = () =>
      document.activeElement?.tagName === "INPUT" ||
      document.activeElement?.tagName === "TEXTAREA";
    const onDown = (e: KeyboardEvent) => {
      if (typing()) return; // matn yozayotganda tegmaymiz
      if (e.code === "Space") {
        e.preventDefault();
        getSocket().emit("player:space", { code });
        return;
      }
      if (MOVE.includes(e.code)) {
        e.preventDefault();
        if (!keys.has(e.code)) {
          keys.add(e.code);
          sendInput();
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (keys.has(e.code)) {
        keys.delete(e.code);
        sendInput();
      }
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      getSocket().emit("player:input", { code, dx: 0, dy: 0 });
    };
  }, [me, code]);

  const join = (e?: React.FormEvent) => {
    e?.preventDefault();
    const n = name.trim();
    if (!n) return setError("Ismingizni kiriting");
    if (joinedRef.current) return;
    unlockAudio(); // foydalanuvchi bosishi — audio kontekstini uyg'otamiz
    setJoining(true);
    setError("");
    sessionStorage.setItem("fb_name", n);
    getSocket().emit("player:join", { code, name: n }, (res) => {
      setJoining(false);
      if (res.ok) {
        joinedRef.current = true;
        const m = { playerId: res.playerId, team: res.team, number: res.number };
        setMe(m);
        // Uzilib qayta ulanish uchun eslab qolamiz
        sessionStorage.setItem(`fb_me_${code}`, JSON.stringify(m));
      } else {
        setError(res.message);
      }
    });
  };

  const sendPrompt = (text: string) =>
    getSocket().emit("player:prompt", { code, text });

  // Qo'shilish formasi
  if (!me) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6">
        <h1 className="text-3xl font-black">
          Football<span className="text-emerald-400">.ai</span>
        </h1>
        <form
          onSubmit={join}
          className="w-full max-w-sm space-y-3 rounded-2xl bg-[#111a2e] p-6"
        >
          <p className="text-sm text-slate-400">
            O'yin kodi:{" "}
            <span className="font-mono font-bold tracking-widest text-emerald-400">
              {code}
            </span>
          </p>
          <label className="block text-lg font-semibold">Ismingizni yozing</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ismingiz"
            maxLength={20}
            autoFocus
            className="w-full rounded-xl bg-black/40 px-3 py-3 outline-none ring-1 ring-white/10 focus:ring-emerald-400"
          />
          <button
            type="submit"
            disabled={joining}
            className="w-full rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
          >
            {joining ? "Qo'shilmoqda…" : "O'yinga qo'shilish"}
          </button>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <Link href="/" className="block text-center text-xs text-slate-500 underline">
            Bosh sahifa
          </Link>
        </form>
      </main>
    );
  }

  const isPlaying = state?.status === "playing";

  return (
    <main className="mx-auto max-w-4xl p-4 pb-56">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-semibold"
          style={{ background: TEAM_COLORS[me.team] }}
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/30 text-xs">
            {me.number}
          </span>
          <span>
            {TEAM_NAMES[me.team]} · siz #{me.number}
          </span>
        </div>
        <Scoreboard state={state} />
      </div>

      <Field state={state} highlightPlayerId={me.playerId} />

      {isPlaying && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-black/20 px-3 py-1.5 text-center text-xs text-slate-400">
          <span>⌨️ <b className="text-slate-200">Strelka / WASD</b> — yurish</span>
          <span>␣ <b className="text-slate-200">SPACE</b> — topni ol / zarba</span>
          <span className="text-slate-500">(pastdagi oynaga yozsangiz — buyruq/AI)</span>
        </div>
      )}

      <TeamFeed
        entries={feed}
        myPlayerId={me.playerId}
        title={`${TEAM_NAMES[me.team]} aloqasi`}
        className="mt-4"
      />

      {!isPlaying && (
        <div className="mt-4 rounded-xl bg-[#111a2e] p-4 text-center text-slate-300">
          {state?.status === "finished"
            ? state.winner
              ? `🏆 G'olib: ${TEAM_NAMES[state.winner]}`
              : "🤝 Durrang!"
            : "Ustoz o'yinni boshlashini kuting…"}
        </div>
      )}

      <PromptBox
        onSend={sendPrompt}
        lastResult={lastResult}
        disabled={!isPlaying}
      />
    </main>
  );
}
