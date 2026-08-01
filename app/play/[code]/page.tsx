"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getSocket } from "@/lib/socket";
import { unlockAudio, playGoal, playWhistle, playCountdownTick } from "@/lib/sound";
import Field from "@/components/Field";
import Scoreboard from "@/components/Scoreboard";
import PromptBox from "@/components/PromptBox";
import TeamFeed from "@/components/TeamFeed";
import TouchControls from "@/components/TouchControls";
import { useIsMobile, useIsPortrait } from "@/lib/useViewport";
import type { GameState, Team, FeedEntry } from "@shared/types";
import { TEAM_COLORS, TEAM_NAMES, STAMINA_MAX, FIELD_W, FIELD_H } from "@shared/constants";

interface MatchEvent {
  kind: "goal" | "start" | "end";
  text: string;
  team?: Team;
  ts: number;
}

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
  const [event, setEvent] = useState<MatchEvent | null>(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const joinedRef = useRef(false);
  // Ovoz effektlari uchun oldingi holatni kuzatamiz
  const prevScore = useRef(0);
  const prevStatus = useRef<string>("lobby");
  // Sanoq "bip"i uchun oxirgi ko'rsatilgan raqamni kuzatamiz (3→2→1→go)
  const prevCountNum = useRef(0);
  // Egalik foizi — klient tomonida hasBall'dan taxminiy hisoblanadi (server o'zgarmaydi)
  const possessionTicks = useRef({ A: 0, B: 0 });
  const [possession, setPossession] = useState({ A: 50, B: 50 });
  // Telefon / ekran yo'nalishi — immersiv o'yin rejimi uchun
  const isMobile = useIsMobile();
  const isPortrait = useIsPortrait();
  // "Telefonni aylantirsangiz kattaroq" maslahati — faqat BIR MARTA ko'rsatiladi
  const [showRotateHint, setShowRotateHint] = useState(false);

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
        possessionTicks.current = { A: 0, B: 0 }; // yangi o'yin — statistika noldan
      } else if (prevStatus.current === "playing" && s.status === "finished") {
        playWhistle();
      }
      prevStatus.current = s.status;

      // Sanoq "bip"i: raqam o'zgarganda (3→2→1) qisqa ton, tugaganda "go" toni
      const countNum = s.countdownMs > 0 ? Math.ceil(s.countdownMs / 1000) : 0;
      if (countNum !== prevCountNum.current) {
        if (countNum > 0) playCountdownTick(false);
        else if (prevCountNum.current > 0) playCountdownTick(true); // sanoq tugadi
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
    const onResult = (d: { ok: boolean; message: string }) =>
      setLastResult(d.message);
    const onFeed = (entry: FeedEntry) =>
      setFeed((prev) => [entry, ...prev].slice(0, 12));
    const onEvent = (ev: MatchEvent) => {
      setEvent(ev);
      setTimeout(
        () => setEvent((cur) => (cur && cur.ts === ev.ts ? null : cur)),
        3500
      );
    };
    socket.on("state", onState);
    socket.on("action:result", onResult);
    socket.on("team:feed", onFeed);
    socket.on("match:event", onEvent);
    return () => {
      socket.off("state", onState);
      socket.off("action:result", onResult);
      socket.off("team:feed", onFeed);
      socket.off("match:event", onEvent);
    };
  }, []);

  // Klaviatura boshqaruvi: strelka/WASD — harakat, Shift — sprint, SPACE — top/zarba, E — pas.
  // Matn maydoniga yozayotganda ishlamaydi (prompt yozishga xalaqit bermaydi).
  useEffect(() => {
    if (!me) return;
    const MOVE = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD"];
    const keys = new Set<string>();
    let last = { dx: 0, dy: 0, sprint: false };
    const sendInput = () => {
      let dx = 0;
      let dy = 0;
      if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= 1;
      if (keys.has("ArrowRight") || keys.has("KeyD")) dx += 1;
      if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= 1;
      if (keys.has("ArrowDown") || keys.has("KeyS")) dy += 1;
      const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
      if (dx !== last.dx || dy !== last.dy || sprint !== last.sprint) {
        last = { dx, dy, sprint };
        getSocket().emit("player:input", { code, dx, dy, sprint });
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
      if (e.code === "KeyE") {
        e.preventDefault();
        getSocket().emit("player:pass", { code });
        return;
      }
      if (MOVE.includes(e.code) || e.code === "ShiftLeft" || e.code === "ShiftRight") {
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

  // Immersiv rejim + portret bo'lsa, aylantirish maslahatini BIR MARTA ko'rsatamiz
  // (majburlamaymiz — o'yinchi o'zi hal qiladi). ~5s dan keyin avtomatik yo'qoladi.
  useEffect(() => {
    if (state?.status !== "playing" || !isMobile || !isPortrait) return;
    if (sessionStorage.getItem("fb_rotate_hint")) return;
    sessionStorage.setItem("fb_rotate_hint", "1");
    setShowRotateHint(true);
    const t = setTimeout(() => setShowRotateHint(false), 5000);
    return () => clearTimeout(t);
  }, [state?.status, isMobile, isPortrait]);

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
  const meP = state?.players.find((p) => p.id === me.playerId);
  const stamina = meP?.stamina ?? STAMINA_MAX;
  const myGoals = meP?.goals ?? 0;
  // Immersiv rejim: telefon + o'yin ketmoqda → maydon butun ekranni egallaydi,
  // boshqaruv maydon ustida suzadi (chapda joystick, o'ngda tugmalar).
  const immersive = isPlaying && isMobile;

  // Immersiv panel uchun ixcham vaqt satri
  const timeLeft = state?.timeLeftMs ?? 0;
  const totalSec = Math.max(0, Math.ceil(timeLeft / 1000));
  const timeStr = `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, "0")}`;
  const timeLow = timeLeft <= 30000;

  if (immersive) {
    return (
      <main className="play-immersive bg-[#0a1220]">
        {/* Maydon — ekranga sig'adigan qilib markazda (landshaftda balandlik, portretda kenglik chegara) */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div style={{ width: `min(100dvw, calc(100dvh * ${FIELD_W} / ${FIELD_H}))` }}>
            <Field state={state} highlightPlayerId={me.playerId} />
          </div>
        </div>

        {/* Yuqori-chap: mening ixcham badge (kichik, maydonni to'smaydi) */}
        <div
          className="pointer-events-none absolute left-2 z-40 flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold shadow-lg"
          style={{
            top: "max(0.375rem, env(safe-area-inset-top))",
            background: TEAM_COLORS[me.team],
          }}
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/30 text-[10px]">
            {me.number}
          </span>
          {myGoals > 0 && <span className="pr-1">⚽{myGoals}</span>}
        </div>

        {/* Yuqori-o'ng: ixcham hisob + vaqt (o'ng burchakda, kichik) */}
        <div
          className="pointer-events-none absolute right-2 z-40 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-sm font-bold text-white shadow-lg backdrop-blur"
          style={{ top: "max(0.375rem, env(safe-area-inset-top))" }}
        >
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: TEAM_COLORS.A }} />
          <span className="tabular-nums">{state?.score.A ?? 0}</span>
          <span className="text-slate-500">:</span>
          <span className="tabular-nums">{state?.score.B ?? 0}</span>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: TEAM_COLORS.B }} />
          <span className={`ml-1 tabular-nums ${timeLow ? "text-red-400" : "text-slate-300"}`}>
            {timeStr}
          </span>
        </div>

        {/* Match hodisasi toast (gol, boshlanish, tugash) */}
        {event && (
          <div className="pointer-events-none fixed left-1/2 top-11 z-50 -translate-x-1/2 rounded-full bg-black/85 px-4 py-1.5 text-xs font-bold text-white shadow-2xl ring-1 ring-white/10">
            {event.text}
          </div>
        )}

        {/* Aylantirish maslahati — faqat bir marta, ~5s, majburlamaydi */}
        {showRotateHint && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-center shadow-2xl ring-1 ring-white/10 backdrop-blur">
            <span className="animate-rotate-hint text-xl">📱</span>
            <span className="text-xs font-medium text-white">
              Telefonni aylantirsangiz ekran kattaroq bo'ladi 🔄
            </span>
          </div>
        )}

        <PromptBox onSend={sendPrompt} lastResult={lastResult} disabled={!isPlaying} />
        <TouchControls
          onInput={(dx, dy, sprint) =>
            getSocket().emit("player:input", { code, dx, dy, sprint })
          }
          onSpace={() => getSocket().emit("player:space", { code })}
          onPass={() => getSocket().emit("player:pass", { code })}
          stamina={stamina}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl p-4 pb-56">
      {/* Match hodisasi toast (gol, boshlanish, tugash) */}
      {event && (
        <div className="fixed left-1/2 top-3 z-50 -translate-x-1/2 rounded-full bg-black/85 px-5 py-2 text-sm font-bold text-white shadow-2xl ring-1 ring-white/10">
          {event.text}
        </div>
      )}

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
          {myGoals > 0 && <span className="rounded bg-black/30 px-1.5">⚽ {myGoals}</span>}
        </div>
        <Scoreboard state={state} possession={possession} />
      </div>

      {/* Stamina (sprint quvvati) */}
      {isPlaying && (
        <div className="mb-2 flex items-center gap-2">
          <span className="text-xs text-slate-400">⚡</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${(stamina / STAMINA_MAX) * 100}%`,
                background: stamina > 30 ? "#34d399" : "#f59e0b",
              }}
            />
          </div>
        </div>
      )}

      <div className="stadium-frame">
        <Field state={state} highlightPlayerId={me.playerId} />
      </div>

      {isPlaying && (
        <div className="mt-2 hidden flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-black/20 px-3 py-1.5 text-center text-xs text-slate-400 sm:flex">
          <span>⌨️ <b className="text-slate-200">Strelka/WASD</b> yurish</span>
          <span><b className="text-slate-200">Shift</b> sprint</span>
          <span>␣ <b className="text-slate-200">SPACE</b> top/zarba</span>
          <span><b className="text-slate-200">E</b> pas</span>
        </div>
      )}
      {isPlaying && (
        <div className="mt-2 rounded-lg bg-black/20 px-3 py-1.5 text-center text-xs text-slate-400 sm:hidden">
          📱 Chapdagi joystick — yurish · <b className="text-emerald-300">⚽</b> top/zarba · <b className="text-sky-300">👟</b> pas · <b className="text-yellow-300">⚡</b> sprint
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

      {isPlaying && isMobile && (
        <TouchControls
          onInput={(dx, dy, sprint) =>
            getSocket().emit("player:input", { code, dx, dy, sprint })
          }
          onSpace={() => getSocket().emit("player:space", { code })}
          onPass={() => getSocket().emit("player:pass", { code })}
          stamina={stamina}
        />
      )}
    </main>
  );
}
