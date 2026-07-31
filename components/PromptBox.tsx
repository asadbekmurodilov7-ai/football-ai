"use client";

import { useState } from "react";

const QUICK: { label: string; text: string }[] = [
  { label: "⬅️ Chap", text: "chapga yur" },
  { label: "➡️ O'ng", text: "o'ngga yur" },
  { label: "⬆️ Tepa", text: "tepaga yur" },
  { label: "⬇️ Past", text: "pastga yur" },
  { label: "🥅 Hujum", text: "darvoza tomon" },
  { label: "⚽ Zarba", text: "gol ur" },
];

export default function PromptBox({
  onSend,
  lastResult,
  disabled,
}: {
  onSend: (text: string) => void;
  lastResult?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);

  const send = (value: string) => {
    const v = value.trim();
    if (!v || disabled) return;
    onSend(v);
    setText("");
  };

  // Mobil'da yuqori-o'ngda, kompyuterda past-o'ngda (pastdagi joystickka xalaqit bermaydi)
  const wrap = "fixed right-3 top-20 sm:top-auto sm:bottom-4 sm:right-4 z-40";

  if (!open) {
    return (
      <div className={wrap}>
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-1.5 rounded-full bg-[#0f1830]/95 px-3.5 py-2 text-sm font-semibold text-emerald-300 shadow-xl ring-1 ring-white/10 backdrop-blur"
        >
          💬 Buyruq / AI
        </button>
      </div>
    );
  }

  return (
    <div className={`${wrap} w-[min(92vw,380px)] rounded-2xl border border-white/10 bg-[#0f1830]/95 p-3 shadow-2xl backdrop-blur`}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Buyruq / AI
        </span>
        <button
          onClick={() => setOpen(false)}
          className="rounded-md px-2 py-0.5 text-sm text-slate-400 hover:bg-white/10"
        >
          ✕
        </button>
      </div>

      <div className="mb-2 flex flex-wrap gap-1.5">
        {QUICK.map((q) => (
          <button
            key={q.label}
            onClick={() => send(q.text)}
            disabled={disabled}
            className="rounded-lg bg-white/5 px-2.5 py-1 text-xs hover:bg-white/15 disabled:opacity-40"
          >
            {q.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
        className="flex gap-2"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled}
          placeholder="Buyruq yozing: '7-raqamga uzat'…"
          className="min-w-0 flex-1 rounded-xl bg-black/40 px-3 py-2.5 text-sm outline-none ring-1 ring-white/10 focus:ring-emerald-400 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled}
          className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
        >
          Yubor
        </button>
      </form>

      {lastResult && (
        <div className="mt-2 rounded-lg bg-black/30 px-3 py-1.5 text-xs text-slate-300">
          {lastResult}
        </div>
      )}
    </div>
  );
}
