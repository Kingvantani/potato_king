import * as THREE from "three";
import { createCrown, createPineapple, createTomato, type FruitRig } from "../models/fruits";
import { materialsOf } from "../models/builder";
import type { DialogueManager, Emotion } from "../systems/DialogueManager";

export const SEAT = new THREE.Vector3(0, 0.9, -0.12);
export const SERVANT_SPOT = new THREE.Vector3(3.05, 0, 0.7);

/** The seated Tomato King (plus his Pineapple servant) and all of their live reactions. */
export class King {
  readonly rig = createTomato();
  readonly servant: FruitRig = createPineapple();
  readonly crown = createCrown();
  private materials: THREE.MeshStandardMaterial[];
  private time = 0;
  private hitTimer = 0;
  maxHp = 200;
  hp = 200;
  /** 0 = standing, 1 = fully seated */
  sit = 1;
  walking = false;
  /** emotion forced by the cinematic / game, overridden by the current voice line */
  mood: Emotion = "proud";
  threat: THREE.Vector3 | null = null;
  defeated = false;
  private fall = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.rig.root, this.servant.root);
    this.materials = materialsOf(this.rig.root);
    this.reset();
  }

  reset() {
    this.hp = this.maxHp;
    this.sit = 1;
    this.walking = false;
    this.defeated = false;
    this.fall = 0;
    this.mood = "proud";
    this.threat = null;
    this.rig.root.position.copy(SEAT);
    this.rig.root.rotation.set(0, 0, 0);
    this.wearCrown();
    this.servant.root.position.copy(SERVANT_SPOT);
    this.servant.root.rotation.y = -0.5;
    this.servant.armL.rotation.set(0, 0, -0.35);
    this.servant.armR.rotation.set(0, 0, 0.35);
  }

  wearCrown() {
    this.rig.crownSlot.add(this.crown);
    this.crown.position.set(0, 0, 0);
    this.crown.rotation.set(-0.08, 0, 0.12);
    this.crown.scale.setScalar(1);
    this.crown.visible = true;
  }

  /** Bring the King back after a rewarded revive. */
  revive() {
    this.hp = this.maxHp;
    this.defeated = false;
    this.fall = 0;
    this.hitTimer = 0;
    this.mood = "proud";
    this.threat = null;
    this.wearCrown();
  }

  hit() {
    this.hitTimer = 0.35;
  }

  update(dt: number, dialogue: DialogueManager, danger: boolean) {
    this.time += dt;
    const t = this.time;
    const { rig } = this;
    const speaking = dialogue.speaking;
    const talk = dialogue.mouth();
    let emotion: Emotion = dialogue.emotion ?? (this.hitTimer > 0 ? "pain" : danger ? "scared" : this.mood);
    if (this.defeated) emotion = "sad";
    rig.face.emotion = emotion;

    // eyes follow the nearest threat
    if (this.threat) {
      const a = Math.atan2(this.threat.x, this.threat.z - rig.root.position.z) - rig.root.rotation.y;
      rig.face.look.set(THREE.MathUtils.clamp(Math.sin(a) * 1.3, -1, 1), Math.cos(a) < 0 ? 0.6 : -0.2);
    } else {
      rig.face.look.set(Math.sin(t * 0.7) * 0.5, Math.sin(t * 1.3) * 0.2);
    }
    rig.face.update(dt, talk);

    const scared = emotion === "scared" || emotion === "shock";
    const s = this.sit;
    const breathe = Math.sin(t * 2.4) * 0.018;
    const laugh = emotion === "laugh" ? Math.abs(Math.sin(t * 13)) * 0.12 : 0;
    const bob = this.walking ? Math.abs(Math.sin(t * 9)) * 0.14 : 0;
    rig.body.position.y = 1.3 + breathe + laugh + bob + talk * 0.05;
    rig.body.scale.set(1 - breathe + talk * 0.03, 1 + breathe - talk * 0.02, 1);
    rig.body.position.x = (scared ? Math.sin(t * 45) * 0.025 : 0) + (this.hitTimer > 0 ? Math.sin(t * 70) * 0.09 : 0);
    rig.body.rotation.z = this.walking ? Math.sin(t * 9) * 0.07 : speaking ? Math.sin(t * 6) * 0.035 : 0;
    const headUp = emotion === "laugh" || emotion === "proud" ? -0.13 : emotion === "sad" ? 0.2 : 0;
    rig.body.rotation.x += (headUp - rig.body.rotation.x) * Math.min(1, dt * 6);
    const lookYaw = this.threat && s > 0.9 ? THREE.MathUtils.clamp(Math.atan2(this.threat.x, this.threat.z), -0.45, 0.45) : 0;
    rig.body.rotation.y += (lookYaw - rig.body.rotation.y) * Math.min(1, dt * 4);

    // arm gestures
    let lz = -0.45, rz = 0.45, lx = -0.25 * s, rx = -0.25 * s;
    if (speaking) {
      if (emotion === "angry") { rx = -1.6 + Math.sin(t * 12) * 0.5; rz = 0.6; }
      else if (scared) { lz = -2.2 + Math.sin(t * 20) * 0.25; rz = 2.2 - Math.sin(t * 20 + 1) * 0.25; }
      else if (emotion === "proud" || emotion === "happy") { lz = -1.1 - Math.sin(t * 5) * 0.2; rx = -1.3 + Math.sin(t * 4) * 0.3; }
      else if (emotion === "pain") { lz = -2.0; rz = 2.0; }
      else if (emotion === "laugh") { lx = -0.7; rx = -0.7; lz = -0.2; rz = 0.2; }
    } else if (scared) { lx = -1.1; rx = -1.1; lz = -0.15; rz = 0.15; }
    if (this.walking) { lx = Math.sin(t * 9) * 0.6; rx = -lx; }
    const k = Math.min(1, dt * 12);
    rig.armL.rotation.z += (lz - rig.armL.rotation.z) * k;
    rig.armR.rotation.z += (rz - rig.armR.rotation.z) * k;
    rig.armL.rotation.x += (lx - rig.armL.rotation.x) * k;
    rig.armR.rotation.x += (rx - rig.armR.rotation.x) * k;

    // legs: swing while walking, stick out while seated
    const swing = this.walking ? Math.sin(t * 9) * 0.7 : 0;
    const dangle = s > 0.9 ? Math.sin(t * 2) * 0.08 : 0;
    rig.legL.rotation.x = swing - (Math.PI / 2) * s + dangle;
    rig.legR.rotation.x = -swing - (Math.PI / 2) * s - dangle;
    rig.legL.position.set(-0.38, 0.62 - 0.1 * s, 0.05 + 0.55 * s);
    rig.legR.position.set(0.38, 0.62 - 0.1 * s, 0.05 + 0.55 * s);

    if (this.defeated) {
      // the crown tumbles off
      this.fall = Math.min(1, this.fall + dt * 0.9);
      const f = this.fall;
      const bounce = Math.abs(Math.cos(f * Math.PI * 2.5)) * (1 - f) * 0.9;
      this.crown.position.set(f * 1.5, bounce - f * 1.15, f * 1.1);
      this.crown.rotation.set(f * 4, 0, f * 2.5);
    }

    this.hitTimer = Math.max(0, this.hitTimer - dt);
    for (const m of this.materials) if (!m.userData.metal) m.emissive.setRGB(this.hitTimer * 2.2, this.hitTimer * 0.3, this.hitTimer * 0.3);

    // servant
    const p = this.servant;
    p.face.emotion = danger || scared ? "scared" : speaking && emotion === "angry" ? "sad" : "happy";
    p.face.look.set(-0.6, 0.2);
    p.face.update(dt, 0);
    p.body.position.y = 1.25 + Math.sin(t * 2 + 1) * 0.02;
    p.body.position.x = danger ? Math.sin(t * 38) * 0.02 : 0;
  }
}
