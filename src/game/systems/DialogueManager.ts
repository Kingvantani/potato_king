import data from "../dialogue.json";
import type { AudioManager } from "./AudioManager";

export type DialogueId = keyof typeof data;
export type Emotion = "neutral" | "happy" | "proud" | "laugh" | "scared" | "angry" | "shock" | "pain" | "sad";

interface Line {
  text: string;
  emotion: string;
  priority: number;
  cooldown: number;
  speaker?: "king" | "narrator";
}

const LINES = data as Record<DialogueId, Line>;
const FUNNY: DialogueId[] = ["funny1", "funny2", "funny3"];

/** Persian dialogue: one line at a time, priority based, with cooldowns to avoid spam. */
export class DialogueManager {
  private current: { id: DialogueId; line: Line; time: number; duration: number } | null = null;
  private lastSaid = new Map<DialogueId, number>();
  private clock = 0;
  private silentSince = 0;
  private funnyTimer = 16;
  private funnyIndex = 0;
  private audio: AudioManager;
  onSubtitle: (text: string | null) => void = () => {};
  onLineStart: (emotion: Emotion) => void = () => {};

  constructor(audio: AudioManager) {
    this.audio = audio;
  }

  get speaking() {
    return this.current !== null;
  }

  get emotion(): Emotion | null {
    return (this.current?.line.emotion as Emotion) ?? null;
  }

  say(id: DialogueId, force = false): boolean {
    const line = LINES[id];
    const last = this.lastSaid.get(id);
    if (!force) {
      if (last !== undefined && this.clock - last < line.cooldown) return false;
      if (this.current) {
        // Only clearly more important events may interrupt the current line.
        if (line.priority < this.current.line.priority + 20) return false;
      } else if (line.priority < 60 && this.clock - this.silentSince < 2.5) return false;
    }
    this.audio.stopVoice();
    this.lastSaid.set(id, this.clock);
    const duration = this.audio.voiceDuration(id) + 0.35;
    this.current = { id, line, time: 0, duration };
    this.audio.playVoice(id, () => {});
    const emotion = line.emotion as Emotion;
    if (emotion === "scared" || emotion === "shock") this.audio.sfx("fear");
    else if (emotion === "angry" || emotion === "pain") this.audio.sfx("anger");
    else if (emotion === "happy") this.audio.sfx("cheer");
    this.onSubtitle(line.text);
    this.onLineStart(emotion);
    return true;
  }

  /** Mouth openness 0..1. Follows the audio; falls back to a syllable flap if audio is missing. */
  mouth(): number {
    if (!this.current) return 0;
    const level = this.audio.voiceLevel();
    if (level > 0.02) return level;
    const spoken = this.current.time < this.current.duration - 0.45;
    return spoken && this.audio.voiceDuration(this.current.id) === 2.6 ? Math.abs(Math.sin(this.current.time * 14)) * 0.7 : 0;
  }

  update(dt: number, idleChatter: boolean) {
    this.clock += dt;
    if (this.current) {
      this.current.time += dt;
      if (this.current.time >= this.current.duration) {
        this.current = null;
        this.silentSince = this.clock;
        this.onSubtitle(null);
      }
    } else if (idleChatter) {
      this.funnyTimer -= dt;
      if (this.funnyTimer <= 0) {
        this.funnyTimer = 18 + Math.random() * 14;
        this.say(FUNNY[this.funnyIndex++ % FUNNY.length]);
      }
    }
  }

  reset() {
    this.audio.stopVoice();
    this.current = null;
    this.lastSaid.clear();
    this.funnyTimer = 16;
    this.silentSince = this.clock - 10;
    this.onSubtitle(null);
  }
}
