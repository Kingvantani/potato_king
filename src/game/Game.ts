import * as THREE from "three";
import { SceneManager } from "./SceneManager";
import { Cinematic } from "./Cinematic";
import { ARENA_RADIUS, Environment, GATES } from "./world/Environment";
import { King } from "./entities/King";
import { CharacterController, HEAVY_CD, ROLL_CD, SPIN_CD } from "./entities/CharacterController";
import { Enemy } from "./entities/EnemyAI";
import type { World } from "./entities/World";
import type { EnemyKind } from "./models/humans";
import { AudioManager } from "./systems/AudioManager";
import { DialogueManager } from "./systems/DialogueManager";
import { CombatSystem } from "./systems/CombatSystem";
import { Effects } from "./systems/Effects";
import { Input } from "./systems/Input";
import { WaveManager } from "./systems/WaveManager";
import { UpgradeManager, type UpgradeDef } from "./systems/UpgradeManager";
import { loadSettings, saveSettings, type Settings } from "./settings";
import { fa } from "./fa";

export type Screen = "menu" | "cinematic" | "playing" | "paused" | "upgrade" | "gameover" | "exit";

export interface Snapshot {
  screen: Screen;
  wave: number;
  hp: number;
  maxHp: number;
  kingHp: number;
  kingMaxHp: number;
  enemies: number;
  coins: number;
  kills: number;
  energy: number;
  cooldowns: { heavy: number; spin: number; roll: number };
  subtitle: string | null;
  caption: string | null;
  title: boolean;
  banner: { key: number; title: string; sub: string } | null;
  hint: string | null;
  upgrades: (UpgradeDef & { level: number })[];
  markers: { x: number; y: number; angle: number; boss: boolean }[];
  boss: { name: string; hp: number; max: number } | null;
  savedWave: number | null;
  settings: Settings;
}

interface Save {
  wave: number;
  levels: Record<string, number>;
  coins: number;
  kills: number;
  hp: number;
  kingHp: number;
}

const SAVE_KEY = "fruit-king-save";
export const REROLL_COST = 30;
export const REPAIR_COST = 50;

export class Game implements World {
  readonly input = new Input();
  readonly audio: AudioManager;
  readonly effects: Effects;
  readonly player: CharacterController;
  enemies: Enemy[] = [];
  private view: SceneManager;
  private env: Environment;
  private king: King;
  private dialogue: DialogueManager;
  private combat: CombatSystem;
  private waves = new WaveManager();
  private upgrades = new UpgradeManager();
  private settings = loadSettings();
  private cinematic: Cinematic | null = null;
  private screen: Screen = "menu";
  private coins = 0;
  private kills = 0;
  private subtitle: string | null = null;
  private caption: string | null = null;
  private title = false;
  private banner: Snapshot["banner"] = null;
  private bannerTimer = 0;
  private hintTimer = 0;
  private offers: Snapshot["upgrades"] = [];
  private clearTimer = 0;
  private defeatTimer = 0;
  private time = 0;
  private last = 0;
  private raf = 0;
  private emitTimer = 0;
  private listeners = new Set<() => void>();
  private snapshot!: Snapshot;
  private savedWave: number | null = null;
  private raycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
  private cleanup: (() => void)[] = [];
  readonly isTouch = window.matchMedia("(pointer: coarse)").matches;

  constructor(container: HTMLElement) {
    this.view = new SceneManager(container, this.settings.quality);
    this.view.shakeEnabled = this.settings.shake;
    this.env = new Environment(this.view.scene);
    this.audio = new AudioManager(this.settings);
    this.effects = new Effects(this.view.scene);
    this.dialogue = new DialogueManager(this.audio);
    this.combat = new CombatSystem(this.view.scene);
    this.king = new King(this.view.scene);
    this.player = new CharacterController(this.view.scene);
    this.player.reset(this.upgrades.stats());
    this.player.position.set(-2.6, 0, 3.8);
    this.dialogue.onSubtitle = (text) => {
      this.subtitle = text;
      this.emit();
    };
    this.input.attach(this.view.renderer.domElement);
    this.savedWave = this.readSave()?.wave ?? null;

    const onHide = () => {
      if (document.hidden && this.screen === "playing") this.pause();
    };
    document.addEventListener("visibilitychange", onHide);
    this.cleanup.push(() => document.removeEventListener("visibilitychange", onHide));

    this.emit();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    // make sure canvas text uses the Persian font
    void document.fonts?.load("900 40px Vazirmatn", "۱۲۳");
  }

  /* ---------- UI store ---------- */

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = () => this.snapshot;

  private emit() {
    if (!this.player) return;
    const boss = this.enemies.find((e) => e.kind === "boss" && e.alive);
    this.snapshot = {
      screen: this.screen,
      wave: this.waves.wave,
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.stats.maxHp,
      kingHp: Math.ceil(this.king.hp),
      kingMaxHp: this.king.maxHp,
      enemies: this.enemies.filter((e) => e.alive).length + this.waves.pending,
      coins: this.coins,
      kills: this.kills,
      energy: this.player.energy,
      cooldowns: {
        heavy: this.player.cooldowns.heavy / HEAVY_CD,
        spin: this.player.cooldowns.spin / SPIN_CD,
        roll: this.player.cooldowns.roll / ROLL_CD,
      },
      subtitle: this.subtitle,
      caption: this.caption,
      title: this.title,
      banner: this.banner,
      hint: this.currentHint(),
      upgrades: this.offers,
      markers: this.screen === "playing" ? this.markers() : [],
      boss: boss ? { name: boss.def.name, hp: boss.hp, max: boss.maxHp } : null,
      savedWave: this.savedWave,
      settings: this.settings,
    };
    this.listeners.forEach((l) => l());
  }

  private currentHint(): string | null {
    if (this.screen !== "playing" || this.hintTimer <= 0) return null;
    const step = Math.min(3, Math.floor((24 - this.hintTimer) / 6));
    const keys = [
      "حرکت با کلیدهای W، A، S، D (یا کلیدهای جهت‌دار) — نشانه‌گیری با موس",
      "کلیک چپ: حمله — نگه‌داشتن آن: ضربه سنگین — کلیک راست: دفاع با سپر",
      "Space: جاخالی — Q: ضربه سنگین — R: حمله ویژه (گردباد)",
      "E: موج انفجاری (وقتی انرژی ۱۰۰٪ شد) — P یا Esc: توقف",
    ];
    const touch = [
      "با دسته‌ی مجازی سمت چپ حرکت کن",
      "دکمه‌ی حمله را بزن — نگه‌داشتن آن: ضربه سنگین",
      "دکمه‌ی دفاع را نگه دار و با جاخالی فرار کن",
      "وقتی انرژی پر شد، قدرت ویژه را بزن!",
    ];
    return (this.isTouch ? touch : keys)[step];
  }

  private markers(): Snapshot["markers"] {
    const out: Snapshot["markers"] = [];
    const p = new THREE.Vector3();
    for (const e of this.enemies) {
      if (!e.alive || out.length >= 8) continue;
      p.copy(e.position).setY(1).project(this.view.camera);
      if (Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1) continue;
      const k = 0.9 / Math.max(Math.abs(p.x), Math.abs(p.y));
      out.push({ x: (p.x * k + 1) * 50, y: (1 - p.y * k) * 50, angle: Math.atan2(-p.y, p.x), boss: e.kind === "boss" });
    }
    return out;
  }

  /* ---------- menu actions ---------- */

  private readSave(): Save | null {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null") as Save | null;
      return s && typeof s.wave === "number" ? s : null;
    } catch {
      return null;
    }
  }

  private writeSave(save: Save | null) {
    try {
      if (save) localStorage.setItem(SAVE_KEY, JSON.stringify(save));
      else localStorage.removeItem(SAVE_KEY);
    } catch {
      /* storage unavailable */
    }
    this.savedWave = save?.wave ?? null;
  }

  private click() {
    this.audio.unlock();
    this.audio.sfx("click");
  }

  newGame() {
    this.click();
    this.clearWorld();
    this.upgrades.reset();
    this.coins = this.kills = 0;
    this.player.reset(this.upgrades.stats());
    this.king.maxHp = this.upgrades.stats().kingMaxHp;
    this.king.reset();
    this.screen = "cinematic";
    this.audio.intensity = "calm";
    this.cinematic = new Cinematic({
      view: this.view,
      king: this.king,
      player: this.player,
      dialogue: this.dialogue,
      audio: this.audio,
      effects: this.effects,
      caption: (c) => {
        this.caption = c;
        this.emit();
      },
      title: (t) => {
        this.title = t;
        this.emit();
      },
      done: () => {
        this.cinematic = null;
        this.screen = "playing";
        this.input.clearQueue();
        this.input.releaseAll();
        this.hintTimer = 24;
        this.startWave(1);
      },
    });
  }

  skipCinematic() {
    this.audio.unlock();
    this.cinematic?.finish();
  }

  continueGame() {
    const s = this.readSave();
    if (!s) return;
    this.click();
    this.restore(s);
  }

  restart() {
    this.audio.pauseAll(false);
    this.click();
    this.clearWorld();
    this.upgrades.reset();
    this.restore({ wave: 1, levels: {}, coins: 0, kills: 0, hp: 100, kingHp: 200 });
    this.hintTimer = 0;
  }

  private restore(s: Save) {
    this.clearWorld();
    this.upgrades.reset(s.levels);
    const stats = this.upgrades.stats();
    this.coins = s.coins;
    this.kills = s.kills;
    this.player.reset(stats);
    this.player.hp = Math.max(1, Math.min(stats.maxHp, s.hp));
    this.king.maxHp = stats.kingMaxHp;
    this.king.reset();
    this.king.hp = Math.max(1, Math.min(stats.kingMaxHp, s.kingHp));
    this.player.rig.root.visible = true;
    this.screen = "playing";
    this.startWave(s.wave);
  }

  toMenu() {
    this.audio.pauseAll(false);
    this.click();
    this.clearWorld();
    this.king.maxHp = 200;
    this.king.reset();
    this.upgrades.reset();
    this.player.reset(this.upgrades.stats());
    this.player.position.set(-2.6, 0, 3.8);
    this.audio.intensity = "calm";
    this.screen = "menu";
    this.savedWave = this.readSave()?.wave ?? null;
    this.emit();
  }

  exit() {
    this.click();
    this.screen = "exit";
    this.audio.pauseAll(true);
    this.emit();
    window.close();
  }

  pause() {
    if (this.screen !== "playing") return;
    this.screen = "paused";
    this.input.releaseAll();
    this.input.clearQueue();
    this.audio.pauseAll(true);
    this.emit();
  }

  resume() {
    if (this.screen !== "paused") return;
    this.screen = "playing";
    this.input.clearQueue();
    this.audio.pauseAll(false);
    this.emit();
  }

  updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings);
    this.audio.applySettings(this.settings);
    this.view.shakeEnabled = this.settings.shake;
    if (patch.quality) this.view.setQuality(patch.quality);
    this.emit();
  }

  chooseUpgrade(id: string) {
    if (this.screen !== "upgrade" || this.offers.length === 0) return;
    this.click();
    this.upgrades.take(id);
    const stats = this.upgrades.stats();
    this.player.stats = stats;
    if (id === "hp") this.player.hp = stats.maxHp;
    if (id === "king") {
      this.king.maxHp = stats.kingMaxHp;
      this.king.hp = Math.min(this.king.maxHp, this.king.hp + 80);
    }
    this.continueToNextWave();
  }

  /** Used when every upgrade is already maxed and there is no card to pick. */
  skipUpgrade() {
    if (this.screen !== "upgrade" || this.offers.length > 0) return;
    this.click();
    this.continueToNextWave();
  }

  private continueToNextWave() {
    this.screen = "playing";
    this.offers = [];
    this.input.releaseAll();
    this.input.clearQueue();
    this.startWave(this.waves.wave + 1);
  }

  reroll() {
    if (this.screen !== "upgrade" || this.coins < REROLL_COST || this.offers.length === 0) return;
    const next = this.upgrades.roll();
    if (next.length === 0) return;
    this.coins -= REROLL_COST;
    this.audio.sfx("coin");
    this.offers = next;
    this.emit();
  }

  repairKing() {
    if (this.screen !== "upgrade" || this.coins < REPAIR_COST || this.king.hp >= this.king.maxHp) return;
    this.coins -= REPAIR_COST;
    this.king.hp = Math.min(this.king.maxHp, this.king.hp + 60);
    this.audio.sfx("crown");
    this.emit();
  }

  /* ---------- flow ---------- */

  private clearWorld() {
    this.cinematic = null;
    this.caption = null;
    this.title = false;
    this.banner = null;
    this.offers = [];
    this.clearTimer = this.defeatTimer = 0;
    this.waves.stop();
    this.waves.wave = 0;
    this.enemies.forEach((e) => {
      this.view.scene.remove(e.rig.root);
      e.dispose();
    });
    this.enemies = [];
    this.combat.clear();
    this.effects.clear();
    this.dialogue.reset();
    this.input.releaseAll();
    this.input.clearQueue();
  }

  private showBanner(title: string, sub: string) {
    this.banner = { key: (this.banner?.key ?? 0) + 1, title, sub };
    this.bannerTimer = 2.6;
  }

  private startWave(n: number) {
    this.writeSave({ wave: n, levels: this.upgrades.levels, coins: this.coins, kills: this.kills, hp: this.player.hp, kingHp: this.king.hp });
    this.waves.start(n);
    this.audio.intensity = "battle";
    this.audio.sfx("horn");
    this.showBanner(`موج ${fa(n)}`, this.waves.isBossWave ? "رئیس مرحله در راه است!" : "آدم‌ها دارند می‌آیند!");
    this.emit();
  }

  private spawn(kind: EnemyKind, at: THREE.Vector3) {
    const e = new Enemy(kind, at, this.waves.hpScale, this.waves.damageScale);
    this.enemies.push(e);
    this.view.scene.add(e.rig.root);
    this.effects.burst(at.clone().setY(0.3), ["#d9c9a3", "#ffffff"], 10, 3, 0.14);
    if (kind === "boss") {
      this.showBanner(`رئیس مرحله: ${e.def.name}`, "مراقب ملاقه و ساطورش باش!");
      this.dialogue.say("boss", true);
      this.audio.sfx("drums");
      this.view.shake(0.6);
    }
  }

  summon(kind: EnemyKind, at: THREE.Vector3) {
    if (this.enemies.filter((e) => e.alive).length < 20) this.spawn(kind, at);
  }

  shoot(from: THREE.Vector3, target: THREE.Vector3, damage: number) {
    this.combat.shoot(from, target, damage);
  }

  get obstacles() {
    return this.env.obstacles;
  }

  shake(amount: number) {
    this.view.shake(amount);
  }

  onEnemyKilled(e: Enemy) {
    this.kills++;
    this.coins += e.def.coins;
    const at = e.position.clone().setY(1.2);
    this.effects.burst(at, ["#ffd23f", "#ffb703", "#fff3b0"], e.kind === "boss" ? 80 : 10, e.kind === "boss" ? 10 : 5, 0.13);
    this.effects.text(at.setY(3.2), `+${fa(e.def.coins)} سکه`, "#ffd23f", 0.75);
    this.audio.sfx("die");
    this.audio.sfx("coin");
    this.player.energy = Math.min(100, this.player.energy + 7);
    this.player.heal(this.player.stats.lifesteal);
    if (e.kind === "boss") {
      this.view.shake(0.8);
      this.dialogue.say("kill", true);
    } else if (Math.random() < 0.4) this.dialogue.say("kill");
  }

  damagePlayer(amount: number, from: THREE.Vector3, attacker: Enemy | null) {
    const p = this.player;
    if (p.dead || p.invulnerable || this.defeatTimer > 0 || this.screen !== "playing") return;
    if (p.blocking) {
      const a = Math.atan2(from.x - p.position.x, from.z - p.position.z) - p.facing;
      if (Math.cos(a) > 0.1) {
        const at = p.position.clone().setY(2.4);
        if (p.blockTime < 0.24) {
          this.audio.sfx("parry");
          this.effects.text(at, "دفاع بی‌نقص!", "#8fe8ff", 1.2);
          this.effects.burst(at.setY(1.2), ["#ffffff", "#8fe8ff"], 20, 7, 0.1);
          attacker?.stun(1.6);
          p.energy = Math.min(100, p.energy + 15);
          return;
        }
        amount *= 1 - p.stats.shield;
        this.audio.sfx("block");
        this.effects.burst(p.position.clone().setY(1.2), ["#ffd86b", "#ffffff"], 10, 5, 0.08);
      }
    }
    amount = Math.max(1, Math.round(amount));
    p.takeHit(amount, from);
    this.effects.text(p.position.clone().setY(2.4), fa(amount), "#ff6b6b", 0.9);
    this.audio.sfx("hurt");
    this.view.shake(0.2);
    if (p.dead) this.defeat();
    else if (p.hp < p.stats.maxHp * 0.3) this.dialogue.say("lowHealth");
  }

  damageKing(amount: number) {
    if (this.defeatTimer > 0 || this.screen !== "playing") return;
    amount = Math.round(amount);
    this.king.hp = Math.max(0, this.king.hp - amount);
    this.king.hit();
    this.effects.text(new THREE.Vector3(0, 4.3, 0.5), `سلطان ${fa(amount)}-`, "#ff5470", 1.1);
    this.effects.burst(new THREE.Vector3(0, 2.2, 0.8), ["#ff2e4a", "#ff8a5c"], 10, 4, 0.11);
    this.audio.sfx("kingHurt");
    this.view.shake(0.25);
    if (this.king.hp <= 0) this.defeat();
    else this.dialogue.say("kingHit");
  }

  private defeat() {
    this.defeatTimer = 3.8;
    this.waves.active = false;
    this.king.defeated = true;
    this.dialogue.say("defeat", true);
    this.audio.intensity = "calm";
    this.audio.sfx("lose");
    this.writeSave(null);
  }

  /**
   * Reward for watching a full ad on the defeat screen: revives the Onion and
   * the King, pushes the attackers back with a shockwave and resumes the very
   * same wave (same upgrades, coins and kills).
   */
  continueAfterAd() {
    if (this.screen !== "gameover") return;
    this.click();
    this.defeatTimer = 0;
    this.player.revive();
    this.king.revive();
    this.dialogue.reset();
    this.combat.clear();
    const center = new THREE.Vector3(0, 0, 0.6);
    for (const e of this.enemies) e.repel(center, 55, 2.6);
    this.waves.active = true;
    this.audio.intensity = "battle";
    this.audio.sfx("fanfare");
    this.effects.ring(new THREE.Vector3(0, 0.15, 0), 9, "#ffd23f", 0.7);
    this.effects.ring(new THREE.Vector3(0, 0.15, 0), 6, "#ffffff", 0.5);
    this.effects.burst(new THREE.Vector3(0, 1.2, 2.5), ["#ffd23f", "#ffffff", "#ff8a5c"], 70, 10, 0.16, 8);
    this.effects.text(new THREE.Vector3(0, 4.6, 2), "پیاز و سلطان دوباره زنده شدند!", "#ffd23f", 1.6);
    this.view.shake(0.5);
    this.screen = "playing";
    this.input.releaseAll();
    this.input.clearQueue();
    this.showBanner("ادامه با تبلیغ!", "از همین موج ادامه بده!");
    this.dialogue.say("waveDone", true);
    this.writeSave({ wave: this.waves.wave, levels: this.upgrades.levels, coins: this.coins, kills: this.kills, hp: this.player.hp, kingHp: this.king.hp });
    this.emit();
  }

  /* ---------- loop ---------- */

  private aimAngle(): number | null {
    if (!this.input.usingMouse) return null;
    const rect = this.view.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((this.input.mouse.x - rect.left) / rect.width) * 2 - 1, -((this.input.mouse.y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.view.camera);
    const hit = this.raycaster.ray.intersectPlane(this.aimPlane, new THREE.Vector3());
    if (!hit) return null;
    return Math.atan2(hit.x - this.player.position.x, hit.z - this.player.position.z);
  }

  private reactToThreats() {
    const alive = this.enemies.filter((e) => e.alive);
    let nearest: Enemy | null = null;
    let d = Infinity;
    for (const e of alive) {
      const dist = Math.hypot(e.position.x, e.position.z);
      if (dist < d) {
        d = dist;
        nearest = e;
      }
    }
    this.king.threat = nearest && d < 16 ? nearest.position : null;
    if (nearest && d < 11) this.dialogue.say("defendTomato");
    if (d < 5.6) this.dialogue.say("throneClose");
    else if (alive.length >= 6) this.dialogue.say("many");
    else if (d < 12) this.dialogue.say("enemyNear");
    return d < 7;
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const esc = this.input.consume("pause");
    if (esc) {
      if (this.screen === "playing") this.pause();
      else if (this.screen === "paused") this.resume();
      else if (this.screen === "cinematic") this.skipCinematic();
    }
    if (this.screen === "paused" || this.screen === "exit") {
      this.view.render();
      return;
    }
    if (this.screen !== "playing") this.input.clearQueue();
    this.time += dt;
    let danger = false;

    if (this.screen === "playing") {
      this.hintTimer -= dt;
      if (this.defeatTimer > 0) {
        this.defeatTimer -= dt;
        if (this.defeatTimer <= 0) {
          this.screen = "gameover";
          this.emit();
        }
      }
      this.player.update(dt, this, this.defeatTimer > 0 ? null : this.input, this.aimAngle());
      for (const kinds of [this.waves.update(dt, this.enemies.filter((e) => e.alive).length)]) {
        const gate = GATES[Math.floor(Math.random() * GATES.length)];
        kinds.forEach((kind, i) => {
          const a = gate + (i - (kinds.length - 1) / 2) * 0.07;
          const r = ARENA_RADIUS + 1.6 + (kind === "boss" ? 0.5 : Math.random() * 0.8);
          this.spawn(kind, new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
        });
      }
      for (const e of this.enemies) e.update(dt, this);
      CombatSystem.separate(this);
      this.combat.update(dt, this);
      if (this.defeatTimer <= 0 && this.screen === "playing") {
        danger = this.reactToThreats();
        if (this.waves.active && !this.waves.pending && !this.enemies.some((e) => e.alive)) this.waveCleared();
        if (this.clearTimer > 0) {
          this.clearTimer -= dt;
          if (this.clearTimer <= 0) {
            this.screen = "upgrade";
            this.offers = this.upgrades.roll();
            this.input.releaseAll();
            this.emit();
          }
        }
      }
    } else if (this.screen === "cinematic") {
      this.cinematic?.update(dt);
      this.player.update(0.0001, this, null, null);
    } else if (this.screen === "menu" || this.screen === "upgrade" || this.screen === "gameover") {
      this.player.update(dt, this, null, null);
      if (this.screen === "gameover") for (const e of this.enemies) e.update(dt * 0.4, this);
    }

    this.enemies = this.enemies.filter((e) => {
      if (!e.removed) return true;
      this.view.scene.remove(e.rig.root);
      e.dispose();
      return false;
    });

    this.king.update(dt, this.dialogue, danger);
    this.dialogue.update(dt, this.screen === "playing" && this.defeatTimer <= 0);
    this.env.update(dt);
    this.effects.update(dt);
    this.updateCamera();
    this.view.update(dt, this.screen === "cinematic" ? 3.5 : this.screen === "playing" ? 6 : 2.2);
    this.view.render();

    if (this.banner) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }
    this.emitTimer -= dt;
    if (this.emitTimer <= 0) {
      this.emitTimer = 0.08;
      if (this.screen === "playing") this.emit();
    }
  };

  private waveCleared() {
    this.waves.active = false;
    this.clearTimer = Math.max(2.6, this.audio.voiceDuration("waveDone") + 0.3);
    const bonus = 10 + this.waves.wave * 3;
    this.coins += bonus;
    this.player.heal(this.player.stats.maxHp * 0.3);
    this.king.hp = Math.min(this.king.maxHp, this.king.hp + 20);
    this.showBanner("موج با موفقیت تمام شد!", `پاداش: ${fa(bonus)} سکه`);
    this.dialogue.say("waveDone", true);
    this.audio.intensity = "calm";
    this.audio.sfx("fanfare");
  }

  private updateCamera() {
    if (this.screen === "cinematic") return;
    const f = this.view.distanceFactor;
    const { camPos, camLook } = this.view;
    if (this.screen === "menu") {
      const a = Math.sin(this.time * 0.13) * 0.55;
      const wide = this.view.camera.aspect > 1.2;
      // keep the throne visible beside the menu panel
      camLook.set(wide ? 3.6 : 0, wide ? 2 : 0.2, 0);
      camPos.set(camLook.x + Math.sin(a) * 13 * f, 6.5 * f, Math.cos(a) * 13 * f);
      return;
    }
    const p = this.player.position;
    camLook.set(THREE.MathUtils.clamp(p.x * 0.45, -7, 7), 1, THREE.MathUtils.clamp(p.z * 0.45, -6, 7) + 0.5);
    const dist = 20 * f;
    camPos.set(camLook.x, camLook.y + dist * 0.79, camLook.z + dist * 0.62);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.clearWorld();
    this.input.dispose();
    this.audio.dispose();
    this.effects.dispose();
    this.view.dispose();
    this.listeners.clear();
  }
}
