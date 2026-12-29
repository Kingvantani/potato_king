import { useCallback, useEffect, useRef, useState } from "react";
import { AD_SECONDS, getLastAdError, loadRewardAd, type AdCreative, type RewardAd } from "../game/ads";
import { fa } from "../game/fa";
import { cn } from "../utils/cn";

export type AdStatus = "idle" | "loading" | "playing";

export interface RewardAdController {
  status: AdStatus;
  /** True while a native Cordova rewarded video is playing (no DOM overlay/countdown). */
  native: boolean;
  creative: AdCreative | null;
  /** Seconds left until the reward unlocks. */
  left: number;
  ready: boolean;
  notice: string | null;
  start: () => void;
  close: () => void;
  claim: () => void;
  openCta: () => void;
}

const EMPTY_CREATIVE: AdCreative = { title: "", description: "", logo: "", image: "", ctaText: "" };

const NATIVE_DISPATCH = {
  setTitle() {},
  setDescription() {},
  setLogo() {},
  setBannerImageUrl() {},
  setCallToActionText() {},
};

const NOT_AVAILABLE = "در حال حاضر تبلیغی برای نمایش موجود نیست؛ به منوی باخت برگشتی.";
const SHOW_FAILED = "نمایش تبلیغ ممکن نشد؛ به منوی باخت برگشتی.";
const CLOSED_EARLY = "برای ادامه باید تبلیغ را تا پایان ببینی؛ به منوی باخت برگشتی.";
const CLOSED_WITHOUT_CLAIM = "جایزه دریافت نشد؛ به منوی باخت برگشتی.";
const CANCELLED = "ادامه با تبلیغ لغو شد؛ به منوی باخت برگشتی.";

/**
 * Drives the "continue with ad" flow: request an ad, keep it on screen for
 * `AD_SECONDS`, then let the player claim the revival. Any failure or early
 * close simply returns to the defeat menu without a reward.
 */
export function useRewardAd(onRewarded: () => void): RewardAdController {
  const [status, setStatus] = useState<AdStatus>("idle");
  const [creative, setCreative] = useState<AdCreative | null>(null);
  const [left, setLeft] = useState(AD_SECONDS);
  const [notice, setNotice] = useState<string | null>(null);
  const [adId, setAdId] = useState<string | null>(null);
  const [native, setNative] = useState(false);
  const adRef = useRef<RewardAd | null>(null);
  const requestRef = useRef(0);
  const statusRef = useRef<AdStatus>("idle");
  const leftRef = useRef(AD_SECONDS);
  const rewardedRef = useRef(onRewarded);
  rewardedRef.current = onRewarded;
  statusRef.current = status;
  leftRef.current = left;

  const dropAd = useCallback(() => {
    adRef.current?.destroy();
    adRef.current = null;
    setAdId(null);
    setNative(false);
  }, []);

  const start = useCallback(async () => {
    const token = ++requestRef.current;
    setCreative(null);
    setNative(false);
    setNotice(null);
    setStatus("loading");
    let ad: RewardAd | null = null;
    try {
      ad = await loadRewardAd();
    } catch {
      ad = null;
    }
    if (token !== requestRef.current) {
      ad?.destroy();
      return;
    }
    if (!ad) {
      setStatus("idle");
      const reason = getLastAdError();
      setNotice(reason ? `${NOT_AVAILABLE} (${reason})` : NOT_AVAILABLE);
      return;
    }
    adRef.current = ad;
    setLeft(AD_SECONDS);
    setNative(Boolean(ad.native));
    setAdId(ad.id);
    setStatus("playing");
  }, []);

  const close = useCallback(() => {
    const current = statusRef.current;
    const wasReady = leftRef.current <= 0;
    requestRef.current += 1;
    dropAd();
    setCreative(null);
    setStatus("idle");
    setNotice(current === "loading" ? CANCELLED : wasReady ? CLOSED_WITHOUT_CLAIM : CLOSED_EARLY);
  }, [dropAd]);

  const claim = useCallback(() => {
    if (statusRef.current !== "playing" || leftRef.current > 0) return;
    requestRef.current += 1;
    dropAd();
    setCreative(null);
    setStatus("idle");
    setNotice(null);
    rewardedRef.current();
  }, [dropAd]);

  const openCta = useCallback(() => {
    adRef.current?.click();
  }, []);

  // Show the ad only once the overlay is mounted on screen (this reports the impression).
  useEffect(() => {
    if (status !== "playing" || !adId) return;
    const ad = adRef.current;
    if (!ad || ad.id !== adId) return;
    const fail = (message: string) => {
      console.warn("Tapsell ad show failed:", message);
      if (adRef.current !== ad) return;
      adRef.current = null;
      ad.destroy();
      setAdId(null);
      setCreative(null);
      setNative(false);
      setStatus("idle");
      setNotice(SHOW_FAILED);
    };
    if (ad.native) {
      // Native Cordova rewarded video: the plugin plays it full-screen and
      // tells us whether the player earned the reward when it is closed.
      ad.show(NATIVE_DISPATCH, {
        onFail: fail,
        onClosed: (rewarded) => {
          if (adRef.current !== ad) return;
          adRef.current = null;
          ad.destroy();
          setAdId(null);
          setNative(false);
          setCreative(null);
          setStatus("idle");
          if (rewarded) {
            setNotice(null);
            rewardedRef.current();
          } else {
            setNotice(CLOSED_EARLY);
          }
        },
      });
      return;
    }
    const update = (patch: Partial<AdCreative>) => setCreative((c) => ({ ...(c ?? EMPTY_CREATIVE), ...patch }));
    setCreative(EMPTY_CREATIVE);
    ad.show(
      {
        setTitle: (title) => update({ title }),
        setDescription: (description) => update({ description }),
        setLogo: (logo) => update({ logo }),
        setBannerImageUrl: (image) => update({ image }),
        setCallToActionText: (ctaText) => update({ ctaText }),
      },
      { onFail: fail },
    );
  }, [status, adId]);

  // One-second countdown while the (web overlay) ad is on screen.
  useEffect(() => {
    if (status !== "playing" || native || left <= 0) return;
    const timer = window.setTimeout(() => setLeft((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [status, native, left]);

  // Release the loaded creative if the defeat screen goes away.
  useEffect(
    () => () => {
      requestRef.current += 1;
      adRef.current?.destroy();
      adRef.current = null;
    },
    [],
  );

  return {
    status,
    native,
    creative,
    left,
    ready: status === "playing" && !native && left <= 0,
    notice,
    start: () => void start(),
    close,
    claim,
    openCta,
  };
}

export function RewardAdOverlay({ ad }: { ad: RewardAdController }) {
  const { status, native, creative, left, ready, close, claim, openCta } = ad;

  useEffect(() => {
    // Native Cordova videos handle their own back button / close dialog.
    if (status === "idle" || native) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, native, close]);

  if (status === "idle") return null;

  if (status === "playing" && native) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95" role="dialog" aria-modal="true" aria-label="پخش تبلیغ">
        <div className="text-center text-amber-100">
          <div className="animate-bounce text-5xl">📺</div>
          <div className="mt-3 text-base font-black">در حال پخش تبلیغ…</div>
          <div className="mt-1 text-xs font-medium text-fuchsia-200/80">برای ادامه بازی، تبلیغ را تا پایان تماشا کن</div>
        </div>
      </div>
    );
  }

  if (status === "loading") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="آماده‌سازی تبلیغ">
        <div className="panel animate-pop w-full max-w-xs p-6 text-center">
          <div className="animate-bounce text-5xl">📺</div>
          <div className="mt-3 text-base font-black text-amber-100">در حال آماده‌سازی تبلیغ…</div>
          <div className="mt-1 text-xs text-fuchsia-200/80">چند لحظه صبر کن</div>
          <button className="btn mt-4 !text-sm" onClick={close}>
            لغو
          </button>
        </div>
      </div>
    );
  }

  const progress = Math.max(0, Math.min(100, ((AD_SECONDS - left) / AD_SECONDS) * 100));
  const cta = creative?.ctaText?.trim() || "اطلاعات بیشتر";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="تبلیغ">
      <div className="animate-pop flex max-h-[96vh] w-full max-w-sm flex-col overflow-hidden rounded-3xl border-2 border-amber-300/80 bg-[#200a2d] text-right shadow-[0_24px_60px_rgba(0,0,0,0.6)] sm:max-w-md">
        {/* header */}
        <div className="flex items-center justify-between gap-2 border-b border-amber-300/25 bg-black/40 px-3 py-2">
          <span className="rounded-lg bg-amber-300 px-2 py-0.5 text-[11px] font-black text-amber-950">📣 تبلیغ</span>
          <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-black", ready ? "bg-lime-400/20 text-lime-300" : "bg-black/50 text-amber-100")}>
            {ready ? "✓ آماده دریافت جایزه" : `⏳ ${fa(left)} ثانیه`}
          </span>
          <button
            onClick={close}
            aria-label="بستن تبلیغ بدون دریافت جایزه"
            className="cursor-pointer rounded-full border border-fuchsia-300/50 bg-black/40 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-100 transition hover:brightness-125 active:scale-95"
          >
            ✕ بستن
          </button>
        </div>

        {/* creative */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-fuchsia-900/70 via-[#321048] to-black/70">
            {creative?.image ? (
              <img src={creative.image} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            ) : creative ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-amber-100/80">
                <div className="text-4xl">📺</div>
                <div className="text-xs font-bold">تبلیغات تپسل</div>
              </div>
            ) : (
              <div className="flex h-full w-full animate-pulse flex-col items-center justify-center gap-2 text-amber-100/70">
                <div className="text-3xl">📺</div>
                <div className="text-xs font-bold">در حال دریافت تبلیغ…</div>
              </div>
            )}
          </div>
          <div className="px-4 py-3">
            <div className="flex items-start gap-2.5">
              {creative?.logo && <img src={creative.logo} alt="" referrerPolicy="no-referrer" className="h-11 w-11 shrink-0 rounded-xl border border-white/15 bg-black/30 object-cover" />}
              <div className="min-w-0 flex-1">
                <div className="truncate text-base font-black text-amber-50">{creative?.title || "در حال بارگذاری…"}</div>
                <p className="mt-1 line-clamp-3 text-xs leading-5 text-fuchsia-100/90">{creative?.description ?? ""}</p>
              </div>
            </div>
            {creative && (
              <button
                onClick={openCta}
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-1.5 text-sm font-black text-amber-950 shadow-[0_3px_0_#8a4500] transition hover:brightness-110 active:translate-y-0.5 active:shadow-none"
              >
                {cta}
                <span aria-hidden>↗</span>
              </button>
            )}
          </div>
        </div>

        {/* reward */}
        <div className="border-t border-amber-300/25 bg-black/35 px-4 py-3">
          {ready ? (
            <>
              <div className="mb-2 text-center text-xs font-black text-lime-300">✅ تبلیغ کامل دیده شد! جایزه‌ات آماده است.</div>
              <button className="btn btn-gold !text-base" onClick={claim}>
                🎁 دریافت جایزه و ادامه بازی
              </button>
              <div className="mt-1.5 text-center text-[10px] font-medium text-amber-100/75">پیاز و سلطان دوباره زنده می‌شوند و از همین موج ادامه می‌دهی</div>
            </>
          ) : (
            <>
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/60">
                <div className="h-full rounded-full bg-gradient-to-l from-amber-300 to-fuchsia-400 transition-[width] duration-300" style={{ width: `${progress}%` }} />
              </div>
              <div className="mt-1.5 text-center text-[11px] font-bold text-amber-100">برای ادامهٔ بازی، تبلیغ را تا پایان تماشا کن</div>
              <button className="btn mt-2 !text-sm" disabled>
                🎁 دریافت جایزه و ادامه بازی ({fa(left)})
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
