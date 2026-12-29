import * as THREE from "three";
import type { Obstacle } from "../world/Environment";
import type { World } from "../entities/World";
import type { Enemy } from "../entities/EnemyAI";
import { Part, box, cone, cyl, disposeTree } from "../models/builder";
import { fa } from "../fa";

interface Strike {
  facing: number;
  radius: number;
  arc: number;
  damage: number;
  knockback: number;
  heavy: boolean;
  stun?: number;
  noEnergy?: boolean;
}

interface Arrow { mesh: THREE.Mesh; vel: THREE.Vector3; damage: number; life: number }

export class CombatSystem {
  private arrows: Arrow[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  /** Circle collision against static obstacles and the arena boundary. */
  static collide(pos: THREE.Vector3, radius: number, obstacles: Obstacle[], arena: number) {
    for (const o of obstacles) {
      const dx = pos.x - o.x;
      const dz = pos.z - o.z;
      const min = o.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        pos.x = o.x + (dx / d) * min;
        pos.z = o.z + (dz / d) * min;
      }
    }
    const d = Math.hypot(pos.x, pos.z);
    if (d > arena) {
      pos.x *= arena / d;
      pos.z *= arena / d;
    }
  }

  /** Push overlapping bodies apart. */
  static separate(world: World) {
    const list = world.enemies.filter((e) => e.alive);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const min = a.def.radius + b.def.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01;
        const push = (min - d) / (a.def.mass + b.def.mass);
        a.position.x -= (dx / d) * push * b.def.mass;
        a.position.z -= (dz / d) * push * b.def.mass;
        b.position.x += (dx / d) * push * a.def.mass;
        b.position.z += (dz / d) * push * a.def.mass;
      }
      const p = world.player;
      if (p.dead || p.invulnerable) continue;
      const dx = p.position.x - a.position.x;
      const dz = p.position.z - a.position.z;
      const min = a.def.radius + 0.5;
      const d = Math.hypot(dx, dz);
      if (d < min && d > 0.001) {
        const push = min - d;
        const share = a.def.mass / (a.def.mass + 1.5);
        p.position.x += (dx / d) * push * share;
        p.position.z += (dz / d) * push * share;
        a.position.x -= (dx / d) * push * (1 - share);
        a.position.z -= (dz / d) * push * (1 - share);
      }
    }
  }

  static nearest(world: World, from: THREE.Vector3, range: number): Enemy | null {
    let best: Enemy | null = null;
    let bestD = range;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.position.x - from.x, e.position.z - from.z) - e.def.radius;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  /** The player's melee / area attacks. */
  static strike(world: World, s: Strike) {
    const player = world.player;
    let hits = 0;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      const dx = e.position.x - player.position.x;
      const dz = e.position.z - player.position.z;
      const d = Math.hypot(dx, dz);
      if (d > s.radius + e.def.radius) continue;
      if (s.arc < Math.PI * 2 && d > 1.1) {
        const diff = Math.atan2(Math.sin(Math.atan2(dx, dz) - s.facing), Math.cos(Math.atan2(dx, dz) - s.facing));
        if (Math.abs(diff) > s.arc / 2 + 0.15) continue;
      }
      const crit = Math.random() < player.stats.crit;
      const amount = s.damage * (crit ? 2 : 1) * (0.9 + Math.random() * 0.2);
      const r = e.takeHit(amount, player.position, s.knockback, s.stun ?? 0, s.heavy);
      hits++;
      const at = e.position.clone().setY(e.rig.height * 0.7);
      world.effects.burst(at, crit ? ["#ffd23f", "#ffffff"] : ["#ffffff", "#ff8a5c"], crit ? 14 : 7, 5, 0.1);
      world.effects.text(at.setY(e.rig.height + 0.2), r.blocked ? `سپر! ${fa(r.dealt)}` : crit ? `بحرانی! ${fa(r.dealt)}` : fa(r.dealt), r.blocked ? "#b8c4d6" : crit ? "#ffd23f" : "#ffffff", crit ? 1.15 : 0.85);
      world.audio.sfx(r.blocked ? "block" : crit ? "crit" : "hit");
      if (r.killed) world.onEnemyKilled(e);
    }
    if (hits) {
      if (!s.noEnergy) player.energy = Math.min(100, player.energy + 5 + hits * 2);
      if (s.heavy) world.shake(0.2);
      else world.shake(0.08);
    }
  }

  shoot(from: THREE.Vector3, target: THREE.Vector3, damage: number) {
    const mesh = new Part()
      .add(cyl(0.035, 0.035, 0.9, 6), "#8b5a2b", { r: [Math.PI / 2, 0, 0] })
      .add(cone(0.09, 0.24, 6), "#dfe8f2", { p: [0, 0, 0.55], r: [Math.PI / 2, 0, 0] })
      .add(box(0.2, 0.02, 0.22, 0.005), "#e63946", { p: [0, 0, -0.42] })
      .build();
    mesh.position.copy(from);
    mesh.lookAt(target);
    const vel = target.clone().sub(from).normalize().multiplyScalar(13);
    this.scene.add(mesh);
    this.arrows.push({ mesh, vel, damage, life: 1.6 });
  }

  update(dt: number, world: World) {
    this.arrows = this.arrows.filter((a) => {
      a.life -= dt;
      a.mesh.position.addScaledVector(a.vel, dt);
      const p = a.mesh.position;
      let done = a.life <= 0 || p.y < 0;
      const player = world.player;
      if (!done && !player.dead && !player.invulnerable && Math.hypot(p.x - player.position.x, p.z - player.position.z) < 0.75) {
        world.damagePlayer(a.damage, p.clone().sub(a.vel), null);
        done = true;
      } else if (!done && Math.hypot(p.x, p.z) < 1.1 && p.y < 3.2) {
        world.damageKing(a.damage * 0.7);
        done = true;
      }
      if (done) this.remove(a);
      return !done;
    });
  }

  private remove(a: Arrow) {
    this.scene.remove(a.mesh);
    disposeTree(a.mesh);
  }

  clear() {
    this.arrows.forEach((a) => this.remove(a));
    this.arrows = [];
  }
}
