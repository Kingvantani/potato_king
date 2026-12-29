import * as THREE from "three";
import { Face } from "./face";
import { Part, box, capsule, cone, cyl, group, sphere, toonMaterial, torus, type V3 } from "./builder";

const GOLD = "#ffc52e";
const lerpColor = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));

export interface FruitRig {
  root: THREE.Group;
  body: THREE.Group;
  face: Face;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
}

function glove(part: Part, y: number, color = "#ffffff") {
  part.add(sphere(0.15), color, { p: [0, y, 0], s: [1, 0.95, 0.9] });
  part.add(sphere(0.065, 10, 8), color, { p: [0.11, y + 0.04, 0.06] });
  part.add(torus(0.09, 0.04), color, { p: [0, y + 0.13, 0], r: [Math.PI / 2, 0, 0] });
}

function arm(parent: THREE.Object3D, pos: V3, limbColor: string, gloveColor?: string) {
  const g = group(parent, pos);
  const p = new Part().add(capsule(0.09, 0.36), limbColor, { p: [0, -0.24, 0] });
  glove(p, -0.55, gloveColor);
  g.add(p.build());
  return g;
}

function leg(parent: THREE.Object3D, pos: V3, limbColor: string, shoe: string, buckle = false) {
  const g = group(parent, pos);
  const p = new Part()
    .add(capsule(0.11, 0.26), limbColor, { p: [0, -0.2, 0] })
    .add(sphere(0.19), shoe, { p: [0, -0.44, 0.09], s: [1, 0.68, 1.4] })
    .add(cyl(0.135, 0.14, 0.12), shoe, { p: [0, -0.36, 0] });
  if (buckle) p.add(box(0.13, 0.07, 0.05, 0.02), GOLD, { p: [0, -0.37, 0.33], r: [-0.6, 0, 0] });
  g.add(p.build());
  return g;
}

export function createCrown(): THREE.Group {
  const g = new THREE.Group();
  const p = new Part()
    .add(cyl(0.46, 0.4, 0.24, 28, true), GOLD, { p: [0, 0.12, 0] })
    .add(torus(0.4, 0.045, Math.PI * 2, 32), "#e8a012", { p: [0, 0.01, 0], r: [Math.PI / 2, 0, 0] })
    .add(torus(0.455, 0.032, Math.PI * 2, 32), "#ffe27a", { p: [0, 0.23, 0], r: [Math.PI / 2, 0, 0] });
  const jewels = ["#2fd4ff", "#ff2e63", "#42e86b"];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.sin(a) * 0.45;
    const z = Math.cos(a) * 0.45;
    p.add(cone(0.11, 0.32, 8), GOLD, { p: [x, 0.38, z] });
    p.add(sphere(0.055, 10, 8), "#fff4b8", { p: [x, 0.56, z] });
    p.add(sphere(0.065, 8, 6), jewels[i % 3], { p: [Math.sin(a) * 0.44, 0.12, Math.cos(a) * 0.44] });
  }
  const mat = toonMaterial({ metal: true, side: THREE.DoubleSide });
  mat.emissive.set("#5a3600");
  g.add(p.build(mat));
  g.add(new Part().add(sphere(0.38), "#a3123a", { p: [0, 0.1, 0], s: [1, 0.55, 1] }).build(undefined, false));
  return g;
}

const TOMATO = { rx: 0.98, ry: 0.82, rz: 0.9 };

export function createTomato(): FruitRig & { crownSlot: THREE.Group } {
  const root = new THREE.Group();
  const body = group(root, [0, 1.3, 0]);

  const geo = sphere(1, 72, 48);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const theta = Math.atan2(v.x, v.z);
    const front = Math.pow(Math.max(0, Math.cos(theta)), 3);
    const lobes = 1 + 0.045 * Math.abs(Math.cos(theta * 3.5)) * (1 - front) * (1 - v.y * v.y);
    const dimple = v.y > 0.75 ? 1 - (v.y - 0.75) * 0.35 : 1;
    pos.setXYZ(i, v.x * TOMATO.rx * lobes, v.y * TOMATO.ry * dimple, v.z * TOMATO.rz * lobes);
  }
  geo.computeVertexNormals();
  body.add(
    new Part()
      .add(geo, (p) => {
        const c = lerpColor("#b8101c", "#f22b24", (p.y + 0.8) / 1.1);
        return c.lerp(new THREE.Color("#ff6b3d"), THREE.MathUtils.clamp((p.y - 0.35) * 1.2, 0, 0.6));
      })
      .build(),
  );

  // glossy highlight
  const gloss = new THREE.Mesh(sphere(0.13), new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.45, depthWrite: false }));
  gloss.position.set(-0.55, 0.45, 0.6);
  gloss.scale.set(1, 1.5, 0.3);
  gloss.lookAt(-1.6, 1.6, 2);
  body.add(gloss);

  const top = new Part().add(cyl(0.06, 0.09, 0.3, 10), "#3d7a1f", { p: [0, 0.82, -0.05], r: [0.2, 0, 0.15] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    top.add(cone(0.14, 0.62, 6), i % 2 ? "#46a02a" : "#2f8a22", {
      p: [Math.sin(a) * 0.34, 0.73, Math.cos(a) * 0.34],
      r: [Math.cos(a) * 1.85, 0, -Math.sin(a) * 1.85],
      s: [1, 1, 0.35],
    });
  }
  body.add(top.build());

  // royal cape with ermine collar
  const cape = new THREE.CylinderGeometry(0.82, 1.22, 1.2, 36, 6, true, Math.PI * 0.55, Math.PI * 0.9);
  const cp = cape.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const a = Math.atan2(cp.getX(i), cp.getZ(i));
    const wave = 1 + Math.sin(a * 14) * 0.035 * (0.6 - cp.getY(i));
    cp.setXYZ(i, cp.getX(i) * wave, cp.getY(i), cp.getZ(i) * wave);
  }
  cape.computeVertexNormals();
  body.add(new Part().add(cape, (p) => (p.y < -0.45 ? "#ffd04a" : "#6b1fa8"), { p: [0, -0.35, -0.12] }).build(toonMaterial({ side: THREE.DoubleSide }), false));
  const collar = new Part().add(torus(0.83, 0.14, Math.PI * 1.25, 40), "#fffaf0", { p: [0, -0.3, -0.04], r: [Math.PI / 2, 0, Math.PI * 0.875] });
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * 0.875 + (i / 8) * Math.PI * 1.25;
    collar.add(sphere(0.035, 6, 6), "#20141c", { p: [Math.cos(a) * 0.93, -0.22, Math.sin(a) * 0.93 - 0.04], s: [1, 1.8, 1] });
  }
  body.add(collar.build());
  body.add(new Part().add(sphere(0.11), GOLD, { p: [0, -0.62, 0.72] }).add(sphere(0.055), "#2fd4ff", { p: [0, -0.62, 0.81] }).build());

  const face = new Face({
    surfaceZ: (x, y) => TOMATO.rz * Math.sqrt(Math.max(0, 1 - (x / TOMATO.rx) ** 2 - (y / TOMATO.ry) ** 2)),
    eyeX: 0.31,
    eyeY: 0.17,
    eyeR: 0.19,
    mouthY: -0.26,
    mouthW: 0.3,
    browColor: "#4a0a10",
    cheeks: true,
  });
  body.add(face.root);

  const armL = arm(body, [-0.92, -0.1, 0.05], "#e0241f");
  const armR = arm(body, [0.92, -0.1, 0.05], "#e0241f");
  armL.rotation.z = -0.45;
  armR.rotation.z = 0.45;
  const legL = leg(root, [-0.38, 0.62, 0.05], "#e0241f", "#4b1b7a", true);
  const legR = leg(root, [0.38, 0.62, 0.05], "#e0241f", "#4b1b7a", true);
  const crownSlot = group(body, [0, 0.82, 0]);
  return { root, body, face, armL, armR, legL, legR, crownSlot };
}

export function createPineapple(): FruitRig {
  const root = new THREE.Group();
  const body = group(root, [0, 1.25, 0]);
  const geo = sphere(1, 96, 72);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * 0.56, pos.getY(i) * 0.78, pos.getZ(i) * 0.53);
  geo.computeVertexNormals();
  const bumps = new Part().add(geo, (p) => {
    const a = Math.atan2(p.x, p.z);
    const l1 = Math.abs(Math.sin(a * 5 + p.y * 9));
    const l2 = Math.abs(Math.sin(a * 5 - p.y * 9));
    return Math.min(l1, l2) < 0.2 ? "#a8641a" : lerpColor("#f7a81b", "#ffd83a", p.y + 0.5);
  });
  body.add(bumps.build());
  const leaves = new Part();
  for (let ring = 0; ring < 3; ring++) {
    const n = 8 - ring * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.4;
      const tilt = 0.85 - ring * 0.32;
      leaves.add(cone(0.11, 0.62, 5), ring % 2 ? "#59a83a" : "#2e7d32", {
        p: [Math.sin(a) * (0.26 - ring * 0.07), 0.86 + ring * 0.15, Math.cos(a) * (0.26 - ring * 0.07)],
        r: [Math.cos(a) * tilt, 0, -Math.sin(a) * tilt],
        s: [1, 1, 0.4],
      });
    }
  }
  body.add(leaves.build());
  body.add(
    new Part()
      .add(cone(0.13, 0.24, 4), "#2b59c3", { p: [-0.12, -0.45, 0.5], r: [0, 0, -Math.PI / 2] })
      .add(cone(0.13, 0.24, 4), "#2b59c3", { p: [0.12, -0.45, 0.5], r: [0, 0, Math.PI / 2] })
      .add(sphere(0.07), "#5a86e8", { p: [0, -0.45, 0.52] })
      .build(),
  );
  const face = new Face({
    surfaceZ: (x, y) => 0.53 * Math.sqrt(Math.max(0, 1 - (x / 0.56) ** 2 - (y / 0.78) ** 2)) + 0.02,
    eyeX: 0.18,
    eyeY: 0.16,
    eyeR: 0.11,
    mouthY: -0.17,
    mouthW: 0.17,
    browColor: "#5a3005",
    cheeks: true,
  });
  body.add(face.root);
  const armL = arm(body, [-0.54, 0, 0], "#e8991a");
  const armR = arm(body, [0.54, 0, 0], "#e8991a");
  armL.rotation.z = -0.35;
  armR.rotation.z = 0.35;
  const legL = leg(root, [-0.24, 0.56, 0], "#e8991a", "#5b3a1e");
  const legR = leg(root, [0.24, 0.56, 0], "#e8991a", "#5b3a1e");
  return { root, body, face, armL, armR, legL, legR };
}

export interface OnionRig extends FruitRig {
  sword: THREE.Group;
  shield: THREE.Group;
  materials?: THREE.MeshStandardMaterial[];
}

const ONION_PROFILE: [number, number][] = [
  [0, -0.62], [0.3, -0.6], [0.56, -0.45], [0.7, -0.18], [0.69, 0.08], [0.56, 0.34], [0.34, 0.54], [0.16, 0.7], [0.07, 0.86], [0.0, 0.93],
];

function onionLathe(scale: number, phiStart = 0, phiLength = Math.PI * 2, maxY = 1) {
  const pts = ONION_PROFILE.filter(([, y]) => y <= maxY).map(([x, y]) => new THREE.Vector2(x * scale, y * (scale * 0.5 + 0.5)));
  const curve = new THREE.SplineCurve(pts);
  return new THREE.LatheGeometry(curve.getPoints(28), Math.max(8, Math.round((40 * phiLength) / (Math.PI * 2))), phiStart, phiLength);
}

export function createOnion(): OnionRig {
  const root = new THREE.Group();
  const body = group(root, [0, 1.05, 0]);

  const skin = new Part().add(onionLathe(1), (p) => {
    const a = Math.atan2(p.x, p.z);
    const stripe = Math.pow(Math.abs(Math.sin(a * 9)), 8);
    const front = Math.pow(Math.max(0, Math.cos(a)), 2);
    const base = lerpColor("#5e1f78", "#a646b8", (p.y + 0.6) / 1.2);
    base.lerp(new THREE.Color("#d98ae0"), stripe * 0.55 * (1 - front * 0.7));
    if (p.y > 0.6) base.lerp(new THREE.Color("#e9c9a0"), (p.y - 0.6) * 3);
    return base;
  });
  // overlapping outer layers
  const layers = new Part()
    .add(onionLathe(1.07, Math.PI * 0.42, Math.PI * 0.5, 0.35), "#7c2a96")
    .add(onionLathe(1.07, Math.PI * 1.08, Math.PI * 0.5, 0.35), "#7c2a96")
    .add(onionLathe(1.05, Math.PI * 0.78, Math.PI * 0.44, 0.55), "#933aa8");
  body.add(skin.build(), layers.build(toonMaterial({ side: THREE.DoubleSide }), false));

  const sprout = new Part();
  [[-0.5, 0.55, "#5cb338"], [0.15, 0.7, "#7ed957"], [0.6, 0.45, "#48992c"]].forEach(([tilt, len, color]) => {
    const t = tilt as number;
    const l = len as number;
    sprout.add(cone(0.09, l, 8), color as string, { p: [-Math.sin(t) * l * 0.45, 0.88 + Math.cos(t) * l * 0.4, 0], r: [0, 0, t], s: [1, 1, 0.45] });
  });
  body.add(sprout.build());

  // belt and warrior headband
  body.add(
    new Part()
      .add(torus(0.65, 0.065, Math.PI * 2, 40), "#6d3b1c", { p: [0, -0.36, 0], r: [Math.PI / 2, 0, 0] })
      .add(box(0.22, 0.17, 0.08), GOLD, { p: [0, -0.36, 0.67] })
      .add(sphere(0.045, 8, 8), "#d81f43", { p: [0, -0.36, 0.72] })
      .add(torus(0.53, 0.055, Math.PI * 2, 40), "#e23d28", { p: [0, 0.38, 0], r: [Math.PI / 2 - 0.08, 0, 0] })
      .add(box(0.1, 0.34, 0.03, 0.01), "#e23d28", { p: [0.15, 0.24, -0.6], r: [-0.5, 0, 0.35] })
      .add(box(0.1, 0.3, 0.03, 0.01), "#e23d28", { p: [-0.08, 0.22, -0.62], r: [-0.6, 0, -0.2] })
      .build(),
  );

  const face = new Face({
    surfaceZ: (x, y) => {
      const r = y > 0.08 ? THREE.MathUtils.lerp(0.69, 0.4, THREE.MathUtils.clamp((y - 0.08) / 0.42, 0, 1)) : y < -0.18 ? 0.66 : 0.7;
      return Math.sqrt(Math.max(0.02, r * r - x * x));
    },
    eyeX: 0.22,
    eyeY: 0.09,
    eyeR: 0.14,
    mouthY: -0.18,
    mouthW: 0.19,
    browColor: "#2c0a3a",
    cheeks: true,
  });
  body.add(face.root);

  const armL = arm(body, [-0.7, -0.08, 0], "#8c35a3", "#f3e6d0");
  const armR = arm(body, [0.7, -0.08, 0], "#8c35a3", "#f3e6d0");

  const sword = group(armR, [0, -0.56, 0.06]);
  const metal = toonMaterial({ metal: true });
  metal.emissive.set("#22303a");
  sword.add(
    new Part()
      .add(box(0.13, 0.04, 0.9, 0.015), "#e8f4ff", { p: [0, 0, 0.66] })
      .add(box(0.03, 0.055, 0.82, 0.01), "#9fc4dd", { p: [0, 0, 0.62] })
      .add(cone(0.085, 0.22, 4), "#e8f4ff", { p: [0, 0, 1.21], r: [Math.PI / 2, 0, 0], s: [1.1, 1, 0.35] })
      .add(box(0.4, 0.09, 0.09, 0.03), GOLD, { p: [0, 0, 0.19] })
      .add(cyl(0.05, 0.05, 0.3, 10), "#6d3b1c", { p: [0, 0, 0.02], r: [Math.PI / 2, 0, 0] })
      .add(sphere(0.075), GOLD, { p: [0, 0, -0.15] })
      .add(sphere(0.045, 8, 8), "#d81f43", { p: [0, 0.05, 0.19] })
      .build(metal),
  );

  const shield = group(armL, [-0.12, -0.42, 0.14]);
  shield.add(
    new Part()
      .add(cyl(0.44, 0.44, 0.09, 32), "#2457a8", { r: [Math.PI / 2, 0, 0] })
      .add(torus(0.44, 0.06, Math.PI * 2, 36), GOLD, { p: [0, 0, 0.02] })
      .add(sphere(0.19), "#9d3fb3", { p: [0, -0.03, 0.06], s: [1, 1, 0.35] })
      .add(cone(0.1, 0.18, 10), "#9d3fb3", { p: [0, 0.18, 0.07], s: [1, 1, 0.35] })
      .add(cone(0.04, 0.14, 6), "#7ed957", { p: [0.04, 0.3, 0.07], r: [0, 0, -0.4] })
      .build(),
  );

  const legL = leg(root, [-0.27, 0.52, 0], "#7a2b92", "#6d3b1c", true);
  const legR = leg(root, [0.27, 0.52, 0], "#7a2b92", "#6d3b1c", true);
  return { root, body, face, armL, armR, legL, legR, sword, shield };
}
