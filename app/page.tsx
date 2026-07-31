"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { getSocket } from "@/lib/socket";

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState("");

  const createGame = () => {
    setCreating(true);
    setErr("");
    const socket = getSocket();
    socket.emit("host:create", ({ code }) => {
      router.push(`/host/${code}`);
    });
    setTimeout(() => setCreating(false), 4000);
  };

  const joinGame = (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    const c = code.trim().toUpperCase();
    if (c.length < 4) return setErr("Kodni to'liq kiriting");
    router.push(`/play/${c}`);
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-8 p-6">
      <header className="text-center">
        <h1 className="text-5xl font-black tracking-tight">
          Football<span className="text-emerald-400">.ai</span>
        </h1>
        <p className="mt-2 text-slate-400">
          Prompt bilan o'ynaladigan futbol. O'quvchilar kod bilan qo'shiladi,
          2 jamoaga bo'linadi va AI buyruqlari bilan o'ynaydi.
        </p>
      </header>

      <div className="grid w-full gap-5 sm:grid-cols-2">
        {/* Ustoz */}
        <div className="rounded-2xl border border-white/10 bg-[#111a2e] p-6">
          <h2 className="text-lg font-semibold">👨‍🏫 Ustoz</h2>
          <p className="mt-1 text-sm text-slate-400">
            Yangi o'yin yarating va kodni o'quvchilarga bering.
          </p>
          <button
            onClick={createGame}
            disabled={creating}
            className="mt-4 w-full rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
          >
            {creating ? "Yaratilmoqda…" : "O'yin yaratish"}
          </button>
        </div>

        {/* O'quvchi */}
        <div className="rounded-2xl border border-white/10 bg-[#111a2e] p-6">
          <h2 className="text-lg font-semibold">🧑‍🎓 O'quvchi</h2>
          <p className="mt-1 text-sm text-slate-400">
            Ustoz bergan kodni kiriting.
          </p>
          <form onSubmit={joinGame} className="mt-4 space-y-3">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="KOD (masalan ABCD)"
              maxLength={4}
              autoFocus
              className="w-full rounded-xl bg-black/40 px-3 py-3 text-center font-mono text-2xl tracking-[0.4em] outline-none ring-1 ring-white/10 focus:ring-emerald-400"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-white/10 px-4 py-3 font-semibold hover:bg-white/20"
            >
              Qo'shilish
            </button>
          </form>
        </div>
      </div>

      {err && <p className="text-sm text-red-400">{err}</p>}
    </main>
  );
}
