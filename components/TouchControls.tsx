"use client";

import { useRef, useState } from "react";

// Telefon uchun ekran boshqaruvi: chapda joystick (harakat), o'ngda tugmalar
// (⚽ zarba/olish, 👟 pas, ⚡ sprint toggle).
export default function TouchControls({
  onInput,
  onSpace,
  onPass,
}: {
  onInput: (dx: number, dy: number, sprint: boolean) => void;
  onSpace: () => void;
  onPass: () => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef(false);
  const vec = useRef({ dx: 0, dy: 0 });
  const [sprint, setSprint] = useState(false);
  const sprintRef = useRef(false);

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
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    handle(e.clientX, e.clientY);
  };
  const move = (e: React.PointerEvent) => {
    if (active.current) handle(e.clientX, e.clientY);
  };
  const end = () => {
    active.current = false;
    setKnob({ x: 0, y: 0 });
    emit(0, 0);
  };

  const toggleSprint = () => {
    const v = !sprintRef.current;
    sprintRef.current = v;
    setSprint(v);
    // sprint holati o'zgardi — joriy harakat bilan qayta yuboramiz
    onInput(vec.current.dx, vec.current.dy, v);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between p-3 pb-4 sm:hidden">
      {/* Joystick */}
      <div
        ref={padRef}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className="pointer-events-auto relative h-32 w-32 touch-none rounded-full border border-white/15 bg-white/5 backdrop-blur"
        style={{ touchAction: "none" }}
      >
        <div
          className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-emerald-500/80 shadow-lg"
          style={{
            transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          }}
        />
      </div>

      {/* Tugmalar */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <button
          onClick={toggleSprint}
          className={`h-12 w-12 rounded-full text-xl shadow-lg ${
            sprint ? "bg-yellow-400 text-black" : "bg-white/10 text-white"
          }`}
        >
          ⚡
        </button>
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            onPass();
          }}
          className="h-14 w-14 rounded-full bg-sky-500 text-2xl text-white shadow-lg active:scale-95"
        >
          👟
        </button>
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            onSpace();
          }}
          className="h-20 w-20 rounded-full bg-emerald-500 text-3xl font-bold text-black shadow-xl active:scale-95"
        >
          ⚽
        </button>
      </div>
    </div>
  );
}
