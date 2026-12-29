export type Quality = "low" | "medium" | "high";
export const QUALITIES: readonly Quality[] = ["low", "medium", "high"];

export interface Settings {
  music: number;
  sfx: number;
  voice: number;
  subtitles: boolean;
  shake: boolean;
  quality: Quality;
}

const KEY = "fruit-king-settings";

const isMobile = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

export const DEFAULT_SETTINGS: Settings = {
  music: 0.45,
  sfx: 0.7,
  voice: 1,
  subtitles: true,
  shake: true,
  quality: isMobile ? "low" : "high",
};

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    const merged: Settings = { ...DEFAULT_SETTINGS, ...raw };
    if (!QUALITIES.includes(merged.quality)) merged.quality = DEFAULT_SETTINGS.quality;
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}
