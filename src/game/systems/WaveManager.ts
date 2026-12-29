import type { EnemyKind } from "../models/humans";

const MAX_ALIVE = 18;

export class WaveManager {
  wave = 0;
  private queue: EnemyKind[] = [];
  private timer = 0;
  active = false;

  get isBossWave() {
    return this.wave > 0 && this.wave % 5 === 0;
  }

  get pending() {
    return this.queue.length;
  }

  get hpScale() {
    return 1 + (this.wave - 1) * 0.11 + Math.max(0, this.wave - 10) * 0.05;
  }

  get damageScale() {
    return 1 + (this.wave - 1) * 0.06;
  }

  start(wave: number) {
    this.wave = wave;
    this.active = true;
    this.timer = 1.6;
    const unlocked: [EnemyKind, number, number][] = [
      ["farmer", 1, 5],
      ["butcher", 2, 2.5],
      ["hunter", 3, 2],
      ["soldier", 4, 2.5],
      ["giant", 6, 0.8],
    ];
    const pool = unlocked.filter(([, from]) => wave >= from);
    const total = pool.reduce((s, [, , w]) => s + w, 0);
    let count = Math.min(40, Math.round(3 + wave * 1.7));
    if (this.isBossWave) count = Math.round(count * 0.55);
    this.queue = [];
    for (let i = 0; i < count; i++) {
      let r = Math.random() * total;
      const pick = pool.find(([, , w]) => (r -= w) <= 0) ?? pool[0];
      this.queue.push(pick[0]);
    }
    // always introduce the newly unlocked enemy type
    const fresh = unlocked.find(([, from]) => from === wave);
    if (fresh && wave > 1) this.queue[Math.min(2, this.queue.length - 1)] = fresh[0];
    if (this.isBossWave) this.queue.splice(Math.min(3, this.queue.length), 0, "boss");
  }

  /** Returns the enemy kinds that should spawn this frame (a small squad from one gate). */
  update(dt: number, alive: number): EnemyKind[] {
    if (!this.active || !this.queue.length) return [];
    this.timer -= dt;
    if (alive === 0 && this.timer > 1) this.timer = 1;
    if (this.timer > 0 || alive >= MAX_ALIVE) return [];
    const size = Math.min(this.queue.length, 1 + Math.floor(Math.random() * Math.min(3, 1 + this.wave / 3)));
    this.timer = Math.max(1.4, 4.2 - this.wave * 0.18);
    return this.queue.splice(0, size);
  }

  stop() {
    this.active = false;
    this.queue = [];
  }
}
