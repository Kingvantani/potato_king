import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Game } from "./game/Game";
import { HUD } from "./ui/HUD";
import { MobileControls } from "./ui/MobileControls";
import { ExitScreen, GameOver, MainMenu, PauseMenu, UpgradeScreen } from "./ui/Screens";
import { cn } from "./utils/cn";

function GameUI({ game }: { game: Game }) {
  const s = useSyncExternalStore(game.subscribe, game.getSnapshot);
  const playing = s.screen === "playing";
  return (
    <>
      {playing && <HUD game={game} s={s} />}
      {playing && game.isTouch && <MobileControls game={game} s={s} />}

      {s.screen === "cinematic" && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[8vh] bg-black" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[8vh] bg-black" />
          <button onClick={() => game.skipCinematic()} className="hud-chip absolute left-3 top-[10vh] z-30 cursor-pointer px-4 py-2 text-sm font-bold text-amber-100 hover:brightness-125">
            رد کردن ⏭
          </button>
          {s.caption && (
            <div key={s.caption} className="animate-rise pointer-events-none absolute inset-x-4 top-[20vh] text-center text-lg font-black text-white drop-shadow-[0_3px_4px_rgba(0,0,0,0.9)] sm:text-2xl">
              {s.caption}
            </div>
          )}
          {s.title && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#1a0522]/45">
              <h1 className="title-text animate-pop px-4 text-center text-6xl leading-tight sm:text-8xl">سلطان میوه‌ها</h1>
              <p className="animate-rise mt-6 text-xl font-black text-white drop-shadow-lg sm:text-3xl" style={{ animationDelay: "0.4s" }}>
                از سلطان محافظت کن!
              </p>
            </div>
          )}
        </>
      )}

      {s.banner && (playing || s.screen === "paused") && (
        <div key={s.banner.key} className="animate-pop pointer-events-none absolute inset-x-0 top-[30%] text-center">
          <div className="title-text px-4 text-3xl sm:text-5xl">{s.banner.title}</div>
          <div className="mt-3 text-base font-black text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)] sm:text-xl">{s.banner.sub}</div>
        </div>
      )}

      {s.subtitle && s.settings.subtitles && s.screen !== "menu" && s.screen !== "paused" && s.screen !== "gameover" && s.screen !== "exit" && (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-3 z-30 flex justify-center",
            s.screen === "cinematic" ? "bottom-[10vh]" : playing ? (game.isTouch ? "bottom-[15.5rem] landscape:bottom-2 landscape:px-52" : "bottom-28") : "top-1",
          )}
        >
          <div key={s.subtitle} className="animate-pop flex max-w-xl items-center gap-2 rounded-2xl border-2 border-amber-300 bg-[#3a0b14]/90 px-3 py-2 shadow-xl sm:px-5">
            <span className="text-2xl sm:text-3xl">🍅</span>
            <div>
              <div className="text-[10px] font-bold text-amber-300 sm:text-xs">سلطان گوجه</div>
              <div className="text-sm font-black text-white sm:text-lg">«{s.subtitle}»</div>
            </div>
          </div>
        </div>
      )}

      {s.screen === "menu" && <MainMenu game={game} s={s} />}
      {s.screen === "paused" && <PauseMenu game={game} s={s} />}
      {s.screen === "upgrade" && <UpgradeScreen game={game} s={s} />}
      {s.screen === "gameover" && <GameOver game={game} s={s} />}
      {s.screen === "exit" && <ExitScreen game={game} />}
    </>
  );
}

export default function App() {
  const container = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let instance: Game | null = null;
    // let the loading screen paint before building the 3D world
    const timer = window.setTimeout(() => {
      try {
        instance = new Game(container.current!);
        setGame(instance);
      } catch (e) {
        console.error(e);
        setFailed(true);
      }
    }, 60);
    return () => {
      window.clearTimeout(timer);
      instance?.dispose();
      setGame(null);
    };
  }, []);

  return (
    <div dir="rtl" lang="fa" className="fixed inset-0 overflow-hidden font-sans">
      <div ref={container} className="absolute inset-0" />
      {game && <GameUI game={game} />}
      {!game && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-amber-100">
          <div className="animate-bounce text-6xl">🍅</div>
          <div className="text-xl font-black">{failed ? "مرورگر شما از گرافیک سه‌بعدی پشتیبانی نمی‌کند" : "در حال آماده‌سازی قلمرو میوه‌ها…"}</div>
        </div>
      )}
    </div>
  );
}
