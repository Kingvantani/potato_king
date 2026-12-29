import * as THREE from "three";
import { createOnion, type OnionRig } from "../models/fruits";
import { materialsOf } from "../models/builder";
import type { Input } from "../systems/Input";
import type { PlayerStats } from "../systems/UpgradeManager";
import { CombatSystem } from "../systems/CombatSystem";
import { ARENA_RADIUS } from "../world/Environment";
import { fa } from "../fa";
import type { World } from "./World";

type State = "free" | "attack" | "heavy" | "spin" | "roll" | "blast" | "dead";

export const HEAVY_CD = 3.5;
export const SPIN_CD = 9;
export const ROLL_CD = 0.85;

const angleLerp = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** The Onion Warrior. */
export class CharacterController {
  readonly rig: OnionRig = createOnion();
  private materials: THREE.MeshStandardMaterial[];
  private shieldGlow: THREE.Mesh;
  hp = 100;
  energy = 40;
  facing = 0;
  blocking = false;
  blockTime = 0;
  cooldowns = { heavy: 0, spin: 0, roll: 0 };
  stats!: PlayerStats;
  private state: State = "free";
  private t = 0;
  private duration = 0;
  private combo = 0;
  private comboTimer = 0;
  private didHit = false;
  private spinTick = 0;
  private rollDir = new THREE.Vector3();
  private knock = new THREE.Vector3();
  private hurtTimer = 0;
  private anim = 0;
  private moving = 0;
  private stepDust = 0;
  private lastNotice = -9;
  private reviveShield = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.rig.root);
    this.materials = materialsOf(this.rig.root);
    this.shieldGlow = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 24, 12, -Math.PI * 0.38 + Math.PI / 2, Math.PI * 0.76, Math.PI * 0.2, Math.PI * 0.6),
      new THREE.MeshBasicMaterial({ color: "#7fd4ff", transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.shieldGlow.position.y = 1;
    this.shieldGlow.visible = false;
    this.rig.root.add(this.shieldGlow);
  }

  get position() {
    return this.rig.root.position;
  }

  get dead() {
    return this.state === "dead";
  }

  get invulnerable() {
    return this.state === "roll" || this.state === "blast" || this.reviveShield > 0;
  }

  reset(stats: PlayerStats) {
    this.stats = stats;
    this.hp = stats.maxHp;
    this.energy = 40;
    this.state = "free";
    this.t = 0;
    this.facing = 0;
    this.blocking = false;
    this.hurtTimer = 0;
    this.knock.set(0, 0, 0);
    this.cooldowns = { heavy: 0, spin: 0, roll: 0 };
    this.reviveShield = 0;
    this.position.set(0, 0, 4.6);
    this.rig.root.rotation.set(0, 0, 0);
    this.rig.body.rotation.set(0, 0, 0);
    this.rig.body.scale.setScalar(1);
  }

  /** Back on your feet after a rewarded ad: full health and a short shield. */
  revive(shieldSeconds = 3) {
    this.hp = this.stats.maxHp;
    this.energy = Math.max(this.energy, 60);
    this.state = "free";
    this.t = 0;
    this.duration = 0;
    this.blocking = false;
    this.blockTime = 0;
    this.hurtTimer = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.knock.set(0, 0, 0);
    this.cooldowns = { heavy: 0, spin: 0, roll: 0 };
    this.reviveShield = shieldSeconds;
    this.moving = 0;
    this.position.set(0, 0, 4.6);
    this.rig.root.visible = true;
  }

  heal(amount: number) {
    if (this.dead) return;
    this.hp = Math.min(this.stats.maxHp, this.hp + amount);
  }

  takeHit(amount: number, from: THREE.Vector3) {
    this.hp -= amount;
    this.hurtTimer = 0.28;
    this.knock.copy(this.position).sub(from).setY(0).normalize().multiplyScalar(5);
    if (this.hp <= 0 && !this.dead) {
      this.hp = 0;
      this.state = "dead";
      this.t = 0;
      this.blocking = false;
    }
  }

  private start(state: State, duration: number) {
    this.state = state;
    this.t = 0;
    this.duration = duration;
    this.didHit = false;
  }

  private hand(y = 1.1) {
    return this.position.clone().setY(y);
  }

  private handleActions(world: World, input: Input, move: { x: number; y: number }, aim: number | null) {
    const busy = this.state !== "free";
    const faceAim = (range: number) => {
      if (aim !== null) this.facing = aim;
      else {
        const target = CombatSystem.nearest(world, this.position, range);
        if (target) this.facing = Math.atan2(target.position.x - this.position.x, target.position.z - this.position.z);
      }
    };

    if (input.consume("dodge") && this.cooldowns.roll <= 0 && this.state !== "blast") {
      if (move.x || move.y) this.rollDir.set(move.x, 0, move.y).normalize();
      else this.rollDir.set(Math.sin(this.facing), 0, Math.cos(this.facing));
      this.facing = Math.atan2(this.rollDir.x, this.rollDir.z);
      this.start("roll", 0.45);
      this.cooldowns.roll = ROLL_CD;
      world.audio.sfx("dodge");
      return;
    }
    if (input.consume("special")) {
      if (this.energy >= 100 && (!busy || this.state === "attack")) {
        this.energy = 0;
        this.start("blast", 0.75);
        return;
      }
      if (this.energy < 100 && this.anim - this.lastNotice > 1.2) {
        this.lastNotice = this.anim;
        world.effects.text(this.hand(2.6), `انرژی: ${fa(Math.floor(this.energy))}٪`, "#d9a8ff", 0.8);
      }
    }
    if (input.consume("spin") && !busy && this.cooldowns.spin <= 0) {
      this.start("spin", 1.1);
      this.spinTick = 0;
      this.cooldowns.spin = SPIN_CD;
      world.audio.sfx("spin");
      world.effects.text(this.hand(2.8), "گردباد شمشیر!", "#8fe8ff");
      return;
    }
    let heavy = input.consume("heavy");
    // holding the attack button charges a heavy strike
    if (input.attackHeld && input.attackHeldTime > 0.42 && this.cooldowns.heavy <= 0 && this.state === "free") heavy = true;
    if (heavy && !busy && this.cooldowns.heavy <= 0) {
      faceAim(5);
      this.start("heavy", 0.78 / Math.sqrt(this.stats.attackSpeed));
      this.cooldowns.heavy = HEAVY_CD;
      input.attackHeldTime = 0;
      return;
    }
    const wantsAttack = input.consume("attack") || (input.attackHeld && input.attackHeldTime < 0.3 && this.comboTimer < 0.6);
    if (wantsAttack && !this.blocking) {
      if (this.state === "free" || (this.state === "attack" && this.t / this.duration > 0.72)) {
        faceAim(4.5);
        this.combo = this.comboTimer > 0 ? (this.combo + 1) % 3 : 0;
        this.start("attack", (this.combo === 2 ? 0.5 : 0.36) / this.stats.attackSpeed);
        this.comboTimer = this.duration + 0.45;
        world.audio.sfx("swing");
      }
    }
  }

  update(dt: number, world: World, input: Input | null, aim: number | null) {
    this.anim += dt;
    for (const k of Object.keys(this.cooldowns) as (keyof typeof this.cooldowns)[]) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    this.comboTimer -= dt;
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.reviveShield = Math.max(0, this.reviveShield - dt);
    let speed = 0;
    const move = input && !this.dead ? input.moveVector() : { x: 0, y: 0 };

    if (input && !this.dead) {
      if (input.attackHeld) input.attackHeldTime += dt;
      this.energy = Math.min(100, this.energy + dt * 2);
      this.handleActions(world, input, move, aim);
      const wasBlocking = this.blocking;
      this.blocking = input.blockHeld && this.state === "free";
      this.blockTime = this.blocking ? (wasBlocking ? this.blockTime + dt : 0) : 99;
    }

    const moveLen = Math.hypot(move.x, move.y);
    if (this.state !== "dead" && this.state !== "roll") {
      const mult = this.blocking ? 0.45 : this.state === "attack" ? 0.4 : this.state === "heavy" || this.state === "blast" ? 0.12 : this.state === "spin" ? 0.75 : 1;
      speed = this.stats.moveSpeed * mult;
      this.position.x += move.x * speed * dt;
      this.position.z += move.y * speed * dt;
      if (this.blocking && aim !== null) this.facing = angleLerp(this.facing, aim, Math.min(1, dt * 18));
      else if (this.state === "free" && moveLen > 0.1 && !this.blocking) this.facing = angleLerp(this.facing, Math.atan2(move.x, move.y), Math.min(1, dt * 16));
      else if (this.state === "free" && aim !== null && moveLen < 0.1) this.facing = angleLerp(this.facing, aim, Math.min(1, dt * 10));
    }

    if (this.state !== "free") {
      this.t += dt;
      const p = Math.min(1, this.t / this.duration || 0);
      if (this.state === "attack" && !this.didHit && p >= 0.35) {
        this.didHit = true;
        const finisher = this.combo === 2;
        const radius = finisher ? 2.9 : 2.5;
        const arc = finisher ? Math.PI * 1.4 : Math.PI * 0.85;
        world.effects.slash(this.position, this.facing, radius, arc, finisher ? "#ffd86b" : "#bfeaff", this.combo === 1 ? -1 : 1);
        CombatSystem.strike(world, { facing: this.facing, radius, arc, damage: (finisher ? 34 : 22) * this.stats.damage, knockback: finisher ? 8 : 4, heavy: false });
      }
      if (this.state === "heavy" && !this.didHit && p >= 0.55) {
        this.didHit = true;
        const front = this.position.clone().add(new THREE.Vector3(Math.sin(this.facing) * 1.6, 0.1, Math.cos(this.facing) * 1.6));
        world.effects.slash(this.position, this.facing, 3.3, Math.PI, "#ffae3b");
        world.effects.ring(front, 2.3, "#ffc15e");
        world.effects.burst(front, ["#ffd23f", "#c9a06b", "#ffffff"], 26, 7, 0.14);
        world.audio.sfx("heavy");
        world.shake(0.35);
        CombatSystem.strike(world, { facing: this.facing, radius: 3.3, arc: Math.PI, damage: 68 * this.stats.damage * this.stats.special, knockback: 13, heavy: true });
      }
      if (this.state === "spin") {
        this.spinTick -= dt;
        if (this.spinTick <= 0) {
          this.spinTick = 0.22;
          world.effects.slash(this.position, this.anim * 14, 3, Math.PI * 1.6, "#8fe8ff");
          CombatSystem.strike(world, { facing: 0, radius: 3, arc: Math.PI * 2, damage: 20 * this.stats.damage * this.stats.special, knockback: 3.5, heavy: false });
        }
      }
      if (this.state === "blast" && !this.didHit && p >= 0.5) {
        this.didHit = true;
        const radius = 6.5 * this.stats.blast;
        world.effects.ring(this.position, radius, "#f3c2ff", 0.6);
        world.effects.ring(this.position, radius * 0.7, "#ffffff", 0.45);
        world.effects.dome(this.position, radius, "#b14ad6");
        world.effects.burst(this.hand(), ["#d98ae0", "#7c2a96", "#ffffff", "#f2d7ff"], 90, 12, 0.18, 12, 0.8);
        world.effects.text(this.hand(3), "موج انفجاری پیاز!", "#f0b6ff", 1.4);
        world.audio.sfx("blast");
        world.shake(0.9);
        CombatSystem.strike(world, { facing: 0, radius, arc: Math.PI * 2, damage: 95 * this.stats.blast * this.stats.blast, knockback: 16, heavy: true, stun: 1.6, noEnergy: true });
      }
      if (this.state === "roll") {
        const s = 12.5 * (1 - p * 0.5);
        this.position.addScaledVector(this.rollDir, s * dt);
      }
      if (p >= 1 && this.state !== "dead") this.state = "free";
    }

    this.position.addScaledVector(this.knock, dt);
    this.knock.multiplyScalar(Math.max(0, 1 - dt * 9));
    CombatSystem.collide(this.position, 0.55, world.obstacles, ARENA_RADIUS);

    this.moving += ((moveLen > 0.1 && this.state !== "dead" ? 1 : 0) - this.moving) * Math.min(1, dt * 10);
    this.stepDust -= dt;
    if (this.moving > 0.8 && this.stepDust <= 0) {
      this.stepDust = 0.18;
      world.effects.burst(this.position.clone().setY(0.1), ["#d9c9a3", "#b5e37a"], 2, 1.2, 0.07, 4);
    }
    this.animate(dt);
  }

  private animate(dt: number) {
    const { rig } = this;
    const t = this.anim;
    const m = this.moving;
    const p = this.duration ? Math.min(1, this.t / this.duration) : 0;
    const walk = Math.sin(t * 13);
    let bodyY = 1.05 + Math.sin(t * 3) * 0.02 + Math.abs(walk) * 0.12 * m;
    let rx = m * 0.13;
    let ry = 0;
    let rz = walk * 0.06 * m;
    let aRx = walk * 0.7 * m - 0.1;
    let aRz = 0.2;
    let aLx = -walk * 0.7 * m - 0.1;
    let aLz = -0.2;
    let squash = 1 + Math.sin(t * 3) * 0.012;
    rig.face.emotion = this.hp < this.stats.maxHp * 0.3 ? "scared" : "neutral";

    if (this.blocking) {
      aLx = -1.25;
      aLz = 0.45;
      aRx = -0.3;
      rx = 0.08;
      rig.face.emotion = "angry";
    }
    if (this.state === "attack") {
      rig.face.emotion = "angry";
      const wind = Math.min(1, p / 0.3);
      const hit = THREE.MathUtils.clamp((p - 0.3) / 0.3, 0, 1);
      const dir = this.combo === 1 ? -1 : 1;
      aRx = -2.4 * wind + 1.9 * hit;
      aRz = 0.2 + (1 - hit) * 0.6 * dir;
      ry = dir * (-0.7 * wind + 1.5 * hit) * (1 - Math.max(0, p - 0.7) / 0.3);
      if (this.combo === 2) ry = p * Math.PI * 2;
    } else if (this.state === "heavy") {
      rig.face.emotion = p < 0.55 ? "angry" : "shock";
      if (p < 0.5) {
        aRx = -3.1 * (p / 0.5);
        aLx = -2 * (p / 0.5);
        bodyY += 0.3 * (p / 0.5);
        rx = -0.3 * (p / 0.5);
        squash = 1 + 0.12 * (p / 0.5);
      } else {
        aRx = -0.4;
        rx = 0.45 * (1 - (p - 0.5));
        squash = 0.85 + 0.3 * (p - 0.5);
      }
    } else if (this.state === "spin") {
      rig.face.emotion = "angry";
      ry = this.t * 17;
      aRz = 1.55;
      aLz = -1.55;
      aRx = -0.2;
      aLx = -0.2;
    } else if (this.state === "blast") {
      rig.face.emotion = p < 0.5 ? "pain" : "laugh";
      if (p < 0.5) {
        squash = 1 - p * 0.5;
        aRz = 0.1;
        aLz = -0.1;
      } else {
        squash = 1.35 - (p - 0.5) * 0.7;
        aRz = 2.5;
        aLz = -2.5;
        bodyY += 0.4 * (1 - p);
      }
    } else if (this.state === "roll") {
      rx = p * Math.PI * 2;
      bodyY = 1.05 - Math.sin(p * Math.PI) * 0.25;
      aRx = aLx = -1.4;
    } else if (this.state === "dead") {
      rig.face.emotion = "sad";
      const k = Math.min(1, this.t / 0.7);
      rz = (k * k * Math.PI) / 2;
      bodyY = 1.05 - k * 0.45;
      aRz = 1.6;
      aLz = -1.6;
    }
    if (this.hurtTimer > 0 && this.state !== "dead") {
      rx -= this.hurtTimer * 1.2;
      rig.face.emotion = "pain";
    }

    const body = rig.body;
    body.position.y = bodyY;
    body.rotation.set(rx, ry, rz, "YXZ");
    body.scale.set(2 - squash, squash, 2 - squash);
    const k = Math.min(1, dt * 28);
    const lerp = (o: THREE.Object3D, x: number, z: number) => {
      o.rotation.x += (x - o.rotation.x) * k;
      o.rotation.z += (z - o.rotation.z) * k;
    };
    lerp(rig.armR, aRx, aRz);
    lerp(rig.armL, aLx, aLz);
    const stepping = this.state === "roll" || this.state === "dead" ? 0 : m;
    rig.legL.rotation.x = walk * 0.9 * stepping + (this.state === "roll" ? -1.3 : 0);
    rig.legR.rotation.x = -walk * 0.9 * stepping + (this.state === "roll" ? -1.3 : 0);
    rig.legL.visible = rig.legR.visible = this.state !== "dead" || this.t < 0.5;
    rig.shield.rotation.y = this.blocking ? -0.45 : 0;
    rig.shield.rotation.x = this.blocking ? 1.2 : 0;
    this.shieldGlow.visible = this.blocking;
    this.rig.root.rotation.y = this.facing;
    rig.face.update(dt, 0);
    const flash = this.hurtTimer * 3;
    for (const mat of this.materials) {
      if (mat.userData.metal) continue;
      mat.emissive.setRGB(flash, flash * 0.2, flash * 0.2);
    }
  }
}
