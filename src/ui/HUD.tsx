import type { Game, Snapshot } from "../game/Game";
import { fa } from "../game/fa";
import { cn } from "../utils/cn";

function Bar({ label, icon, value, max, color }: { label: string; icon: string; value: number; max: number; color: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="hud-chip w-36 px-2.5 py-1.5 sm:w-60 sm:px-3 sm:py-2">
      <div className="mb-1 flex items-center justify-between gap-1 text-[11px] font-bold text-amber-50 sm:text-sm">
        <span className="whitespace-nowrap">
          {icon} {label}
        </span>
        <span>{fa(value)}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-black/50 sm:h-3.5">
        <div className={cn("h-full rounded-full transition-[width] duration-200", color, pct < 30 && "animate-pulse")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="hud-chip min-w-16 px-2 py-1 text-center sm:min-w-24 sm:px-3">
      <div className="whitespace-nowrap text-[10px] font-medium text-fuchsia-200 sm:text-xs">{label}</div>
      <div className="text-base font-black text-amber-300 sm:text-xl">{value}</div>
    </div>
  );
}

function Ability({
  hotkey,
  name,
  icon,
  cooldown,
  ready,
  fill,
  status,
  onPress,
}: {
  hotkey: string;
  name: string;
  icon: string;
  cooldown: number;
  ready?: boolean;
  fill?: number;
  status?: string;
  onPress: () => void;
}) {
  return (
    <div
      role="button"
      aria-label={`${name} (${hotkey})`}
      title={`${hotkey} — ${name}`}
      onPointerDown={(e) => {
        e.preventDefault();
        onPress();
      }}
      className={cn(
        "hud-chip pointer-events-auto relative w-24 cursor-pointer select-none overflow-hidden px-1 py-1.5 text-center transition hover:brightness-125 active:scale-95",
        ready && "animate-pulse !border-fuchsia-300 !bg-fuchsia-700/90",
      )}
    >
      {fill !== undefined && <div className="absolute inset-x-0 bottom-0 bg-fuchsia-500/50" style={{ height: `${fill}%` }} />}
      {cooldown > 0 && <div className="absolute inset-x-0 bottom-0 bg-black/60" style={{ height: `${cooldown * 100}%` }} />}
      <div className="relative">
        <div className="text-xl leading-none">{icon}</div>
        <div className="mt-1 text-[11px] font-bold text-amber-50">{name}</div>
        <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] font-bold text-amber-300">
          <kbd dir="ltr" className="inline-block min-w-5 rounded-md border border-amber-200/80 bg-black/55 px-1.5 py-px font-sans text-[10px] font-black leading-4 text-amber-100 shadow-[0_1px_0_rgba(0,0,0,0.6)]">
            {hotkey}
          </kbd>
          {status && <span className="whitespace-nowrap">{status}</span>}
        </div>
      </div>
    </div>
  );
}

export function HUD({ game, s }: { game: Game; s: Snapshot }) {
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 sm:p-4" style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
        <Bar label="سلامتی پیاز" icon="🧅" value={s.hp} max={s.maxHp} color="bg-gradient-to-l from-lime-300 to-emerald-500" />
        <div className="hidden gap-2 md:flex">
          <Stat label="موج فعلی" value={fa(s.wave)} />
          <Stat label="تعداد دشمنان" value={fa(s.enemies)} />
          <Stat label="سکه‌ها" value={fa(s.coins)} />
        </div>
        <Bar label="سلامتی سلطان" icon="👑" value={s.kingHp} max={s.kingMaxHp} color="bg-gradient-to-l from-amber-300 to-red-500" />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-16 flex justify-center gap-1.5 md:hidden" style={{ marginTop: "env(safe-area-inset-top)" }}>
        <Stat label="موج فعلی" value={fa(s.wave)} />
        <Stat label="تعداد دشمنان" value={fa(s.enemies)} />
        <Stat label="سکه‌ها" value={fa(s.coins)} />
      </div>

      <button
        onClick={() => game.pause()}
        aria-label="توقف بازی"
        className="hud-chip absolute left-2 top-32 z-10 flex h-11 w-11 cursor-pointer items-center justify-center text-xl text-amber-200 md:left-4 md:top-24"
      >
        ❚❚
      </button>

      {s.boss && (
        <div className="pointer-events-none absolute inset-x-0 top-32 mx-auto w-[min(26rem,66vw)] text-center md:top-24">
          <div className="text-sm font-black text-amber-200 drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]">رئیس مرحله: {s.boss.name}</div>
          <div className="mt-1 h-4 overflow-hidden rounded-full border-2 border-amber-300 bg-black/60">
            <div className="h-full bg-gradient-to-l from-orange-400 to-red-600" style={{ width: `${(Math.max(0, s.boss.hp) / s.boss.max) * 100}%` }} />
          </div>
        </div>
      )}

      {s.markers.map((m, i) => (
        <div
          key={i}
          className={cn("pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-black drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]", m.boss ? "text-4xl text-amber-400" : "text-2xl text-red-500")}
          style={{ left: `${Math.max(4, Math.min(96, m.x))}%`, top: `${Math.max(22, Math.min(92, m.y))}%` }}
        >
          <div style={{ transform: `rotate(${m.angle}rad)` }}>➤</div>
        </div>
      ))}

      {!game.isTouch && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-2">
          <Ability icon="🗡️" name="ضربه سنگین" hotkey="Q" cooldown={s.cooldowns.heavy} onPress={() => game.input.press("heavy")} />
          <Ability icon="🌪️" name="حمله ویژه" hotkey="R" cooldown={s.cooldowns.spin} onPress={() => game.input.press("spin")} />
          <Ability
            icon="🧅"
            name="موج انفجاری"
            hotkey="E"
            status={s.energy >= 100 ? "آماده!" : `${fa(Math.floor(s.energy))}٪`}
            cooldown={0}
            fill={s.energy}
            ready={s.energy >= 100}
            onPress={() => game.input.press("special")}
          />
          <Ability icon="🤸" name="جاخالی" hotkey="Space" cooldown={s.cooldowns.roll} onPress={() => game.input.press("dodge")} />
        </div>
      )}

      {s.hint && (
        <div key={s.hint} className="animate-rise pointer-events-none absolute inset-x-3 top-44 mx-auto w-fit max-w-md rounded-xl bg-black/65 px-4 py-2 text-center text-xs font-bold text-white sm:text-sm md:top-auto md:bottom-44 short:!top-20 short:!bottom-auto">
          💡 {s.hint}
        </div>
      )}
    </>
  );
}
