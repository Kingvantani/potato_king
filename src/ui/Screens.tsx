import { useState, type ReactNode } from "react";
import { REPAIR_COST, REROLL_COST, type Game, type Snapshot } from "../game/Game";
import type { Quality } from "../game/settings";
import { fa } from "../game/fa";
import { cn } from "../utils/cn";
import { RewardAdOverlay, useRewardAd } from "./RewardAd";

const QUALITY_OPTIONS: { id: Quality; label: string }[] = [
  { id: "low", label: "پایین" },
  { id: "medium", label: "متوسط" },
  { id: "high", label: "بالا" },
];

function Overlay({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("absolute inset-0 z-20 flex overflow-y-auto bg-[#1a0522]/55 p-3 backdrop-blur-[2px]", className)}>
      <div className="m-auto flex w-full justify-center">{children}</div>
    </div>
  );
}

function SettingsPanel({ game, s, onClose }: { game: Game; s: Snapshot; onClose: () => void }) {
  const st = s.settings;
  const slider = (label: string, key: "music" | "sfx" | "voice") => (
    <label className="block">
      <div className="mb-1 flex justify-between text-sm font-bold text-amber-100">
        <span>{label}</span>
        <span>{fa(Math.round(st[key] * 100))}٪</span>
      </div>
      <input type="range" min={0} max={1} step={0.05} value={st[key]} onChange={(e) => game.updateSettings({ [key]: Number(e.target.value) })} />
    </label>
  );
  const toggle = (label: string, value: boolean, onClick: () => void, on = "روشن", off = "خاموش") => (
    <div className="flex items-center justify-between gap-3 text-sm font-bold text-amber-100">
      <span>{label}</span>
      <button onClick={onClick} className={cn("min-w-24 cursor-pointer rounded-full border-2 px-3 py-1", value ? "border-amber-200 bg-amber-400 text-amber-950" : "border-fuchsia-300/60 bg-black/40 text-fuchsia-100")}>
        {value ? on : off}
      </button>
    </div>
  );
  return (
    <div className="panel animate-pop w-full max-w-md space-y-3 p-5">
      <h2 className="title-text text-center text-3xl">تنظیمات</h2>
      {slider("صدای موسیقی", "music")}
      {slider("صدای جلوه‌ها", "sfx")}
      {slider("صدای سلطان", "voice")}
      {toggle("زیرنویس", st.subtitles, () => game.updateSettings({ subtitles: !st.subtitles }))}
      {toggle("لرزش دوربین", st.shake, () => game.updateSettings({ shake: !st.shake }))}
      <div className="flex items-center justify-between gap-3 text-sm font-bold text-amber-100">
        <span>کیفیت تصویر</span>
        <div className="flex gap-1.5">
          {QUALITY_OPTIONS.map((q) => (
            <button
              key={q.id}
              onClick={() => game.updateSettings({ quality: q.id })}
              className={cn(
                "min-w-14 cursor-pointer rounded-full border-2 px-2.5 py-1 text-xs",
                st.quality === q.id ? "border-amber-200 bg-amber-400 text-amber-950" : "border-fuchsia-300/60 bg-black/40 text-fuchsia-100",
              )}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>
      <div className="text-[11px] leading-5 text-fuchsia-200/80">
        پایین: بدون سایه و سریع‌ترین • متوسط: سایه سبک • بالا: سایه کامل و جزئیات بیشتر
      </div>
      <div className="rounded-xl bg-black/30 p-3 text-xs leading-6 text-fuchsia-100">
        <div className="mb-1 text-sm font-black text-amber-300">راهنمای کنترل‌ها</div>
        {game.isTouch ? (
          <div>دسته‌ی مجازی: حرکت • دکمه‌ها: حمله (نگه‌دار برای ضربه سنگین)، دفاع، جاخالی، قدرت ویژه، ضربه سنگین و گردباد</div>
        ) : (
          <ul className="grid grid-cols-2 gap-x-3">
            <li>حرکت: W، A، S، D</li>
            <li>نشانه‌گیری: موس</li>
            <li>حمله: کلیک چپ یا J</li>
            <li>دفاع: کلیک راست</li>
            <li>جاخالی: Space</li>
            <li>موج انفجاری: E</li>
            <li>ضربه سنگین: Q</li>
            <li>حمله ویژه (گردباد): R</li>
            <li>توقف: Esc یا P</li>
          </ul>
        )}
      </div>
      <button className="btn btn-gold" onClick={onClose}>
        بازگشت
      </button>
    </div>
  );
}

export function MainMenu({ game, s }: { game: Game; s: Snapshot }) {
  const [settings, setSettings] = useState(false);
  if (settings)
    return (
      <Overlay>
        <SettingsPanel game={game} s={s} onClose={() => setSettings(false)} />
      </Overlay>
    );
  return (
    <div className="absolute inset-0 z-20 flex overflow-y-auto bg-gradient-to-l from-[#1a0522]/85 via-[#1a0522]/35 to-transparent p-4">
      <div className="animate-rise mx-auto my-auto w-full max-w-sm text-center lg:mr-[7vw] lg:ml-auto">
        <div className="text-5xl short:hidden">👑🍅</div>
        <h1 className="title-text mt-1 text-5xl leading-tight sm:text-7xl short:!text-4xl">سلطان میوه‌ها</h1>
        <p className="mt-4 text-lg font-bold text-amber-50 drop-shadow-lg short:mt-2 short:text-sm">از سلطان محافظت کن!</p>
        <div className="mx-auto mt-5 max-w-64 space-y-3 short:mt-3 short:grid short:max-w-sm short:grid-cols-2 short:gap-3 short:space-y-0">
          <button className="btn btn-gold !text-xl" onClick={() => game.newGame()}>
            شروع بازی
          </button>
          <button className="btn" disabled={s.savedWave === null} onClick={() => game.continueGame()}>
            ادامه بازی
            {s.savedWave !== null && <span className="mr-2 text-sm font-medium text-amber-200">(موج {fa(s.savedWave)})</span>}
          </button>
          <button
            className="btn"
            onClick={() => {
              game.audio.unlock();
              game.audio.sfx("click");
              setSettings(true);
            }}
          >
            تنظیمات
          </button>
          <button className="btn" onClick={() => game.exit()}>
            خروج
          </button>
        </div>
        <p className="mt-4 text-xs font-medium text-fuchsia-100/90 short:mt-3">🔊 برای شنیدن صدای سلطان، صدای دستگاه را روشن کن</p>
      </div>
    </div>
  );
}

export function PauseMenu({ game, s }: { game: Game; s: Snapshot }) {
  const [settings, setSettings] = useState(false);
  return (
    <Overlay>
      {settings ? (
        <SettingsPanel game={game} s={s} onClose={() => setSettings(false)} />
      ) : (
        <div className="panel animate-pop w-full max-w-xs space-y-3 p-6 text-center">
          <h2 className="title-text mb-4 text-4xl">توقف بازی</h2>
          <button className="btn btn-gold" onClick={() => game.resume()}>
            ادامه
          </button>
          <button className="btn" onClick={() => game.restart()}>
            شروع مجدد
          </button>
          <button className="btn" onClick={() => setSettings(true)}>
            تنظیمات
          </button>
          <button className="btn" onClick={() => game.toMenu()}>
            منوی اصلی
          </button>
        </div>
      )}
    </Overlay>
  );
}

export function UpgradeScreen({ game, s }: { game: Game; s: Snapshot }) {
  return (
    <Overlay className={s.subtitle ? "!pt-20" : undefined}>
      <div className="panel animate-pop w-full max-w-3xl p-4 text-center sm:p-6">
        <h2 className="title-text text-3xl sm:text-4xl">یک ارتقا انتخاب کن</h2>
        <p className="mt-2 text-sm font-bold text-fuchsia-100">
          موج {fa(s.wave)} تمام شد • سکه‌ها: {fa(s.coins)} • سلامتی سلطان: {fa(s.kingHp)} از {fa(s.kingMaxHp)}
        </p>
        {s.upgrades.length === 0 ? (
          <div className="mt-4 rounded-2xl border-2 border-amber-300/60 bg-black/25 p-5 text-sm font-bold leading-7 text-amber-100">
            همهٔ ارتقاها کامل شده‌اند! سلطان دیگر به ارتقای جدیدی نیاز ندارد.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {s.upgrades.map((u, i) => (
              <button
                key={u.id}
                onClick={() => game.chooseUpgrade(u.id)}
                style={{ animationDelay: `${i * 0.1}s` }}
                className="animate-rise group flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-amber-300/70 bg-gradient-to-b from-fuchsia-800/80 to-purple-950/90 p-3 text-right transition hover:-translate-y-1 hover:border-amber-200 hover:brightness-125 sm:flex-col sm:p-4 sm:text-center"
              >
                <span className="text-4xl sm:text-5xl">{u.icon}</span>
                <span className="flex-1">
                  <span className="block text-base font-black text-amber-300">{u.title}</span>
                  <span className="mt-1 block text-xs leading-5 text-fuchsia-100">{u.desc}</span>
                  <span className="mt-2 inline-block rounded-full bg-black/40 px-3 py-0.5 text-[11px] text-amber-100">سطح {fa(u.level)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {s.upgrades.length === 0 && (
          <button className="btn btn-gold mt-4 !text-base" onClick={() => game.skipUpgrade()}>
            ادامه به موج بعد ⚔️
          </button>
        )}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button className="btn !text-sm" disabled={s.coins < REROLL_COST || s.upgrades.length === 0} onClick={() => game.reroll()}>
            🎲 تعویض کارت‌ها ({fa(REROLL_COST)} سکه)
          </button>
          <button className="btn !text-sm" disabled={s.coins < REPAIR_COST || s.kingHp >= s.kingMaxHp} onClick={() => game.repairKing()}>
            💗 درمان سلطان ({fa(REPAIR_COST)} سکه)
          </button>
        </div>
      </div>
    </Overlay>
  );
}

export function GameOver({ game, s }: { game: Game; s: Snapshot }) {
  const ad = useRewardAd(() => game.continueAfterAd());
  return (
    <>
      <Overlay className="!bg-[#2a0208]/65">
        <div className="panel animate-pop w-full max-w-sm p-6 text-center">
          <div className="text-6xl">🍅💧</div>
          <h2 className="title-text mt-2 text-4xl">سلطان سقوط کرد!</h2>
          <p className="mt-4 text-sm font-medium text-fuchsia-100">«نههههه! من هنوز کلی پادشاهی نکرده بودم!»</p>
          <div className="mt-4 space-y-2">
            {[
              ["تعداد موج‌های زنده‌مانده", Math.max(0, s.wave - 1)],
              ["تعداد دشمنان شکست‌خورده", s.kills],
              ["سکه‌ها", s.coins],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between rounded-xl bg-black/35 px-4 py-2 text-sm font-bold text-amber-50">
                <span>{label}</span>
                <span className="text-xl text-amber-300">{fa(value)}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 space-y-2.5">
            <button
              className="btn btn-gold"
              disabled={ad.status === "loading"}
              onClick={() => {
                game.audio.unlock();
                ad.start();
              }}
            >
              📺 ادامه با تبلیغ
            </button>
            <div className="text-[11px] font-bold leading-5 text-amber-100/85">یک تبلیغ کوتاه ببین تا پیاز و سلطان دوباره زنده شوند و از همین موج ادامه بدهی</div>
            {ad.notice && (
              <div role="status" className="rounded-xl border border-red-300/60 bg-red-950/60 px-3 py-2 text-xs font-bold leading-5 text-red-50">
                {ad.notice}
              </div>
            )}
            <button className="btn" onClick={() => game.restart()}>
              🔄 تلاش دوباره
            </button>
            <button className="btn" onClick={() => game.toMenu()}>
              بازگشت به منوی اصلی
            </button>
          </div>
        </div>
      </Overlay>
      <RewardAdOverlay ad={ad} />
    </>
  );
}

export function ExitScreen({ game }: { game: Game }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1a0522] p-4">
      <div className="panel animate-pop max-w-sm p-8 text-center">
        <div className="text-6xl">🍅👋</div>
        <h2 className="title-text mt-3 text-3xl">خدانگهدار!</h2>
        <p className="mt-4 text-sm leading-7 text-fuchsia-100">از بازی خارج شدی. می‌توانی این برگه را ببندی.</p>
        <button
          className="btn btn-gold mt-5"
          onClick={() => {
            game.audio.pauseAll(false);
            game.toMenu();
          }}
        >
          بازگشت به بازی
        </button>
      </div>
    </div>
  );
}
