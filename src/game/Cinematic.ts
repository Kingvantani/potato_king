import * as THREE from "three";
import { King, SEAT, SERVANT_SPOT } from "./entities/King";
import type { CharacterController } from "./entities/CharacterController";
import { createHuman, type HumanRig } from "./models/humans";
import { disposeTree } from "./models/builder";
import type { SceneManager } from "./SceneManager";
import type { DialogueManager, DialogueId } from "./systems/DialogueManager";
import type { AudioManager } from "./systems/AudioManager";
import type { Effects } from "./systems/Effects";

interface Step {
  duration: number | (() => number);
  enter?: () => void;
  update?: (p: number, time: number) => void;
}

interface Ctx {
  view: SceneManager;
  king: King;
  player: CharacterController;
  dialogue: DialogueManager;
  audio: AudioManager;
  effects: Effects;
  caption: (text: string | null) => void;
  title: (show: boolean) => void;
  done: () => void;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ease = (p: number) => p * p * (3 - 2 * p);

/** The scripted Persian intro. */
export class Cinematic {
  private steps: Step[];
  private index = -1;
  private t = 0;
  private length = 0;
  private invaders: HumanRig[] = [];
  private ctx: Ctx;

  constructor(ctx: Ctx) {
    this.ctx = ctx;
    const { view, king, player, dialogue, audio, effects } = ctx;
    const tomato = king.rig.root;
    const servant = king.servant.root;
    const crown = king.crown;
    const cam = (pos: THREE.Vector3, look: THREE.Vector3) => {
      const f = view.distanceFactor;
      view.camPos.copy(pos).sub(look).multiplyScalar(f).add(look);
      view.camLook.copy(look);
    };
    const close = () => cam(v(0.4, 4, 7.6), v(0, 2.45, 0));
    const lineStep = (id: DialogueId, enter?: () => void, update?: Step["update"]): Step => ({
      duration: () => audio.voiceDuration(id) + 0.6,
      enter: () => {
        dialogue.say(id, true);
        enter?.();
      },
      update,
    });
    const crownFrom = v(0, 0, 0);
    const slot = v(0, 0, 0);
    const narratorText = "راوی: تاج‌گذاری گوجه ۵۰۰ هزار تومنی";
    let narratorStarted = false;
    let narratorCaption = false;

    this.steps = [
      {
        // The narrator opens the ceremony; the voice starts once the mp3 is decoded.
        duration: () => Math.max(5.6, audio.voiceDuration("narrator0") + 2),
        enter: () => {
          ctx.caption(null);
          narratorStarted = false;
          narratorCaption = false;
          tomato.position.set(0, 0, 8.5);
          tomato.rotation.y = Math.PI;
          king.sit = 0;
          king.mood = "happy";
          crown.visible = false;
          servant.position.set(9, 0, 2);
          player.rig.root.visible = false;
          view.camPos.set(30, 22, 30);
        },
        update: (p, time) => {
          if (!narratorStarted && time >= 0.7 && audio.hasVoice("narrator0")) {
            narratorStarted = true;
            audio.playVoice("narrator0", () => {});
          }
          if (!narratorCaption && (narratorStarted || time >= 2.5)) {
            narratorCaption = true;
            ctx.caption(narratorText);
          }
          cam(v(24, 16, 26).lerp(v(-12, 10, 20), ease(p)), v(0, 1.5, 0));
        },
      },
      {
        duration: 4.2,
        enter: () => {
          ctx.caption("گوجه با شکوه به سوی تخت پادشاهی می‌رود…");
          king.walking = true;
          king.mood = "proud";
        },
        update: (p) => {
          if (p < 0.75) tomato.position.set(0, p > 0.55 ? ((p - 0.55) / 0.2) * 0.45 : 0, THREE.MathUtils.lerp(8.5, 1.9, p / 0.75));
          else {
            const q = (p - 0.75) / 0.25;
            tomato.position.lerpVectors(v(0, 0.45, 1.9), SEAT, q);
          }
          cam(v(6.5, 4.5, tomato.position.z + 5.5), v(0, 1.8, tomato.position.z - 1));
        },
      },
      {
        duration: 1.9,
        enter: () => {
          ctx.caption(null);
          king.walking = false;
        },
        update: (p) => {
          tomato.rotation.y = Math.PI * (1 - ease(Math.min(1, p * 2)));
          king.sit = ease(THREE.MathUtils.clamp(p * 2 - 0.9, 0, 1));
          tomato.position.copy(SEAT);
          tomato.position.y += Math.sin(Math.min(1, p * 1.6) * Math.PI) * 0.35;
          cam(v(2.5, 4.2, 9), v(0, 2, 0));
        },
      },
      lineStep(
        "introOrder",
        () => {
          ctx.caption(null);
          king.mood = "proud";
          king.threat = v(6, 0, 2);
        },
        () => cam(v(3.4, 4.3, 9.2), v(0.8, 2.05, 0)),
      ),
      {
        duration: 3.2,
        enter: () => {
          ctx.caption("خدمتکار آناناسی تاج طلایی را می‌آورد…");
          king.sit = 1;
          tomato.rotation.y = 0;
          tomato.position.copy(SEAT);
          king.threat = null;
          crown.visible = true;
          servant.add(crown);
          crown.position.set(0, 1.35, 0.85);
          crown.rotation.set(0, 0, 0);
          crown.scale.setScalar(0.9);
        },
        update: (p, time) => {
          const from = v(9, 0, 2.2);
          const to = v(2.05, 0.45, 0.75);
          servant.position.lerpVectors(from, to, ease(p));
          servant.position.y = (p > 0.8 ? ((p - 0.8) / 0.2) * 0.45 : 0) + Math.abs(Math.sin(time * 9)) * 0.1 * (1 - p);
          servant.rotation.y = -Math.PI / 2 - 0.1;
          king.servant.armL.rotation.set(-1.5, 0, -0.1);
          king.servant.armR.rotation.set(-1.5, 0, 0.1);
          king.servant.legL.rotation.x = Math.sin(time * 9) * 0.6 * (p < 1 ? 1 : 0);
          king.servant.legR.rotation.x = -king.servant.legL.rotation.x;
          cam(v(4, 4.6, 10), v(1.3, 1.9, 0));
        },
      },
      {
        duration: 2.4,
        enter: () => {
          king.servant.legL.rotation.x = king.servant.legR.rotation.x = 0;
          crown.getWorldPosition(crownFrom);
          view.scene.attach(crown);
          king.rig.crownSlot.getWorldPosition(slot);
        },
        update: (p) => {
          if (crown.parent === view.scene) {
            const q = ease(Math.min(1, p / 0.75));
            crown.position.lerpVectors(crownFrom, slot, q);
            crown.position.y += Math.sin(q * Math.PI) * 1.2;
            crown.rotation.y = q * Math.PI * 2;
            if (p >= 0.75) {
              king.wearCrown();
              audio.sfx("crown");
              effects.burst(slot.clone().setY(slot.y + 0.3), ["#ffd23f", "#fff6b0", "#ffffff"], 45, 4.5, 0.1, 6);
            }
          }
          cam(v(2.2, 5, 8), v(0.4, 2.7, 0));
        },
      },
      lineStep(
        "intro0",
        () => {
          ctx.caption(null);
          king.mood = "proud";
          king.threat = null;
        },
        () => close(),
      ),
      lineStep(
        "laugh",
        () => {
          ctx.caption(null);
          king.mood = "laugh";
          audio.sfx("fanfare");
          king.servant.armL.rotation.set(0, 0, -0.35);
          king.servant.armR.rotation.set(0, 0, 0.35);
        },
        () => close(),
      ),
      lineStep("intro1", () => (king.mood = "proud"), () => close()),
      lineStep(
        "intro2",
        () => {
          king.threat = SERVANT_SPOT.clone();
          king.mood = "angry";
        },
        (p) => {
          servant.position.lerpVectors(v(2.05, 0.45, 0.75), SERVANT_SPOT, ease(Math.min(1, p * 2)));
          servant.rotation.y = -0.9;
          cam(v(3.6, 4.2, 8.4), v(1.2, 2, 0));
        },
      ),
      {
        duration: 3,
        enter: () => {
          ctx.caption("صدای حمله‌ی آدم‌ها از دوردست…");
          king.threat = null;
          king.mood = "neutral";
          audio.sfx("drums");
          audio.sfx("shout");
          audio.sfx("horn");
          (["farmer", "butcher", "soldier", "hunter", "giant"] as const).forEach((kind, i) => {
            const h = createHuman(kind);
            h.root.position.set((i - 2) * 1.7, 0, 23 + (i % 2) * 1.5);
            h.root.rotation.y = Math.PI;
            view.scene.add(h.root);
            this.invaders.push(h);
          });
        },
        update: (p, time) => {
          this.invaders.forEach((h, i) => {
            h.root.position.z -= 0.035;
            const s = Math.sin(time * 9 + i);
            h.legL.rotation.x = s * 0.7;
            h.legR.rotation.x = -s * 0.7;
            h.armR.rotation.x = -1.6 + s * 0.4;
          });
          if (p < 0.95 && Math.random() < 0.08) view.shake(0.12);
          cam(v(7, 5, 11), v(0, 2, 21));
        },
      },
      lineStep(
        "intro3",
        () => {
          ctx.caption(null);
          king.mood = "shock";
          this.removeInvaders();
        },
        () => close(),
      ),
      {
        duration: 2.2,
        enter: () => {
          ctx.caption("پیازِ جنگجو، محافظ سلطان!");
          king.mood = "scared";
          player.rig.root.visible = true;
          player.position.set(0, 9, 4.8);
          audio.sfx("swing");
        },
        update: (p) => {
          const y = Math.max(0, 9 * (1 - (p / 0.35) * (p / 0.35)));
          if (player.position.y > 0 && y === 0) {
            effects.ring(player.position, 2.8, "#e3b6ff");
            effects.burst(player.position.clone().setY(0.2), ["#d9c9a3", "#b14ad6", "#ffffff"], 35, 6, 0.14);
            audio.sfx("slam");
            view.shake(0.45);
          }
          player.position.y = y;
          cam(v(2.6, 2.8, 11), v(0, 1.4, 4.6));
        },
      },
      lineStep(
        "intro4",
        () => {
          ctx.caption(null);
          player.position.set(0, 0, 4.8);
          king.threat = v(0, 0, 6);
        },
        () => cam(v(-1, 4.4, 10.5), v(0, 2, 1)),
      ),
      {
        duration: 3.6,
        enter: () => {
          ctx.title(true);
          audio.sfx("fanfare");
        },
        update: (p) => cam(v(0, 8 + p * 8, 13 + p * 8), v(0, 1.5, 1)),
      },
    ];
    this.next();
  }

  private next() {
    this.index++;
    this.t = 0;
    const step = this.steps[this.index];
    if (!step) return this.finish();
    step.enter?.();
    this.length = typeof step.duration === "function" ? step.duration() : step.duration;
  }

  update(dt: number) {
    const step = this.steps[this.index];
    if (!step) return;
    this.t += dt;
    step.update?.(Math.min(1, this.t / this.length), this.t);
    if (this.t >= this.length) this.next();
  }

  private removeInvaders() {
    for (const h of this.invaders) {
      this.ctx.view.scene.remove(h.root);
      disposeTree(h.root);
    }
    this.invaders = [];
  }

  /** Restore the world to the gameplay layout (also used when skipping). */
  finish() {
    this.index = this.steps.length;
    const { king, player, dialogue } = this.ctx;
    this.removeInvaders();
    dialogue.reset();
    king.reset();
    player.rig.root.visible = true;
    player.position.set(0, 0, 4.6);
    this.ctx.caption(null);
    this.ctx.title(false);
    this.ctx.done();
  }
}
