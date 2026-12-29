import * as THREE from "three";
import { createHuman, type EnemyKind, type HumanRig } from "../models/humans";
import { disposeTree } from "../models/builder";
import { CombatSystem } from "../systems/CombatSystem";
import { ARENA_RADIUS, THRONE_RADIUS } from "../world/Environment";
import type { World } from "./World";

export interface EnemyDef {
  name: string;
  hp: number;
  damage: number;
  speed: number;
  range: number;
  windup: number;
  cooldown: number;
  radius: number;
  coins: number;
  aggro: number;
  mass: number;
  area?: number;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  farmer: { name: "کشاورز", hp: 44, damage: 7, speed: 2.35, range: 1.7, windup: 0.55, cooldown: 1.3, radius: 0.45, coins: 5, aggro: 3.2, mass: 1 },
  butcher: { name: "قصاب", hp: 85, damage: 14, speed: 2.05, range: 1.4, windup: 0.7, cooldown: 1.6, radius: 0.55, coins: 9, aggro: 5.5, mass: 1.5 },
  hunter: { name: "شکارچی", hp: 36, damage: 9, speed: 2.25, range: 8.5, windup: 0.85, cooldown: 2.4, radius: 0.45, coins: 8, aggro: 7, mass: 0.9 },
  soldier: { name: "سرباز", hp: 90, damage: 11, speed: 2.55, range: 2.0, windup: 0.45, cooldown: 1.35, radius: 0.5, coins: 11, aggro: 6, mass: 1.7 },
  giant: { name: "غول", hp: 260, damage: 24, speed: 1.5, range: 2.4, windup: 1.05, cooldown: 2.2, radius: 0.95, coins: 24, aggro: 4.5, mass: 4, area: 2.6 },
  boss: { name: "سرآشپز ظالم", hp: 750, damage: 28, speed: 1.75, range: 2.9, windup: 1.05, cooldown: 2.0, radius: 1.3, coins: 90, aggro: 7, mass: 8, area: 3.6 },
};

type State = "move" | "windup" | "recover" | "charge" | "stun" | "dead";

const barMat = (color: string) => new THREE.SpriteMaterial({ color, depthTest: false });
const barBg = barMat("#2a0d18");
const barRed = barMat("#ff3b4e");
const barGold = barMat("#ffb703");

export class Enemy {
  readonly rig: HumanRig;
  readonly def: EnemyDef;
  readonly kind: EnemyKind;
  hp: number;
  maxHp: number;
  damage: number;
  private state: State = "move";
  private t = 0;
  private anim = Math.random() * 10;
  private cooldown = 0.5;
  private provoked = 0;
  private flash = 0;
  private knock = new THREE.Vector3();
  private onKing = false;
  private aimPoint = new THREE.Vector3();
  private bar = new THREE.Group();
  private barFill: THREE.Sprite;
  private barWidth: number;
  private special = 5;
  private chargeHit = false;
  private enraged = false;
  private avoidSide: 0 | 1 | -1 = 0;
  private detour = 0;
  private stuckT = 0;
  private stuckX = 0;
  private stuckZ = 0;
  removed = false;

  constructor(kind: EnemyKind, at: THREE.Vector3, hpScale: number, dmgScale: number) {
    this.kind = kind;
    this.def = ENEMIES[kind];
    this.rig = createHuman(kind);
    this.rig.root.position.copy(at);
    this.hp = this.maxHp = Math.round(this.def.hp * hpScale);
    this.damage = this.def.damage * dmgScale;
    this.barWidth = kind === "boss" ? 2.6 : kind === "giant" ? 1.6 : 1;
    const bg = new THREE.Sprite(barBg);
    bg.scale.set(this.barWidth + 0.1, 0.18, 1);
    bg.renderOrder = 10;
    this.barFill = new THREE.Sprite(kind === "boss" || kind === "giant" ? barGold : barRed);
    this.barFill.renderOrder = 11;
    this.bar.add(bg, this.barFill);
    this.bar.position.y = this.rig.height;
    this.rig.root.add(this.bar);
    this.updateBar();
  }

  get position() {
    return this.rig.root.position;
  }

  get alive() {
    return this.state !== "dead";
  }

  private updateBar() {
    const f = Math.max(0.001, this.hp / this.maxHp);
    this.barFill.scale.set(this.barWidth * f, 0.11, 1);
    this.barFill.center.set(0.5 / f, 0.5);
    this.bar.visible = this.alive && (this.hp < this.maxHp || this.kind === "boss");
  }

  /** Returns true if this hit killed the enemy. */
  takeHit(amount: number, from: THREE.Vector3, knockback: number, stun: number, heavy: boolean): { dealt: number; killed: boolean; blocked: boolean } {
    let dealt = amount;
    let blocked = false;
    if (this.kind === "soldier" && !heavy && this.state !== "stun" && this.state !== "recover") {
      const a = Math.atan2(from.x - this.position.x, from.z - this.position.z) - this.rig.root.rotation.y;
      if (Math.cos(a) > 0.45) {
        dealt *= 0.45;
        blocked = true;
      }
    }
    dealt = Math.max(1, Math.round(dealt));
    this.hp -= dealt;
    this.flash = 0.16;
    this.provoked = 4;
    this.knock.copy(this.position).sub(from).setY(0).normalize().multiplyScalar(knockback / this.def.mass);
    const sturdy = this.kind === "boss" || this.kind === "giant";
    if (stun) this.stun(sturdy ? stun * 0.5 : stun);
    else if (!sturdy && !blocked && (heavy || this.state === "windup") && Math.random() < (heavy ? 1 : 0.4)) this.stun(heavy ? 0.8 : 0.3);
    this.updateBar();
    if (this.hp <= 0) {
      this.state = "dead";
      this.t = 0;
      this.bar.visible = false;
      return { dealt, killed: true, blocked };
    }
    return { dealt, killed: false, blocked };
  }

  stun(time: number) {
    if (!this.alive) return;
    this.state = "stun";
    this.t = time;
  }

  /** Knock the enemy away from a point and stun it (used by the ad-revive shockwave). */
  repel(from: THREE.Vector3, strength: number, stunTime: number) {
    if (!this.alive) return;
    let dx = this.position.x - from.x;
    let dz = this.position.z - from.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.001) {
      dx = 0;
      dz = 1;
    } else {
      dx /= d;
      dz /= d;
    }
    this.knock.set((dx * strength) / this.def.mass, 0, (dz * strength) / this.def.mass);
    this.stun(this.kind === "boss" || this.kind === "giant" ? stunTime * 0.55 : stunTime);
  }

  update(dt: number, world: World) {
    this.anim += dt;
    this.cooldown -= dt;
    this.provoked -= dt;
    this.special -= dt;
    this.flash = Math.max(0, this.flash - dt);
    for (const m of this.rig.materials) m.emissive.setRGB(this.flash * 6, this.flash * 5, this.flash * 4);
    const pos = this.position;

    if (this.state === "dead") {
      this.t += dt;
      const k = Math.min(1, this.t / 0.5);
      this.rig.root.rotation.x = (-k * k * Math.PI) / 2;
      pos.addScaledVector(this.knock, dt);
      this.knock.multiplyScalar(Math.max(0, 1 - dt * 5));
      if (this.t > 1) pos.y -= dt * 1.4;
      if (this.t > 2.1) this.removed = true;
      return;
    }

    const player = world.player;
    const dPlayer = player.dead ? Infinity : Math.hypot(player.position.x - pos.x, player.position.z - pos.z);
    const dThrone = Math.hypot(pos.x, pos.z);
    const atThrone = dThrone - THRONE_RADIUS - this.def.radius < 0.45;
    const chaseKing = !(dPlayer < this.def.aggro || (this.provoked > 0 && dPlayer < 10)) || (atThrone && dPlayer > 2.8);
    const tx = chaseKing ? 0 : player.position.x;
    const tz = chaseKing ? 0 : player.position.z;
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const reach = chaseKing ? dThrone - THRONE_RADIUS - this.def.radius : dPlayer - 0.55 - this.def.radius;
    const ranged = this.kind === "hunter";
    const inRange = ranged ? (chaseKing ? dThrone < this.def.range : dPlayer < this.def.range) && Math.hypot(pos.x, pos.z) < ARENA_RADIUS - 1 : reach < this.def.range * 0.7;
    let walking = 0;
    const face = (x: number, z: number, rate = 10) => {
      const want = Math.atan2(x, z);
      const cur = this.rig.root.rotation.y;
      this.rig.root.rotation.y = cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur)) * Math.min(1, dt * rate);
    };

    if (this.state === "stun") {
      this.t -= dt;
      if (this.t <= 0) this.state = "move";
    } else if (this.state === "move") {
      face(dx, dz);
      if (this.kind === "boss" && this.special <= 0) this.bossSpecial(world, dPlayer, dx, dz);
      else if (inRange && this.cooldown <= 0) {
        this.state = "windup";
        this.t = 0;
        this.onKing = chaseKing;
        this.aimPoint.set(tx, 0, tz);
        if (this.def.area) {
          const f = this.rig.root.rotation.y;
          this.aimPoint.set(pos.x + Math.sin(f) * this.def.range * 0.6, 0, pos.z + Math.cos(f) * this.def.range * 0.6);
          world.effects.telegraph(this.aimPoint, this.def.area, this.def.windup);
        }
      } else if (!inRange) {
        const speed = this.def.speed * (this.enraged ? 1.35 : 1);
        const tx0 = dx / dist;
        const tz0 = dz / dist;
        let mx = tx0;
        let mz = tz0;
        // Safety net: if a crowd (or an obstacle corner) pins the enemy so it
        // barely moves while walking, sidestep for a moment to break free.
        this.stuckT += dt;
        if (this.stuckT >= 0.8) {
          const moved = Math.hypot(pos.x - this.stuckX, pos.z - this.stuckZ);
          if (moved < speed * this.stuckT * 0.35) {
            this.detour = 0.7;
            this.avoidSide = this.avoidSide === 1 ? -1 : 1;
          }
          this.stuckX = pos.x;
          this.stuckZ = pos.z;
          this.stuckT = 0;
        }
        if (this.detour > 0) {
          this.detour -= dt;
          const side = this.avoidSide || 1;
          mx = tz0 * side;
          mz = -tx0 * side;
        }
        // steer around circular obstacles
        for (const o of world.obstacles) {
          if (o.x === 0 && o.z === 0 && chaseKing) continue;
          const ox = o.x - pos.x;
          const oz = o.z - pos.z;
          const d = Math.hypot(ox, oz);
          if (d < 1e-4) continue;
          const clearance = o.r + this.def.radius;
          if (d < clearance + 1.2 && ox * mx + oz * mz > 0) {
            const nx = ox / d;
            const nz = oz / d;
            // Go around the obstacle along a tangent on the side the enemy is already
            // turning toward. Keeping the last side avoids flip-flopping head-on.
            if (this.detour <= 0) {
              const cross = tx0 * nz - tz0 * nx;
              if (Math.abs(cross) > 0.05) this.avoidSide = cross > 0 ? 1 : -1;
            }
            const side = this.avoidSide || 1;
            // Tangent direction plus an outward push so the enemy slides past the
            // obstacle instead of pressing into it (the old version pushed inward).
            mx = side * nz * 1.25 - nx * 0.55;
            mz = -side * nx * 1.25 - nz * 0.55;
          }
        }
        const len = Math.hypot(mx, mz) || 1;
        pos.x += (mx / len) * speed * dt;
        pos.z += (mz / len) * speed * dt;
        walking = 1;
      } else if (ranged && !chaseKing && dPlayer < 3.2) {
        pos.x -= (dx / dist) * this.def.speed * 0.8 * dt;
        pos.z -= (dz / dist) * this.def.speed * 0.8 * dt;
        walking = 1;
      }
    } else if (this.state === "windup") {
      this.t += dt;
      if (!this.def.area) {
        if (!this.onKing) this.aimPoint.set(player.position.x, 0, player.position.z);
        face(this.aimPoint.x - pos.x, this.aimPoint.z - pos.z, 6);
      }
      if (this.t >= this.def.windup) {
        this.strike(world);
        this.state = "recover";
        this.t = 0;
      }
    } else if (this.state === "recover") {
      this.t += dt;
      if (this.t > 0.4) {
        this.state = "move";
        this.cooldown = this.def.cooldown * (this.enraged ? 0.65 : 1);
      }
    } else if (this.state === "charge") {
      this.t += dt;
      if (this.t > 0.8) {
        const f = this.rig.root.rotation.y;
        pos.x += Math.sin(f) * 11 * dt;
        pos.z += Math.cos(f) * 11 * dt;
        walking = 2;
        if (!this.chargeHit && !player.dead && Math.hypot(player.position.x - pos.x, player.position.z - pos.z) < this.def.radius + 0.9) {
          this.chargeHit = true;
          world.damagePlayer(this.damage * 0.9, pos, this);
        }
      } else face(player.position.x - pos.x, player.position.z - pos.z, 5);
      if (this.t > 1.55) {
        this.state = "recover";
        this.t = 0;
      }
    }

    pos.addScaledVector(this.knock, dt);
    this.knock.multiplyScalar(Math.max(0, 1 - dt * 7));
    // enemies walk in through the gates, then stay inside the arena
    const inside = Math.hypot(pos.x, pos.z) <= ARENA_RADIUS;
    CombatSystem.collide(pos, this.def.radius, world.obstacles, inside ? ARENA_RADIUS : ARENA_RADIUS + 3);
    this.animate(walking);
  }

  private bossSpecial(world: World, dPlayer: number, dx: number, dz: number) {
    if (this.hp < this.maxHp * 0.5 && !this.enraged) {
      this.enraged = true;
      world.effects.text(this.position.clone().setY(5), "سرآشپز عصبانی شد!", "#ff6b4a", 1.6);
      world.audio.sfx("anger");
    }
    this.special = this.enraged ? 6 : 8.5;
    if (dPlayer > 4 && dPlayer < 14 && Math.random() < 0.65) {
      this.state = "charge";
      this.t = 0;
      this.chargeHit = false;
      this.rig.root.rotation.y = Math.atan2(dx, dz);
      world.effects.telegraph(this.position, 1.8, 0.8);
      world.effects.text(this.position.clone().setY(5), "حمله!", "#ffd23f", 1.3);
    } else {
      world.effects.text(this.position.clone().setY(5), "شاگردها! بیاین!", "#ffffff", 1.4);
      world.audio.sfx("horn");
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2;
        world.summon(i ? "farmer" : "butcher", this.position.clone().add(new THREE.Vector3(Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5)));
      }
    }
  }

  private strike(world: World) {
    const pos = this.position;
    const player = world.player;
    if (this.kind === "hunter") {
      const from = pos.clone().setY(1.4);
      const to = this.onKing ? new THREE.Vector3(0, 1.9, 0) : player.position.clone().setY(1);
      world.shoot(from, to, this.damage);
      world.audio.sfx("arrow");
      return;
    }
    if (this.def.area) {
      world.effects.ring(this.aimPoint, this.def.area, "#ffb36b");
      world.effects.burst(this.aimPoint.clone().setY(0.2), ["#c9a06b", "#8b6b45", "#ffe0a3"], 30, 7, 0.18);
      world.audio.sfx("slam");
      world.shake(this.kind === "boss" ? 0.7 : 0.4);
      if (!player.dead && Math.hypot(player.position.x - this.aimPoint.x, player.position.z - this.aimPoint.z) < this.def.area + 0.4) world.damagePlayer(this.damage, pos, this);
      if (Math.hypot(this.aimPoint.x, this.aimPoint.z) - THRONE_RADIUS < this.def.area * 0.7) world.damageKing(this.damage * 0.8);
      return;
    }
    if (this.onKing) {
      if (Math.hypot(pos.x, pos.z) - THRONE_RADIUS - this.def.radius < this.def.range) world.damageKing(this.damage);
    } else if (!player.dead) {
      const dx = player.position.x - pos.x;
      const dz = player.position.z - pos.z;
      const a = Math.atan2(dx, dz) - this.rig.root.rotation.y;
      if (Math.hypot(dx, dz) < this.def.range + this.def.radius + 0.35 && Math.cos(a) > 0.3) world.damagePlayer(this.damage, pos, this);
    }
  }

  private animate(walking: number) {
    const r = this.rig;
    const s = Math.sin(this.anim * (walking === 2 ? 18 : this.def.speed * 3.6));
    const m = walking ? 1 : 0;
    r.legL.rotation.x = s * 0.7 * m;
    r.legR.rotation.x = -s * 0.7 * m;
    r.hips.position.y = 0.82 + Math.abs(s) * 0.07 * m + Math.sin(this.anim * 2.5) * 0.012;
    let armL = -s * 0.5 * m;
    let armR = s * 0.25 * m - 0.25;
    let lean = walking === 2 ? 0.5 : 0.06 * m;
    let twist = 0;
    r.head.rotation.set(0, 0, 0);
    if (this.kind === "hunter") armL = -1.35;
    if (this.kind === "soldier") armL = -0.55;
    if (this.state === "windup") {
      const p = Math.min(1, this.t / this.def.windup);
      const e = p * p;
      if (this.kind === "farmer" || this.kind === "soldier") {
        armR = -0.4 + 0.9 * e;
        twist = -0.5 * e;
        lean = -0.12 * e;
      } else if (this.kind === "hunter") {
        armL = -1.55;
        armR = -1.55;
        twist = -0.2;
      } else {
        armR = -0.25 - 2.7 * e;
        if (this.kind === "giant") armL = -2.4 * e;
        lean = -0.25 * e;
      }
    } else if (this.state === "recover") {
      const p = 1 - Math.min(1, this.t / 0.4);
      if (this.kind === "farmer" || this.kind === "soldier") {
        armR = -0.5 - p * 0.7;
        twist = 0.35 * p;
        lean = 0.4 * p;
      } else if (this.kind !== "hunter") {
        armR = -0.25 - 0.6 * p;
        lean = 0.45 * p;
      }
    } else if (this.state === "stun") {
      r.head.rotation.set(0.15, Math.sin(this.anim * 9) * 0.5, Math.sin(this.anim * 7) * 0.25);
      armR = 0.1;
      lean = -0.15;
    } else if (this.state === "charge" && this.t < 0.8) {
      lean = 0.3;
      r.legR.rotation.x = Math.sin(this.anim * 22) * 0.8;
    }
    r.armL.rotation.x = armL;
    r.armR.rotation.x = armR;
    r.hips.rotation.set(lean, twist, s * 0.05 * m);
  }

  dispose() {
    this.rig.root.remove(this.bar);
    disposeTree(this.rig.root);
  }
}
