"use client";

import { useRef, useState } from "react";
import { STAMINA_MAX } from "@shared/constants";

// Telefon uchun ekran boshqaruvi: chapda joystick (harakat), o'ngda tugmalar
// (⚽ zarba/olish, 👟 pas, ⚡ sprint toggle — stamina halqasi bilan).
export default function TouchControls({
  onInput,
  onSpace,
  onPass,
  stamina = STAMINA_MAX,
}: {
  onInput: (dx: number, dy: number, sprint: boolean) => void;
  onSpace: () => void;
  onPass: () => void;
  stamina?: number;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const active = useRef(false);
  const vec = useRef({ dx: 0, dy: 0 });
  const [sprint, setSprint] = useState(false);
  const sprintRef = useRef(false);
  const [ripples, setRipples] = useState<
    { id: number; x: number; y: number; source: "pass" | "space" }[]
  >([]);
  const rippleId = useRef(0);

  const emit = (dx: number, dy: number) => {
    if (dx !== vec.current.dx || dy !== vec.current.dy) {
      vec.current = { dx, dy };
      onInput(dx, dy, sprintRef.current);
    }
  };

  const handle = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const r = pad.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const max = r.width / 2;
    let ox = clientX - cx;
    let oy = clientY - cy;
    const mag = Math.hypot(ox, oy);
    if (mag > max) {
      ox = (ox / mag) * max;
      oy = (oy / mag) * max;
    }
    setKnob({ x: ox, y: oy });
    const nx = ox / max;
    const ny = oy / max;
    const dx = Math.abs(nx) > 0.32 ? Math.sign(nx) : 0;
    const dy = Math.abs(ny) > 0.32 ? Math.sign(ny) : 0;
    emit(dx, dy);
  };

  const start = (e: React.PointerEvent) => {
    active.current = true;
    setDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    handle(e.clientX, e.clientY);
  };
  const move = (e: React.PointerEvent) => {
    if (active.current) handle(e.clientX, e.clientY);
  };
  const end = () => {
    active.current = false;
    setDragging(false);
    setKnob({ x: 0, y: 0 });
    emit(0, 0);
  };

  // Sprint — bosib turganda yuguradi (klaviatura Shift kabi). Qo'yib yuborilsa to'xtaydi.
  // Pointer capture: barmoq tugma chetidan siljisa ham "qo'yib yuborish" to'g'ri ushlanadi.
  const startSprint = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    if (sprintRef.current) return;
    sprintRef.current = true;
    setSprint(true);
    onInput(vec.current.dx, vec.current.dy, true);
  };
  const stopSprint = () => {
    if (!sprintRef.current) return;
    sprintRef.current = false;
    setSprint(false);
    onInput(vec.current.dx, vec.current.dy, false);
  };

  const spawnRipple = (
    e: React.PointerEvent<HTMLButtonElement>,
    source: "pass" | "space"
  ) => {
    const r = e.currentTarget.getBoundingClientRect();
    const id = rippleId.current++;
    setRipples((prev) => [
      ...prev,
      { id, x: e.clientX - r.left, y: e.clientY - r.top, source },
    ]);
    setTimeout(() => setRipples((prev) => prev.filter((rp) => rp.id !== id)), 500);
  };

  const staminaPct = Math.max(0, Math.min(100, stamina));
  const staminaColor =
    staminaPct > 55 ? "#34d399" : staminaPct > 25 ? "#f59e0b" : "#ef4444";
  const R = 22; // stamina halqa radiusi
  const circumference = 2 * Math.PI * R;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between p-3"
      style={{
        paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
        paddingLeft: "max(0.75rem, env(safe-area-inset-left))",
        paddingRight: "max(0.75rem, env(safe-area-inset-right))",
      }}
    >
      {/* Joystick */}
      <div
        ref={padRef}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className={`pointer-events-auto relative h-32 w-32 touch-none rounded-full border bg-white/5 backdrop-blur transition-colors ${
          dragging ? "border-emerald-400/50" : "border-white/15"
        }`}
        style={{ touchAction: "none" }}
      >
        {/* Xira yo'nalish belgilari */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
          viewBox="0 0 100 100"
        >
          <line x1="50" y1="8" x2="50" y2="22" stroke="white" strokeWidth="3" strokeLinecap="round" />
          <line x1="50" y1="92" x2="50" y2="78" stroke="white" strokeWidth="3" strokeLinecap="round" />
          <line x1="8" y1="50" x2="22" y2="50" stroke="white" strokeWidth="3" strokeLinecap="round" />
          <line x1="92" y1="50" x2="78" y2="50" stroke="white" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <div
          className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-emerald-500/80 shadow-lg transition-[box-shadow]"
          style={{
            transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
            boxShadow: dragging ? "0 0 0 6px rgba(52,211,153,0.25)" : undefined,
          }}
        />
      </div>

      {/* Tugmalar */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <button
          onPointerDown={startSprint}
          onPointerUp={stopSprint}
          onPointerCancel={stopSprint}
          className={`relative flex h-12 w-12 touch-none select-none items-center justify-center rounded-full text-xl shadow-lg ${
            sprint ? "bg-yellow-400 text-black" : "bg-white/10 text-white"
          }`}
        >
          {/* Stamina halqasi */}
          <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 56 56">
            <circle cx="28" cy="28" r={R} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
            <circle
              cx="28"
              cy="28"
              r={R}
              fill="none"
              stroke={staminaColor}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - staminaPct / 100)}
              style={{ transition: "stroke-dashoffset 200ms linear, stroke 200ms linear" }}
            />
          </svg>
          <span className="relative">⚡</span>
        </button>
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            spawnRipple(e, "pass");
            onPass();
          }}
          className="relative h-14 w-14 overflow-hidden rounded-full bg-sky-500 text-2xl text-white shadow-lg active:scale-95"
        >
          👟
          {ripples
            .filter((rp) => rp.source === "pass")
            .map((rp) => (
              <span
                key={rp.id}
                className="animate-ripple pointer-events-none absolute h-4 w-4 rounded-full bg-white"
                style={{ left: rp.x - 8, top: rp.y - 8 }}
              />
            ))}
        </button>
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            spawnRipple(e, "space");
            onSpace();
          }}
          className="relative h-20 w-20 overflow-hidden rounded-full bg-emerald-500 text-3xl font-bold text-black shadow-xl active:scale-95"
        >
          ⚽
          {ripples
            .filter((rp) => rp.source === "space")
            .map((rp) => (
              <span
                key={rp.id}
                className="animate-ripple pointer-events-none absolute h-5 w-5 rounded-full bg-white"
                style={{ left: rp.x - 10, top: rp.y - 10 }}
              />
            ))}
        </button>
      </div>
    </div>
  );
}
