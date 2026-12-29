export interface PlayerStats {
  damage: number;
  attackSpeed: number;
  maxHp: number;
  moveSpeed: number;
  shield: number;
  special: number;
  crit: number;
  blast: number;
  lifesteal: number;
  kingMaxHp: number;
}

export interface UpgradeDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
  max: number;
}

export const UPGRADES: UpgradeDef[] = [
  { id: "damage", title: "افزایش قدرت شمشیر", desc: "آسیب شمشیر ۲۰٪ بیشتر می‌شود", icon: "⚔️", max: 20 },
  { id: "speed", title: "افزایش سرعت حمله", desc: "ضربه‌ها ۱۲٪ سریع‌تر می‌شوند", icon: "⚡", max: 6 },
  { id: "hp", title: "افزایش سلامتی", desc: "۲۵ واحد سلامتی بیشتر و درمان کامل پیاز", icon: "❤️", max: 12 },
  { id: "move", title: "افزایش سرعت حرکت", desc: "پیاز ۱۰٪ تندتر می‌دود", icon: "👟", max: 5 },
  { id: "shield", title: "تقویت سپر", desc: "سپر آسیب بیشتری را دفع می‌کند", icon: "🛡️", max: 3 },
  { id: "special", title: "ضربه ویژه", desc: "ضربه سنگین و گردباد ۲۵٪ قوی‌تر", icon: "🌪️", max: 10 },
  { id: "crit", title: "افزایش شانس ضربه بحرانی", desc: "۱۰٪ شانس بیشتر برای ضربه دوبرابر", icon: "🎯", max: 6 },
  { id: "blast", title: "انفجار پیازی قوی‌تر", desc: "موج انفجاری بزرگ‌تر و پرقدرت‌تر", icon: "🧅", max: 6 },
  { id: "lifesteal", title: "آب‌پیاز شفابخش", desc: "با شکست هر دشمن کمی درمان می‌شوی", icon: "🧃", max: 4 },
  { id: "king", title: "زره سلطنتی سلطان", desc: "سلامتی سلطان ۵۰ واحد بیشتر و ترمیم می‌شود", icon: "👑", max: 10 },
];

export class UpgradeManager {
  levels: Record<string, number> = {};

  reset(levels: Record<string, number> = {}) {
    this.levels = { ...levels };
  }

  stats(): PlayerStats {
    const l = (id: string) => this.levels[id] ?? 0;
    return {
      damage: 1 + l("damage") * 0.2,
      attackSpeed: 1 + l("speed") * 0.12,
      maxHp: 100 + l("hp") * 25,
      moveSpeed: 5.6 * (1 + l("move") * 0.1),
      shield: Math.min(0.97, 0.78 + l("shield") * 0.065),
      special: 1 + l("special") * 0.25,
      crit: 0.1 + l("crit") * 0.1,
      blast: 1 + l("blast") * 0.18,
      lifesteal: l("lifesteal") * 3,
      kingMaxHp: 200 + l("king") * 50,
    };
  }

  roll(): (UpgradeDef & { level: number })[] {
    const pool = UPGRADES.filter((u) => (this.levels[u.id] ?? 0) < u.max);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 3).map((u) => ({ ...u, level: (this.levels[u.id] ?? 0) + 1 }));
  }

  take(id: string) {
    this.levels[id] = (this.levels[id] ?? 0) + 1;
  }
}
