import { TapsellSdk, type DeviceOs, type InitOptions, type Platform } from "tapsell-sdk-js";

/**
 * Ad provider for the "continue with ad" button on the defeat screen.
 *
 * Two back-ends are supported, picked automatically at runtime:
 *
 * 1. Cordova / WebView app (the Tapsell panel app is registered as "Cordova"):
 *    if the page is wrapped with a Tapsell Cordova plugin (`TapsellPlus` from
 *    `tapsell-plus-cordova-plugin`, or `tapsell` from the official
 *    `tapsell-v3-cordova-plugin`) the plugin is called directly. It shows a
 *    real full-screen rewarded video and reports whether the player watched
 *    it to the end. Only `completed && rewarded` grants the revive.
 *
 * 2. Plain web / PWA (no Cordova plugin present): Tapsell's Web SDK
 *    (`tapsell-sdk-js`) only serves native banner creatives, so the creative
 *    is rendered in our own full-screen overlay (see `src/ui/RewardAd.tsx`):
 *    the player must keep it open for `AD_SECONDS` seconds before the reward
 *    unlocks. NOTE: an app registered in Tapsell as "Cordova" is normally
 *    rejected on this web endpoint (403 "Your app is not acceptable!"), in
 *    which case the button simply reports that no ad is available and the
 *    player stays on the defeat menu.
 *
 * Values below come from the Tapsell panel. They can be overridden at build
 * time with Vite env vars: VITE_TAPSSELL_APP_KEY, VITE_TAPSSELL_ZONE_ID,
 * VITE_TAPSSELL_PACKAGE, VITE_TAPSSELL_PLATFORM ("WEB" or "NATIVE").
 * NOTE: the Android package name in the Cordova `config.xml` widget id must
 * match the package registered in Tapsell; for the web fallback
 * `appPackageName` must match the identifier registered there too.
 */
const env = import.meta.env;

const CONFIG = {
  appKey: String(env.VITE_TAPSSELL_APP_KEY || "brmdosebtgpptaphnadtklmqpopesqhqeptbrhfnlfegihasigacechjcgisnsatebgihn"),
  zoneId: String(env.VITE_TAPSSELL_ZONE_ID || "6b33cfdd4008d92cd0c2a27f"),
  appPackageName: String(env.VITE_TAPSSELL_PACKAGE || "com.goge.com"),
  appVersionCode: "1",
  appVersionName: "1.0.0",
  platform: (env.VITE_TAPSSELL_PLATFORM === "NATIVE" ? "NATIVE" : "WEB") as Platform,
};

/** How long the player must keep the ad on screen before the reward unlocks. */
export const AD_SECONDS = 10;

const REQUEST_TIMEOUT_MS = 15000;

export interface AdCreative {
  title: string;
  description: string;
  logo: string;
  image: string;
  ctaText: string;
}

export interface AdDispatch {
  setTitle(title: string): void;
  setDescription(description: string): void;
  setLogo(url: string): void;
  setBannerImageUrl(url: string): void;
  setCallToActionText(text: string): void;
}

export interface AdShowHandlers {
  /** The ad could not be shown; the player must stay on the defeat menu. */
  onFail(message: string): void;
  /** The ad is on screen (used to report the impression). */
  onImpression?(): void;
  /** Native (Cordova) ads only: the player watched the rewarded video to the end. */
  onRewarded?(): void;
  /** Native (Cordova) ads only: the ad was closed; `rewarded` tells if the reward was earned. */
  onClosed?(rewarded: boolean): void;
}

/** A loaded ad, ready to be displayed. */
export interface RewardAd {
  id: string;
  /** Native ads are full-screen video shown by the Cordova plugin itself (no DOM overlay/countdown). */
  native?: boolean;
  /** Must be called while the ad is actually on screen (it reports the impression). */
  show(dispatch: AdDispatch, handlers: AdShowHandlers): void;
  /** Must be called from a real user click (opens the advertiser landing page). */
  click(): void;
  destroy(): void;
}

/* ------------------------------------------------------------------ */
/* Cordova plugins (Tapsell panel app registered on the Cordova tab)   */
/* ------------------------------------------------------------------ */

interface CordovaAdResult {
  action?: string;
  zoneId?: string;
  adId?: string;
  error?: string;
  message?: string;
  completed?: boolean;
  rewarded?: boolean;
  [key: string]: unknown;
}

/** Official `tapsell-v3-cordova-plugin` (global `tapsell`). */
interface TapsellV3Global {
  initialize(appKey: string): void;
  requestAd(zoneId: string, cached: boolean, callback: (result: CordovaAdResult) => void): void;
  showAd(
    adId: string,
    disableBack: boolean,
    immersiveMode: boolean,
    rotationMode: number | string,
    showDialog: boolean,
    callback?: (result: CordovaAdResult) => void,
  ): void;
  setRewardCallback(callback: (result: CordovaAdResult) => void): void;
}

/** Community `tapsell-plus-cordova-plugin` (global `TapsellPlus`). */
interface TapsellPlusGlobal {
  initialize(appKey: string): void;
  requestRewardedVideo(zoneId: string): void;
  showRewardedVideo(responseId: string): void;
}

declare global {
  interface Window {
    tapsell?: TapsellV3Global;
    TapsellPlus?: TapsellPlusGlobal;
    cordova?: unknown;
  }
}

let plusInit: Promise<void> | null = null;
let v3Initialized = false;
let lastAdError: string | null = null;

/** Last failure reason (shown on the defeat screen while the ad setup is being tested). */
export function getLastAdError(): string | null {
  return lastAdError;
}

/** `cordova.fireDocumentEvent` puts the payload on the event itself; CustomEvent puts it on `detail`. */
function cordovaEventData(event: Event): CordovaAdResult {
  const raw = event as unknown as Record<string, unknown>;
  const detail = raw.detail;
  if (detail && typeof detail === "object") return detail as CordovaAdResult;
  return raw as unknown as CordovaAdResult;
}

/** Initialise TapsellPlus once and wait (briefly) for the plugin's init callback. */
function ensurePlusInitialized(plus: TapsellPlusGlobal): Promise<void> {
  if (!plusInit) {
    plusInit = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        document.removeEventListener("onInitializeSuccess", done);
        document.removeEventListener("onInitializeFailed", done);
        resolve();
      };
      const timer = window.setTimeout(done, 3000);
      document.addEventListener("onInitializeSuccess", done);
      document.addEventListener("onInitializeFailed", done);
      try {
        plus.initialize(CONFIG.appKey);
      } catch {
        done();
      }
    });
  }
  return plusInit;
}

function ensureV3Initialized(tapsell: TapsellV3Global): void {
  if (v3Initialized) return;
  v3Initialized = true;
  try {
    tapsell.initialize(CONFIG.appKey);
  } catch {
    v3Initialized = false;
  }
}

/** `TapsellPlus` — request the rewarded video in advance (resolves with its responseId). */
async function requestPlusAd(plus: TapsellPlusGlobal): Promise<RewardAd> {
  await ensurePlusInitialized(plus);
  return new Promise<RewardAd>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      document.removeEventListener("response", onResponse as EventListener);
      document.removeEventListener("error", onError as EventListener);
      fn();
    };
    const onResponse = (event: Event) => {
      const data = cordovaEventData(event);
      const responseId = String(data.responseId ?? data.adId ?? "");
      if (!responseId) return;
      finish(() => resolve(makePlusAd(plus, responseId)));
    };
    const onError = (event: Event) => {
      const data = cordovaEventData(event);
      finish(() => reject(new Error(String(data.message ?? data.error ?? "No rewarded ad available"))));
    };
    const timer = window.setTimeout(() => finish(() => reject(new Error("Tapsell ad request timed out"))), REQUEST_TIMEOUT_MS);
    document.addEventListener("response", onResponse as EventListener);
    document.addEventListener("error", onError as EventListener);
    plus.requestRewardedVideo(CONFIG.zoneId);
  });
}

function makePlusAd(plus: TapsellPlusGlobal, responseId: string): RewardAd {
  let rewarded = false;
  let handlers: AdShowHandlers | null = null;
  let shown = false;

  const onOpened = () => handlers?.onImpression?.();
  const onRewarded = () => {
    rewarded = true;
    handlers?.onRewarded?.();
  };
  const onClosed = () => {
    const h = handlers;
    detach();
    h?.onClosed?.(rewarded);
  };
  const onError = (event: Event) => {
    const data = cordovaEventData(event);
    const h = handlers;
    detach();
    h?.onFail(String(data.message ?? data.error ?? "Ad failed to show."));
  };
  function detach() {
    document.removeEventListener("onOpened", onOpened);
    document.removeEventListener("onRewarded", onRewarded);
    document.removeEventListener("onClosed", onClosed);
    document.removeEventListener("onError", onError as EventListener);
  }

  return {
    id: `plus:${responseId}`,
    native: true,
    show(_dispatch, h) {
      if (shown) return;
      shown = true;
      handlers = h;
      document.addEventListener("onOpened", onOpened);
      document.addEventListener("onRewarded", onRewarded);
      document.addEventListener("onClosed", onClosed);
      document.addEventListener("onError", onError as EventListener);
      try {
        plus.showRewardedVideo(responseId);
      } catch (error) {
        detach();
        h.onFail(error instanceof Error ? error.message : "Ad failed to show.");
      }
    },
    click() {},
    destroy() {
      detach();
    },
  };
}

/** `tapsell` — official v3 Cordova plugin: request first, then show when the player is ready. */
function requestV3Ad(tapsell: TapsellV3Global): Promise<RewardAd> {
  ensureV3Initialized(tapsell);
  return new Promise<RewardAd>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      fn();
    };
    const timer = window.setTimeout(() => finish(() => reject(new Error("Tapsell ad request timed out"))), REQUEST_TIMEOUT_MS);
    tapsell.requestAd(CONFIG.zoneId, false, (result) => {
      if (settled) return;
      const action = result?.action;
      if (action === "onAdAvailable" && result.adId) {
        const adId = String(result.adId);
        finish(() => resolve(makeV3Ad(tapsell, adId)));
      } else if (action === "onExpiring") {
        // The cached ad expired before it could be shown; wait for the next callback / timeout.
      } else {
        const reason = result?.error ?? (action === "onNoAdAvailable" ? "No rewarded ad available" : action) ?? "No rewarded ad available";
        finish(() => reject(new Error(String(reason))));
      }
    });
  });
}

/**
 * v3 plugin notes (v3.1.18):
 * - `showAd`'s JS wrapper drops the callback argument, so `onOpened`/`onClosed`
 *   never reach the page. The reward result is delivered through
 *   `setRewardCallback` as `{ action: "onAdShowFinished", completed, rewarded }`.
 * - `rotation_mode` is read with `args.getInt(3)` in Java, so it must be the
 *   numeric constant (3 = unlocked), not its variable name.
 */
function makeV3Ad(tapsell: TapsellV3Global, adId: string): RewardAd {
  let handlers: AdShowHandlers | null = null;
  let shown = false;
  let finished = false;
  let rewarded = false;
  let opened = false;
  let openTimer = 0;
  let resumeTimer = 0;
  let closeGraceTimer = 0;
  let closeRequested = false;

  const clearTimer = (id: number) => {
    if (id) window.clearTimeout(id);
    return 0;
  };

  const finish = (ok: boolean, failed = false) => {
    if (finished) return;
    finished = true;
    openTimer = clearTimer(openTimer);
    resumeTimer = clearTimer(resumeTimer);
    closeGraceTimer = clearTimer(closeGraceTimer);
    document.removeEventListener("pause", onPause);
    document.removeEventListener("resume", onResume);
    const h = handlers;
    handlers = null;
    if (!h) return;
    if (failed) {
      h.onFail("Ad failed to show.");
      return;
    }
    if (ok) {
      rewarded = true;
      h.onRewarded?.();
    }
    h.onClosed?.(ok);
  };

  const onPause = () => {
    opened = true;
    openTimer = clearTimer(openTimer);
  };

  const onResume = () => {
    if (finished || !shown) return;
    resumeTimer = clearTimer(resumeTimer);
    // The SDK reports onAdShowFinished around the same time the webview resumes.
    resumeTimer = window.setTimeout(() => finish(rewarded), 3000);
  };

  const onReward = (result: CordovaAdResult) => {
    if (result?.action !== "onAdShowFinished") return;
    finish(Boolean(result.completed && result.rewarded));
  };

  const onShowResult = (result: CordovaAdResult) => {
    if (result?.action === "onOpened") {
      opened = true;
      openTimer = clearTimer(openTimer);
      handlers?.onImpression?.();
    } else if (result?.action === "onClosed") {
      closeRequested = true;
      // Some plugin forks do forward this callback; give onAdShowFinished a moment to arrive first.
      closeGraceTimer = clearTimer(closeGraceTimer);
      closeGraceTimer = window.setTimeout(() => finish(rewarded), 1200);
    }
  };

  return {
    id: `v3:${adId}`,
    native: true,
    show(_dispatch, h) {
      if (shown) return;
      shown = true;
      handlers = h;
      try {
        tapsell.setRewardCallback(onReward);
        document.addEventListener("pause", onPause);
        document.addEventListener("resume", onResume);
        // If the plugin never opens the ad (bad zone, expired cache, error), do not stay stuck.
        openTimer = window.setTimeout(() => {
          if (!opened && !finished && !closeRequested) finish(false, true);
        }, 9000);
        tapsell.showAd(adId, true, true, 3, true, onShowResult);
      } catch (error) {
        finish(false, true);
      }
    },
    click() {},
    destroy() {
      finished = true;
      openTimer = clearTimer(openTimer);
      resumeTimer = clearTimer(resumeTimer);
      closeGraceTimer = clearTimer(closeGraceTimer);
      document.removeEventListener("pause", onPause);
      document.removeEventListener("resume", onResume);
      handlers = null;
    },
  };
}

/** Call once Cordova is ready (`deviceready`) so the first ad request is fast. */
export function initCordovaAds(): void {
  if (typeof window === "undefined") return;
  if (window.TapsellPlus) void ensurePlusInitialized(window.TapsellPlus);
  else if (window.tapsell) ensureV3Initialized(window.tapsell);
}

/** True when the game runs inside a Cordova wrapper with a Tapsell plugin installed. */
export function hasCordovaAds(): boolean {
  return typeof window !== "undefined" && Boolean(window.TapsellPlus || window.tapsell);
}

function deviceInfo(): { deviceOs: DeviceOs; deviceOsVersion: string } {
  const ua = navigator.userAgent || "";
  const deviceOs: DeviceOs = /android/i.test(ua) ? "android" : /iphone|ipad|ipod/i.test(ua) ? "ios" : "desktop";
  const m = ua.match(/(?:Android|OS)\s+([\d._]+)/i);
  const deviceOsVersion = m ? m[1].replace(/_/g, ".") : deviceOs === "android" ? "14" : deviceOs === "ios" ? "17" : "10";
  return { deviceOs, deviceOsVersion };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function mockEnabled(): boolean {
  try {
    return env.DEV && localStorage.getItem("fruit-king-ad-mock") === "1";
  } catch {
    return false;
  }
}

function mockAd(): RewardAd {
  const dataUri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const image = dataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a59"/><stop offset="1" stop-color="#7b2ff7"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/><circle cx="650" cy="100" r="95" fill="#ffd23f" opacity=".85"/><circle cx="110" cy="380" r="120" fill="#ffffff" opacity=".14"/><text x="400" y="235" text-anchor="middle" font-family="Tahoma,Arial" font-size="62" font-weight="bold" fill="#fff">تبلیغ نمونه</text><text x="400" y="305" text-anchor="middle" font-family="Tahoma,Arial" font-size="28" fill="#ffe9a8">پیش‌نمایش حالت آزمایشی</text></svg>`,
  );
  const logo = dataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="24" fill="#7b2ff7"/><circle cx="48" cy="52" r="26" fill="#ff5d73"/><path d="M48 26c8-12 22-10 22-10s-6 10-22 10z" fill="#4caf50"/></svg>`,
  );
  return {
    id: "mock",
    show(dispatch) {
      dispatch.setTitle("بازی‌های تازه را امتحان کن!");
      dispatch.setDescription("این یک تبلیغ آزمایشی است. برای دیدن تبلیغ واقعی تپسل، اتصال به پنل باید برقرار باشد.");
      dispatch.setLogo(logo);
      dispatch.setBannerImageUrl(image);
      dispatch.setCallToActionText("اطلاعات بیشتر");
    },
    click() {
      /* mock: no landing page */
    },
    destroy() {
      /* mock: nothing to release */
    },
  };
}

async function requestTapsellAd(): Promise<RewardAd> {
  const options: InitOptions = {
    appKey: CONFIG.appKey,
    appPackageName: CONFIG.appPackageName,
    appVersionCode: CONFIG.appVersionCode,
    appVersionName: CONFIG.appVersionName,
    ...deviceInfo(),
    platform: CONFIG.platform,
    debug: Boolean(env.DEV),
  };
  await withTimeout(TapsellSdk.init(options), 5000, "Tapsell init");
  const adId = await withTimeout(TapsellSdk.requestNativeAd(CONFIG.zoneId), REQUEST_TIMEOUT_MS, "Tapsell ad request");
  return {
    id: adId,
    show(dispatch, handlers) {
      TapsellSdk.showNativeAd(
        adId,
        {
          setTitle: dispatch.setTitle,
          setDescription: dispatch.setDescription,
          setLogo: dispatch.setLogo,
          setBannerImageUrl: dispatch.setBannerImageUrl,
          setCallToActionText: dispatch.setCallToActionText,
        },
        {
          onAdImpression() {
            handlers.onImpression?.();
          },
          onAdClicked() {},
          onAdFailed(error) {
            handlers.onFail(typeof error === "string" && error ? error : "Ad failed to show.");
          },
        },
      );
    },
    click() {
      TapsellSdk.clickNativeAd(adId);
    },
    destroy() {
      TapsellSdk.destroyNativeAd(adId);
    },
  };
}

/**
 * Asks the network for one ad. Resolves `null` when no ad can be shown
 * (network error, rejected app, empty fill, timeout, ...): the caller must
 * then leave the player on the defeat menu.
 */
export async function loadRewardAd(): Promise<RewardAd | null> {
  if (mockEnabled()) return mockAd();
  lastAdError = null;
  try {
    if (window.TapsellPlus) return await requestPlusAd(window.TapsellPlus);
    if (window.tapsell) return await requestV3Ad(window.tapsell);
    if (typeof window.cordova !== "undefined") {
      lastAdError = "پلاگین تپسل در اپلیکیشن نصب نشده است";
      console.warn("Tapsell ad unavailable:", lastAdError);
      return null;
    }
    return await requestTapsellAd();
  } catch (error) {
    lastAdError = error instanceof Error ? error.message : String(error);
    console.warn("Tapsell ad unavailable:", lastAdError);
    return null;
  }
}
