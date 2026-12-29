import type { Settings } from "../settings";

/** Voice files are replaceable: drop a new mp3 with the same name into src/assets/voice. */
const voiceFiles = import.meta.glob("../../assets/voice/*.mp3", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export type SfxName =
  | "swing" | "hit" | "crit" | "heavy" | "block" | "parry" | "dodge" | "blast" | "spin" | "hurt"
  | "kingHurt" | "coin" | "die" | "horn" | "drums" | "shout" | "fear" | "cheer" | "anger" | "click"
  | "crown" | "fanfare" | "arrow" | "slam" | "lose";

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicGain!: GainNode;
  private sfxGain!: GainNode;
  private voiceGain!: GainNode;
  private analyser!: AnalyserNode;
  private samples = new Uint8Array(256);
  private buffers = new Map<string, AudioBuffer>();
  private noise!: AudioBuffer;
  private voiceSource: AudioBufferSourceNode | null = null;
  private musicTimer = 0;
  private nextNote = 0;
  private step = 0;
  private lastPlayed = new Map<string, number>();
  intensity: "calm" | "battle" = "calm";
  private settings: Settings;

  constructor(settings: Settings) {
    this.settings = settings;
  }

  /** Must be called from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(ctx.destination);
      this.musicGain = ctx.createGain();
      this.sfxGain = ctx.createGain();
      this.voiceGain = ctx.createGain();
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.musicGain.connect(this.master);
      this.sfxGain.connect(this.master);
      this.analyser.connect(this.voiceGain);
      this.voiceGain.connect(this.master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.applySettings(this.settings);
      void this.loadVoices();
      this.nextNote = ctx.currentTime + 0.1;
      this.musicTimer = window.setInterval(() => this.scheduleMusic(), 60);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private async loadVoices() {
    await Promise.all(
      Object.entries(voiceFiles).map(async ([path, url]) => {
        const id = path.split("/").pop()!.replace(".mp3", "");
        try {
          const data = await (await fetch(url)).arrayBuffer();
          this.buffers.set(id, await this.ctx!.decodeAudioData(data));
        } catch (e) {
          console.warn("voice load failed", id, e);
        }
      }),
    );
  }

  applySettings(s: Settings) {
    this.settings = s;
    if (!this.ctx) return;
    this.musicGain.gain.value = s.music * 0.5;
    this.sfxGain.gain.value = s.sfx;
    this.voiceGain.gain.value = s.voice * 1.25;
  }

  voiceDuration(id: string): number {
    return this.buffers.get(id)?.duration ?? 2.6;
  }

  hasVoice(id: string): boolean {
    return this.buffers.has(id);
  }

  playVoice(id: string, onEnd: () => void): boolean {
    const buf = this.buffers.get(id);
    if (!this.ctx || !buf) return false;
    this.stopVoice();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.analyser);
    src.onended = () => {
      if (this.voiceSource === src) {
        this.voiceSource = null;
        this.duck(false);
        onEnd();
      }
    };
    this.voiceSource = src;
    this.duck(true);
    src.start();
    return true;
  }

  stopVoice() {
    const s = this.voiceSource;
    this.voiceSource = null;
    if (s) {
      s.onended = null;
      try { s.stop(); } catch { /* already stopped */ }
      this.duck(false);
    }
  }

  private duck(on: boolean) {
    if (!this.ctx) return;
    this.musicGain.gain.setTargetAtTime(this.settings.music * (on ? 0.18 : 0.5), this.ctx.currentTime, 0.15);
  }

  /** Current loudness of the voice line, 0..1, used for lip sync. */
  voiceLevel(): number {
    if (!this.voiceSource) return 0;
    this.analyser.getByteTimeDomainData(this.samples);
    let sum = 0;
    for (let i = 0; i < this.samples.length; i++) {
      const v = (this.samples[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 4.2);
  }

  pauseAll(paused: boolean) {
    if (!this.ctx) return;
    if (paused) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, to?: number, delay = 0, dest?: AudioNode, at?: number) {
    const ctx = this.ctx!;
    const t = (at ?? ctx.currentTime) + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private hiss(dur: number, vol: number, freq: number, type: BiquadFilterType, to?: number, delay = 0, dest?: AudioNode, at?: number) {
    const ctx = this.ctx!;
    const t = (at ?? ctx.currentTime) + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest ?? this.sfxGain);
    s.start(t, Math.random() * 0.3);
    s.stop(t + dur);
  }

  sfx(name: SfxName) {
    if (!this.ctx) return;
    const now = performance.now();
    if (now - (this.lastPlayed.get(name) ?? 0) < 45) return;
    this.lastPlayed.set(name, now);
    switch (name) {
      case "swing": this.hiss(0.18, 0.35, 900, "bandpass", 3200); break;
      case "hit": this.hiss(0.1, 0.6, 1200, "lowpass"); this.tone(180, 0.14, "square", 0.18, 60); break;
      case "crit": this.hiss(0.16, 0.7, 2400, "lowpass"); this.tone(660, 0.2, "triangle", 0.3, 1320); this.tone(150, 0.2, "square", 0.2, 50); break;
      case "heavy": this.hiss(0.35, 0.8, 600, "lowpass"); this.tone(110, 0.4, "sine", 0.7, 35); break;
      case "block": this.tone(520, 0.16, "square", 0.14); this.tone(787, 0.22, "triangle", 0.2); this.hiss(0.08, 0.3, 4000, "highpass"); break;
      case "parry": this.tone(1240, 0.45, "triangle", 0.35); this.tone(1870, 0.5, "sine", 0.2); this.hiss(0.1, 0.4, 5000, "highpass"); break;
      case "dodge": this.hiss(0.25, 0.3, 500, "bandpass", 1800); break;
      case "blast": this.hiss(0.9, 1, 3000, "lowpass", 80); this.tone(140, 0.9, "sine", 0.9, 30); this.tone(300, 0.5, "sawtooth", 0.2, 900); break;
      case "spin": for (let i = 0; i < 4; i++) this.hiss(0.14, 0.35, 1200, "bandpass", 3000, i * 0.13); break;
      case "hurt": this.tone(420, 0.22, "sawtooth", 0.2, 170); this.hiss(0.1, 0.3, 900, "lowpass"); break;
      case "kingHurt": this.tone(700, 0.35, "sawtooth", 0.18, 220); this.tone(90, 0.3, "sine", 0.5, 40); break;
      case "coin": this.tone(988, 0.08, "square", 0.08); this.tone(1319, 0.22, "square", 0.08, undefined, 0.07); break;
      case "die": this.tone(300, 0.3, "triangle", 0.25, 70); this.hiss(0.25, 0.25, 800, "lowpass", 100); break;
      case "horn": [196, 247, 294].forEach((f, i) => this.tone(f, 1.3, "sawtooth", 0.09, f * 1.02, i * 0.04)); break;
      case "drums": for (let i = 0; i < 8; i++) { this.tone(95, 0.22, "sine", 0.3 + i * 0.05, 40, i * 0.24); this.hiss(0.08, 0.15 + i * 0.03, 500, "lowpass", undefined, i * 0.24); } break;
      case "shout": for (let i = 0; i < 7; i++) this.tone(130 + Math.random() * 110, 0.5 + Math.random() * 0.4, "sawtooth", 0.035, 90 + Math.random() * 60, Math.random() * 0.6); break;
      case "fear": for (let i = 0; i < 6; i++) this.tone(900 - i * 40, 0.09, "sine", 0.09, 1200 - i * 60, i * 0.08); break;
      case "cheer": [523, 659, 784].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.14, undefined, i * 0.07)); break;
      case "anger": this.tone(110, 0.45, "sawtooth", 0.13, 80); this.tone(117, 0.45, "sawtooth", 0.13, 84); break;
      case "click": this.tone(700, 0.07, "triangle", 0.2, 900); break;
      case "crown": [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.7, "sine", 0.14, undefined, i * 0.11)); break;
      case "fanfare": [392, 392, 523, 659, 784].forEach((f, i) => { this.tone(f, i === 4 ? 1.1 : 0.2, "sawtooth", 0.09, undefined, i * 0.17); this.tone(f / 2, i === 4 ? 1.1 : 0.2, "square", 0.04, undefined, i * 0.17); }); break;
      case "arrow": this.hiss(0.2, 0.25, 3000, "bandpass", 900); break;
      case "slam": this.hiss(0.6, 0.9, 500, "lowpass", 60); this.tone(80, 0.6, "sine", 0.9, 28); break;
      case "lose": [392, 370, 349, 262].forEach((f, i) => this.tone(f, i === 3 ? 1.4 : 0.4, "sawtooth", 0.1, f * 0.96, i * 0.42)); break;
    }
  }

  /** Small procedural medieval tune; adds war drums during battle. */
  private scheduleMusic() {
    const ctx = this.ctx!;
    if (ctx.state !== "running") return;
    const battle = this.intensity === "battle";
    const beat = battle ? 0.2 : 0.3;
    if (this.nextNote < ctx.currentTime - 0.5) this.nextNote = ctx.currentTime + 0.05;
    const melody = [62, 0, 65, 67, 69, 0, 67, 65, 64, 0, 60, 62, 64, 65, 62, 0, 69, 0, 72, 74, 72, 69, 67, 0, 65, 67, 69, 65, 64, 61, 62, 0];
    const bass = [38, 41, 36, 38, 41, 43, 45, 38];
    const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    while (this.nextNote < ctx.currentTime + 0.25) {
      const i = this.step % melody.length;
      const t = this.nextNote;
      if (melody[i]) this.tone(hz(melody[i]), beat * 1.6, "triangle", 0.16, undefined, 0, this.musicGain, t);
      if (i % 4 === 0) {
        const b = bass[(i / 4) % bass.length];
        this.tone(hz(b), beat * 3.6, "sine", 0.3, undefined, 0, this.musicGain, t);
        this.tone(hz(b + 19), beat * 3, "sine", 0.06, undefined, 0, this.musicGain, t);
      }
      if (battle) {
        if (i % 2 === 0) this.tone(90, 0.18, "sine", i % 8 === 0 ? 0.55 : 0.3, 42, 0, this.musicGain, t);
        if (i % 4 === 2) this.hiss(0.09, 0.2, 2500, "highpass", undefined, 0, this.musicGain, t);
      }
      this.step++;
      this.nextNote += beat;
    }
  }

  dispose() {
    window.clearInterval(this.musicTimer);
    this.stopVoice();
    void this.ctx?.close();
    this.ctx = null;
  }
}
