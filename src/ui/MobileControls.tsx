import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Game, Snapshot } from "../game/Game";
import { fa } from "../game/fa";
import { cn } from "../utils/cn";

const RADIUS = 52;

function Joystick({ game }: { game: Game }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const center = useRef<{ x: number; y: number; id: number } | null>(null);

  const move = (e: PointerEvent) => {
    const c = center.current;
    if (!c || c.id !== e.pointerId) return;
    let x = e.clientX - c.x;
    let y = e.clientY - c.y;
    const len = Math.hypot(x, y);
    if (len > RADIUS) {
      x *= RADIUS / len;
      y *= RADIUS / len;
    }
    setKnob({ x, y });
    game.input.joystick.x = x / RADIUS;
    game.input.joystick.y = y / RADIUS;
  };
  const end = (e: PointerEvent) => {
    if (center.current?.id !== e.pointerId) return;
    center.current = null;
    setKnob({ x: 0, y: 0 });
    game.input.joystick.x = game.input.joystick.y = 0;
  };

  return (
    <div
      aria-label="دسته‌ی حرکت"
      className="pointer-events-auto absolute bottom-6 left-4 flex h-36 w-36 touch-none items-center justify-center rounded-full border-4 border-white/50 bg-black/30"
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        center.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId };
        e.currentTarget.setPointerCapture(e.pointerId);
        game.input.usingMouse = false;
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <div className="h-16 w-16 rounded-full border-4 border-amber-200 bg-gradient-to-b from-fuchsia-400 to-purple-700 shadow-lg" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

function TouchButton({ onDown, onUp, className, cooldown = 0, children }: { onDown: () => void; onUp?: () => void; className: string; cooldown?: number; children: ReactNode }) {
  const [pressed, setPressed] = useState(false);
  const release = () => {
    setPressed(false);
    onUp?.();
  };
  return (
    <button
      className={cn("pointer-events-auto absolute flex touch-none flex-col items-center justify-center overflow-hidden rounded-full border-[3px] border-white/70 font-black text-white shadow-lg", className, pressed && "scale-90 brightness-125")}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setPressed(true);
        onDown();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {cooldown > 0 && <span className="absolute inset-x-0 bottom-0 bg-black/55" style={{ height: `${cooldown * 100}%` }} />}
      <span className="relative flex flex-col items-center leading-tight">{children}</span>
    </button>
  );
}

export function MobileControls({ game, s }: { game: Game; s: Snapshot }) {
  const input = game.input;
  const touch = () => (input.usingMouse = false);
  return (
    <div dir="ltr" className="pointer-events-none absolute inset-0">
      <Joystick game={game} />
      <div className="absolute bottom-4 right-3 h-52 w-56">
        <TouchButton
          className="bottom-1 right-1 h-24 w-24 bg-red-600/85 text-sm"
          onDown={() => {
            touch();
            input.startAttack();
          }}
          onUp={() => (input.attackHeld = false)}
        >
          <span className="text-3xl">⚔️</span>حمله
        </TouchButton>
        <TouchButton
          className="bottom-1 right-28 h-[4.5rem] w-[4.5rem] bg-sky-600/85 text-xs"
          onDown={() => {
            touch();
            input.blockHeld = true;
          }}
          onUp={() => (input.blockHeld = false)}
        >
          <span className="text-2xl">🛡️</span>دفاع
        </TouchButton>
        <TouchButton className="bottom-[6.75rem] right-1 h-[4.5rem] w-[4.5rem] bg-emerald-600/85 text-xs" cooldown={s.cooldowns.roll} onDown={() => input.press("dodge")}>
          <span className="text-2xl">🤸</span>جاخالی
        </TouchButton>
        <TouchButton
          className={cn("bottom-[5.5rem] right-[5.25rem] h-[4.5rem] w-[4.5rem] text-[11px]", s.energy >= 100 ? "animate-pulse bg-fuchsia-500" : "bg-purple-900/80")}
          cooldown={1 - s.energy / 100}
          onDown={() => input.press("special")}
        >
          <span className="text-2xl">🧅</span>
          {s.energy >= 100 ? "قدرت ویژه" : `${fa(Math.floor(s.energy))}٪`}
        </TouchButton>
        <TouchButton className="bottom-3 right-[12rem] h-14 w-14 bg-orange-600/85 text-[9px]" cooldown={s.cooldowns.heavy} onDown={() => input.press("heavy")}>
          <span className="text-lg">🗡️</span>سنگین
        </TouchButton>
        <TouchButton className="bottom-[10rem] right-[4.5rem] h-14 w-14 bg-cyan-700/85 text-[9px]" cooldown={s.cooldowns.spin} onDown={() => input.press("spin")}>
          <span className="text-lg">🌪️</span>گردباد
        </TouchButton>
      </div>
    </div>
  );
}
