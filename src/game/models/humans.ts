import * as THREE from "three";
import { Part, box, capsule, cone, cyl, group, materialsOf, sphere, toonMaterial, torus } from "./builder";

export type EnemyKind = "farmer" | "butcher" | "hunter" | "soldier" | "giant" | "boss";

export interface HumanRig {
  root: THREE.Group;
  hips: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  height: number;
}

interface Look {
  skin: string;
  shirt: string;
  pants: string;
  boots: string;
  hair: string;
  bulk: number;
  scale: number;
}

const LOOKS: Record<EnemyKind, Look> = {
  farmer: { skin: "#f0b98d", shirt: "#d8573a", pants: "#3f6fb5", boots: "#5a3a22", hair: "#8a4b22", bulk: 1, scale: 0.98 },
  butcher: { skin: "#f2a98a", shirt: "#e9e4da", pants: "#4a4a55", boots: "#2d2a2a", hair: "#231815", bulk: 1.28, scale: 1.05 },
  hunter: { skin: "#d99a6c", shirt: "#3f7d3a", pants: "#6b4a2b", boots: "#3b2616", hair: "#5b2e12", bulk: 0.9, scale: 1 },
  soldier: { skin: "#e6b08a", shirt: "#8d99ae", pants: "#394259", boots: "#2b2d36", hair: "#33200f", bulk: 1.08, scale: 1.06 },
  giant: { skin: "#c98f6d", shirt: "#7a5a3a", pants: "#4d3b2c", boots: "#2e2018", hair: "#3a2a20", bulk: 1.45, scale: 1.55 },
  boss: { skin: "#eaa383", shirt: "#f7f4ee", pants: "#2b2b33", boots: "#18151a", hair: "#1b1010", bulk: 1.4, scale: 2.05 },
};

/** Builds a detailed cartoon human; every joint is merged into a single mesh. */
export function createHuman(kind: EnemyKind): HumanRig {
  const L = LOOKS[kind];
  const B = L.bulk;
  const root = new THREE.Group();
  const inner = group(root);
  inner.scale.setScalar(L.scale);
  const mat = toonMaterial();
  const metal = toonMaterial({ metal: true });
  const hips = group(inner, [0, 0.82, 0]);
  const heavy = kind === "giant" || kind === "boss";

  // torso
  const torso = new Part()
    .add(capsule(0.3, 0.3), L.shirt, { p: [0, 0.34, 0], s: [B, 1, 0.8 * B] })
    .add(sphere(0.3), L.pants, { p: [0, 0.03, 0], s: [B * 0.98, 0.6, 0.8 * B] })
    .add(torus(0.29, 0.04), "#4a2a14", { p: [0, 0.13, 0], r: [Math.PI / 2, 0, 0], s: [B, 0.8 * B, 1] })
    .add(box(0.12, 0.09, 0.05), "#d9b13b", { p: [0, 0.13, 0.25 * B] })
    .add(cyl(0.09, 0.11, 0.14), L.skin, { p: [0, 0.76, 0] });
  if (kind === "farmer") {
    torso.add(box(0.36, 0.34, 0.06), L.pants, { p: [0, 0.34, 0.22] });
    for (const s of [-1, 1]) {
      torso.add(box(0.07, 0.34, 0.04, 0.01), L.pants, { p: [s * 0.15, 0.6, 0.2], r: [-0.35, 0, 0] });
      torso.add(sphere(0.03, 8, 6), "#ffd23f", { p: [s * 0.13, 0.47, 0.265] });
    }
    for (let i = 0; i < 3; i++) torso.add(box(0.5 * B, 0.025, 0.02, 0.005), "#f6c28b", { p: [0, 0.56 + i * 0.07, 0.19] });
  }
  if (kind === "butcher") {
    torso.add(box(0.5, 0.72, 0.06), "#fdfdfd", { p: [0, 0.16, 0.3] });
    torso.add(sphere(0.08, 8, 6), "#b3202b", { p: [0.1, 0.2, 0.33], s: [1, 1.3, 0.2] });
    torso.add(sphere(0.05, 8, 6), "#b3202b", { p: [-0.12, 0.04, 0.33], s: [1.4, 1, 0.2] });
    torso.add(sphere(0.035, 8, 6), "#b3202b", { p: [-0.05, 0.38, 0.33], s: [1, 1, 0.2] });
  }
  if (kind === "hunter") {
    torso.add(box(0.08, 0.8, 0.05, 0.02), "#4a2a14", { p: [0, 0.35, 0.24], r: [0, 0, 0.75] });
    torso.add(cyl(0.11, 0.09, 0.55, 10), "#6d3b1c", { p: [0.14, 0.45, -0.32], r: [0, 0, -0.4] });
    for (let i = 0; i < 4; i++) torso.add(cone(0.05, 0.14, 6), i % 2 ? "#e63946" : "#f1f1f1", { p: [0.22 + i * 0.045, 0.78 + (i % 2) * 0.04, -0.32], r: [0, 0, -0.4] });
  }
  if (kind === "soldier") {
    torso.add(box(0.62, 0.48, 0.48, 0.14), "#b8c4d6", { p: [0, 0.45, 0] });
    torso.add(box(0.2, 0.42, 0.02, 0.005), "#c1272d", { p: [0, 0.22, 0.26] });
    torso.add(sphere(0.07, 8, 8), "#ffd23f", { p: [0, 0.5, 0.25], s: [1, 1, 0.4] });
  }
  if (kind === "giant") {
    for (const s of [-1, 1]) torso.add(sphere(0.2), L.skin, { p: [s * 0.18, 0.54, 0.18], s: [1.1, 0.8, 0.7] });
    torso.add(box(0.12, 0.85, 0.06, 0.02), "#3b2616", { p: [0, 0.4, 0.34], r: [0, 0, -0.7] });
    torso.add(cone(0.08, 0.22, 6), "#ece4cf", { p: [-0.52, 0.68, 0], r: [0, 0, 0.7] });
    torso.add(sphere(0.22), "#5a5a66", { p: [-0.42, 0.58, 0], s: [1.1, 0.8, 1.1] });
  }
  if (kind === "boss") {
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) torso.add(sphere(0.035, 8, 8), "#d62839", { p: [s * 0.13, 0.25 + i * 0.12, 0.325] });
    torso.add(box(0.62, 0.5, 0.05), "#c1121f", { p: [0, -0.05, 0.34] });
    torso.add(torus(0.17, 0.05, Math.PI * 2, 20), "#c1121f", { p: [0, 0.72, 0.02], r: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) torso.add(sphere(0.19), "#ffc52e", { p: [s * 0.46, 0.64, 0], s: [1.15, 0.55, 1.1] });
  }
  hips.add(torso.build(mat));
  if (kind === "boss") {
    const cape = new THREE.CylinderGeometry(0.42, 0.75, 1.35, 20, 1, true, Math.PI * 0.6, Math.PI * 0.8);
    hips.add(new Part().add(cape, "#8b0f1a", { p: [0, 0.02, -0.08] }).build(toonMaterial({ side: THREE.DoubleSide }), false));
  }

  // head
  const head = group(hips, [0, 1.05, 0]);
  const h = new Part()
    .add(sphere(0.3, 28, 22), L.skin, { s: [1, 1.04, 0.95] })
    .add(sphere(0.075), L.skin, { p: [0, -0.02, 0.3], s: [1, 1.1, 1.1] });
  for (const s of [-1, 1]) {
    h.add(sphere(0.07, 10, 8), L.skin, { p: [s * 0.29, 0, 0], s: [0.55, 1, 0.8] });
    h.add(sphere(0.066, 12, 10), "#ffffff", { p: [s * 0.11, 0.06, 0.255], s: [1, 1, 0.55] });
    h.add(sphere(0.034, 10, 8), "#201014", { p: [s * 0.1, 0.052, 0.29], s: [1, 1.1, 0.5] });
    h.add(box(0.14, 0.045, 0.05, 0.015), L.hair, { p: [s * 0.11, 0.145, 0.27], r: [0, 0, s * 0.38] });
  }
  h.add(box(0.17, 0.065, 0.04, 0.02), "#4a0d12", { p: [0, -0.14, 0.26] });
  h.add(box(0.13, 0.022, 0.02, 0.005), "#fff5dd", { p: [0, -0.118, 0.283] });
  if (kind === "farmer") {
    h.add(cyl(0.52, 0.52, 0.05, 28), "#e9c46a", { p: [0, 0.2, 0], r: [-0.08, 0, 0] })
      .add(cyl(0.24, 0.3, 0.24, 20), "#f0d17c", { p: [0, 0.32, -0.01] })
      .add(cyl(0.305, 0.31, 0.07, 20), "#b23a2b", { p: [0, 0.25, -0.01] })
      .add(cyl(0.012, 0.012, 0.3, 5), "#d4a017", { p: [0.14, -0.16, 0.34], r: [1.2, 0, -0.6] });
  } else if (kind === "butcher") {
    h.add(sphere(0.31), L.hair, { p: [0, 0.02, -0.07], s: [1.04, 0.85, 0.9] });
    h.add(sphere(0.27), L.skin, { p: [0, 0.14, 0], s: [1, 0.75, 1] });
    for (const s of [-1, 1]) h.add(capsule(0.04, 0.13), L.hair, { p: [s * 0.09, -0.075, 0.3], r: [0, 0, Math.PI / 2 + s * 0.35] });
  } else if (kind === "hunter") {
    h.add(sphere(0.33, 24, 14), "#2d5a27", { p: [0, 0.1, -0.05], s: [1.04, 0.85, 1.05] })
      .add(cone(0.2, 0.42, 14), "#2d5a27", { p: [0, 0.3, -0.18], r: [-0.9, 0, 0] })
      .add(cone(0.035, 0.36, 5), "#e63946", { p: [0.27, 0.36, -0.05], r: [-0.5, 0, -0.5] })
      .add(sphere(0.2), L.hair, { p: [0, -0.17, 0.1], s: [1.1, 0.55, 1] });
  } else if (kind === "soldier") {
    h.add(new THREE.SphereGeometry(0.335, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), "#aab7c9", { p: [0, 0.03, 0] })
      .add(torus(0.325, 0.03), "#6c7a91", { p: [0, 0.14, 0], r: [Math.PI / 2, 0, 0] })
      .add(box(0.06, 0.18, 0.06), "#aab7c9", { p: [0, 0.1, 0.31] })
      .add(box(0.08, 0.18, 0.4, 0.03), "#c1272d", { p: [0, 0.4, -0.03] });
  } else if (kind === "giant") {
    h.add(sphere(0.24), L.hair, { p: [0, -0.2, 0.09], s: [1.15, 0.8, 1] })
      .add(torus(0.035, 0.012), "#ffc52e", { p: [0, -0.07, 0.34] })
      .add(box(0.1, 0.02, 0.03, 0.005), "#8a4a3a", { p: [0.1, 0.22, 0.25], r: [0, 0, 0.8] });
  } else {
    h.add(cyl(0.22, 0.22, 0.26, 24), "#ffffff", { p: [0, 0.37, 0] });
    for (let i = 0; i < 6; i++) h.add(sphere(0.15), "#ffffff", { p: [Math.sin(i) * 0.14, 0.53, Math.cos(i) * 0.14] });
    h.add(sphere(0.16), "#ffffff", { p: [0, 0.58, 0] });
    for (const s of [-1, 1]) h.add(capsule(0.04, 0.2), L.hair, { p: [s * 0.13, -0.08, 0.3], r: [0, 0, Math.PI / 2 - s * 0.5] });
    h.add(cone(0.07, 0.18, 8), L.hair, { p: [0, -0.28, 0.22], r: [Math.PI, 0, 0] });
  }
  head.add(h.build(mat));

  // arms
  const armX = 0.34 * B + 0.06;
  const makeArm = (s: number) => {
    const g = group(hips, [s * armX, 0.58, 0]);
    const sleeve = heavy && kind === "giant" ? L.skin : L.shirt;
    const p = new Part()
      .add(sphere(0.13 * B), sleeve)
      .add(capsule(0.095 * B, 0.2), sleeve, { p: [s * 0.02, -0.18, 0] })
      .add(capsule(0.08 * B, 0.2), L.skin, { p: [s * 0.02, -0.45, 0.02] })
      .add(sphere(0.11 * B), kind === "soldier" || kind === "giant" ? "#5a3a22" : L.skin, { p: [s * 0.02, -0.64, 0.03] });
    g.add(p.build(mat));
    g.rotation.z = s * (B > 1.2 ? 0.22 : 0.1);
    return g;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // weapons held in the right hand, pointing forward (+z)
  const hand = group(armR, [0.02, -0.64, 0.03]);
  if (kind === "farmer") {
    const w = new Part()
      .add(cyl(0.035, 0.035, 1.5, 8), "#8b5a2b", { p: [0, 0, 0.35], r: [Math.PI / 2, 0, 0] })
      .add(box(0.38, 0.05, 0.05, 0.01), "#9aa0a8", { p: [0, 0, 1.1] });
    for (const x of [-0.16, 0, 0.16]) w.add(cone(0.03, 0.36, 6), "#c8ced6", { p: [x, 0, 1.3], r: [Math.PI / 2, 0, 0] });
    hand.add(w.build(mat));
  } else if (kind === "butcher") {
    hand.add(new Part()
      .add(cyl(0.045, 0.045, 0.28, 8), "#4a2a14", { p: [0, 0, 0.04], r: [Math.PI / 2, 0, 0] })
      .add(box(0.05, 0.42, 0.55, 0.015), "#cfd8e3", { p: [0, 0.1, 0.46] })
      .add(box(0.052, 0.08, 0.5, 0.01), "#a11d28", { p: [0, -0.1, 0.46] })
      .build(metal));
  } else if (kind === "hunter") {
    const bow = group(armL, [-0.02, -0.64, 0.1]);
    bow.add(new Part()
      .add(torus(0.55, 0.035, Math.PI * 0.8), "#7a4a21", { r: [0, -Math.PI / 2, -Math.PI * 0.4], p: [0, 0, -0.4] })
      .add(cyl(0.006, 0.006, 1.04, 4), "#eeeeee", { p: [0, 0, -0.23] })
      .build(mat));
  } else if (kind === "soldier") {
    hand.add(new Part()
      .add(cyl(0.03, 0.03, 1.8, 8), "#6d4523", { p: [0, 0, 0.4], r: [Math.PI / 2, 0, 0] })
      .add(cone(0.09, 0.34, 4), "#dfe8f2", { p: [0, 0, 1.45], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.4] })
      .add(cone(0.08, 0.2, 8), "#c1272d", { p: [0, -0.06, 1.2], r: [Math.PI, 0, 0] })
      .build(metal));
    const sh = group(armL, [-0.1, -0.45, 0.16]);
    sh.add(new Part()
      .add(box(0.55, 0.72, 0.08, 0.04), "#c1272d")
      .add(box(0.1, 0.72, 0.02, 0.005), "#ffd23f", { p: [0, 0, 0.05] })
      .add(box(0.55, 0.1, 0.02, 0.005), "#ffd23f", { p: [0, 0.08, 0.052] })
      .add(sphere(0.1), "#aab7c9", { p: [0, 0.08, 0.07], s: [1, 1, 0.6] })
      .build(mat));
  } else if (kind === "giant") {
    const w = new Part()
      .add(cyl(0.2, 0.07, 1.15, 10), "#7b4b26", { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0] })
      .add(sphere(0.2), "#7b4b26", { p: [0, 0, 1.08] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      w.add(cone(0.05, 0.16, 6), "#c8ced6", { p: [Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0.9 + (i % 2) * 0.16], r: [0, 0, a - Math.PI / 2] });
    }
    hand.add(w.build(mat));
  } else {
    hand.add(new Part()
      .add(cyl(0.05, 0.05, 0.34, 8), "#2a1a12", { p: [0, 0, 0.04], r: [Math.PI / 2, 0, 0] })
      .add(box(0.05, 0.3, 1.05, 0.015), "#e3ecf5", { p: [0, 0.05, 0.74] })
      .add(cone(0.15, 0.3, 4), "#e3ecf5", { p: [0, 0.05, 1.4], r: [Math.PI / 2, 0, 0], s: [0.18, 1, 1] })
      .add(box(0.1, 0.36, 0.08, 0.02), "#ffc52e", { p: [0, 0.04, 0.2] })
      .build(metal));
    const pan = group(armL, [-0.02, -0.64, 0.1]);
    pan.add(new Part()
      .add(cyl(0.33, 0.27, 0.1, 24), "#33343c", { p: [0, 0, 0.55], r: [Math.PI / 2, 0, 0] })
      .add(torus(0.33, 0.028), "#70727e", { p: [0, 0, 0.6] })
      .add(box(0.08, 0.05, 0.4), "#1c1c22", { p: [0, 0, 0.14] })
      .build(metal));
  }

  // legs
  const makeLeg = (s: number) => {
    const g = group(hips, [s * 0.16 * B, -0.02, 0]);
    g.add(new Part()
      .add(capsule(0.12 * B, 0.44), L.pants, { p: [0, -0.32, 0] })
      .add(cyl(0.13 * B, 0.14 * B, 0.22), L.boots, { p: [0, -0.64, 0] })
      .add(sphere(0.15 * B), L.boots, { p: [0, -0.73, 0.08], s: [1, 0.65, 1.45] })
      .build(mat));
    return g;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  return { root, hips, head, armL, armR, legL, legR, materials: materialsOf(root), height: 2.3 * L.scale };
}
