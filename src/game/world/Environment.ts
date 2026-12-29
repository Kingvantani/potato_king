import * as THREE from "three";
import { Part, box, capsule, cone, cyl, sphere, toonMaterial, torus } from "../models/builder";
import { grassTexture, skyTexture, stoneTexture, woodTexture } from "./textures";

export interface Obstacle { x: number; z: number; r: number }

export const ARENA_RADIUS = 18.5;
export const THRONE_RADIUS = 2.15;
export const GATES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i / 8) * Math.PI * 2);

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Environment {
  readonly root = new THREE.Group();
  readonly obstacles: Obstacle[] = [{ x: 0, z: 0, r: THRONE_RADIUS }];
  private flags: THREE.Mesh[] = [];
  private water: THREE.Points[] = [];
  private petals: THREE.InstancedMesh;
  private petalData: { x: number; y: number; z: number; s: number }[] = [];
  private time = 0;

  constructor(scene: THREE.Scene) {
    scene.background = skyTexture();
    scene.fog = new THREE.Fog("#cbe9f0", 55, 110);
    scene.add(this.root);
    this.buildGround();
    this.buildThrone();
    this.buildFence();
    this.buildTrees();
    this.buildFountain(-10.5, -8);
    this.buildFountain(10.5, -8);
    this.buildDecor();
    this.buildCastle();
    this.buildPlants();

    const petalGeo = new THREE.CircleGeometry(0.11, 6);
    this.petals = new THREE.InstancedMesh(petalGeo, new THREE.MeshBasicMaterial({ color: "#ffc2d9", side: THREE.DoubleSide }), 70);
    for (let i = 0; i < 70; i++) this.petalData.push({ x: rand(-20, 20), y: rand(0, 9), z: rand(-18, 16), s: rand(0.4, 1) });
    this.petals.frustumCulled = false;
    this.root.add(this.petals);
  }

  private buildGround() {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(75, 64), new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);

    const stone = stoneTexture();
    const flat = (geo: THREE.BufferGeometry, y: number, repeatX: number, repeatY: number, rz = 0) => {
      const tex = stone.clone();
      tex.repeat.set(repeatX, repeatY);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      m.rotation.set(-Math.PI / 2, 0, rz);
      m.position.y = y;
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    flat(new THREE.CircleGeometry(5, 56), 0.025, 4, 4);
    flat(new THREE.RingGeometry(12.2, 13.8, 80), 0.018, 14, 14);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const m = flat(new THREE.PlaneGeometry(2.4, 17), 0.02 + i * 0.001, 1.2, 8, a);
      m.position.x = Math.sin(a) * 12.5;
      m.position.z = Math.cos(a) * 12.5;
    }
    const curb = new Part()
      .add(torus(5, 0.12, Math.PI * 2, 80), "#d9c9a3", { p: [0, 0.03, 0], r: [Math.PI / 2, 0, 0] })
      .build(undefined, false, false);
    this.root.add(curb);
  }

  private buildThrone() {
    const stoneBase = new Part()
      .add(cyl(2.35, 2.5, 0.22, 48), "#d8c7a0", { p: [0, 0.11, 0] })
      .add(cyl(1.85, 1.95, 0.22, 48), "#efe0b8", { p: [0, 0.33, 0] })
      .add(box(1.5, 0.04, 2.3), "#b3122b", { p: [0, 0.455, 1.0] })
      .add(box(1.5, 0.04, 2.6), "#b3122b", { p: [0, 0.04, 3.4] });
    for (const x of [-0.72, 0.72]) {
      stoneBase.add(box(0.09, 0.045, 2.3, 0.01), "#ffce45", { p: [x, 0.46, 1.0] });
      stoneBase.add(box(0.09, 0.045, 2.6, 0.01), "#ffce45", { p: [x, 0.045, 3.4] });
    }
    this.root.add(stoneBase.build(undefined, false));

    const gold = toonMaterial({ metal: true });
    gold.emissive.set("#4a2a00");
    const g = new Part();
    const GOLD = "#ffc430";
    g.add(box(2.4, 0.4, 1.9, 0.1), GOLD, { p: [0, 1.0, -0.15] });
    for (const x of [-1.05, 1.05]) {
      for (const z of [-0.95, 0.65]) {
        g.add(cyl(0.14, 0.11, 0.55, 12), GOLD, { p: [x, 0.62, z] });
        g.add(sphere(0.17), GOLD, { p: [x, 0.52, z] });
      }
      // arm rests
      g.add(box(0.34, 0.2, 1.7, 0.08), GOLD, { p: [x * 1.12, 1.68, -0.15] });
      g.add(cyl(0.1, 0.13, 0.5, 10), GOLD, { p: [x * 1.12, 1.36, 0.5] });
      g.add(sphere(0.22), GOLD, { p: [x * 1.12, 1.72, 0.72] });
      // back posts
      g.add(cyl(0.14, 0.17, 3.1, 14), GOLD, { p: [x * 1.08, 2.45, -1.08] });
      g.add(sphere(0.25), GOLD, { p: [x * 1.08, 4.1, -1.08] });
      g.add(cone(0.11, 0.4, 8), GOLD, { p: [x * 1.08, 4.45, -1.08] });
    }
    g.add(torus(1.08, 0.13, Math.PI, 32), GOLD, { p: [0, 3.75, -1.08], s: [1, 0.75, 1] });
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI;
      g.add(sphere(0.12), i % 2 ? GOLD : "#ffe58a", { p: [Math.cos(a) * 1.08, 3.75 + Math.sin(a) * 0.84, -1.04] });
    }
    g.add(sphere(0.24), "#ff2e63", { p: [0, 4.65, -1.05] });
    g.add(sphere(0.13), "#2fd4ff", { p: [-0.55, 4.5, -1.02] });
    g.add(sphere(0.13), "#42e86b", { p: [0.55, 4.5, -1.02] });
    this.root.add(g.build(gold));

    const velvet = new Part()
      .add(box(2.05, 2.75, 0.18, 0.09), "#9c0f30", { p: [0, 2.5, -1.12] })
      .add(cyl(1.02, 1.02, 0.17, 40), "#9c0f30", { p: [0, 3.82, -1.12], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.75] })
      .add(box(1.9, 0.22, 1.6, 0.1), "#c1173c", { p: [0, 1.27, -0.12] });
    for (let y = 0; y < 3; y++) for (let x = -1; x <= 1; x++) velvet.add(sphere(0.06, 8, 8), "#ffd45a", { p: [x * 0.55, 2.0 + y * 0.65, -1.01] });
    this.root.add(velvet.build(undefined, false));
  }

  private buildFence() {
    const wood = toonMaterial();
    wood.map = woodTexture();
    const posts: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    const R = ARENA_RADIUS + 0.7;
    const n = 80;
    const gap = (a: number) => GATES.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.1);
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (gap(a)) continue;
      q.setFromAxisAngle(up, a);
      posts.push(new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * R, 0.5, Math.cos(a) * R), q, new THREE.Vector3(1, 1, 1)));
      const b = ((i + 1) / n) * Math.PI * 2;
      if (gap(b)) continue;
      const m = (a + b) / 2;
      q.setFromAxisAngle(up, m);
      for (const y of [0.42, 0.78]) rails.push(new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(m) * R, y, Math.cos(m) * R), q, new THREE.Vector3(1, 1, 1)));
    }
    const instanced = (geo: THREE.BufferGeometry, list: THREE.Matrix4[]) => {
      const colors = new Float32Array(geo.attributes.position.count * 3).fill(1);
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const mesh = new THREE.InstancedMesh(geo, wood, list.length);
      list.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = true;
      this.root.add(mesh);
    };
    instanced(box(0.26, 1.05, 0.26, 0.08), posts);
    instanced(box((Math.PI * 2 * R) / n, 0.13, 0.09, 0.03), rails);

    const gates = new Part();
    const banner = ["#d62839", "#7b2cbf", "#1d6fd1", "#f4a300"];
    GATES.forEach((a, i) => {
      for (const s of [-1, 1]) {
        const b = a + s * 0.11;
        const x = Math.sin(b) * R;
        const z = Math.cos(b) * R;
        gates.add(cyl(0.18, 0.24, 2.3, 10), "#8b5a2b", { p: [x, 1.15, z] });
        gates.add(sphere(0.27), "#ffc430", { p: [x, 2.45, z] });
        if (i % 2 === 1) {
          const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55, 8, 2), new THREE.MeshStandardMaterial({ color: banner[(i >> 1) % 4], side: THREE.DoubleSide }));
          flag.position.set(x + 0.55, 2.05, z);
          flag.userData.base = (flag.geometry.attributes.position.array as Float32Array).slice();
          this.flags.push(flag);
          this.root.add(flag);
        }
      }
    });
    this.root.add(gates.build(undefined, false));
  }

  private buildTrees() {
    const t = new Part();
    const fruit = ["#ff3b30", "#ff9f1c", "#ffe14d", "#c2185b", "#ff6b81"];
    const tree = (x: number, z: number, s: number, kind: number) => {
      t.add(cyl(0.22 * s, 0.38 * s, 1.8 * s, 9), "#8a5a33", { p: [x, 0.9 * s, z] });
      const greens = ["#3f9b35", "#4fb23c", "#2f8a3a", "#63c244"];
      const blobs: [number, number, number, number][] = [[0, 2.55, 0, 1.25], [-0.8, 2.2, 0.3, 0.85], [0.85, 2.25, 0.1, 0.9], [0.1, 3.4, 0, 0.8], [0, 2.2, 0.75, 0.75], [0, 2.3, -0.75, 0.8]];
      blobs.forEach(([bx, by, bz, r], i) => t.add(new THREE.IcosahedronGeometry(r * s, 2), greens[(i + kind) % 4], { p: [x + bx * s, by * s, z + bz * s] }));
      for (let i = 0; i < 11; i++) {
        const a = rand(0, Math.PI * 2);
        const e = rand(-0.3, 0.9);
        t.add(sphere(0.17 * s, 8, 6), fruit[kind % fruit.length], {
          p: [x + Math.cos(a) * Math.cos(e) * 1.35 * s, (2.55 + Math.sin(e) * 1.3) * s, z + Math.sin(a) * Math.cos(e) * 1.3 * s],
        });
      }
    };
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rand(-0.05, 0.05);
      const front = Math.cos(a) > 0.6;
      const r = ARENA_RADIUS + (front ? rand(9, 14) : rand(3.5, 7));
      tree(Math.sin(a) * r, Math.cos(a) * r, rand(0.85, 1.25), i);
    }
    for (let i = 0; i < 40; i++) {
      const a = rand(0, Math.PI * 2);
      const r = rand(30, 46);
      tree(Math.sin(a) * r, Math.cos(a) * r, rand(1, 1.6), i + 1);
    }
    // bushes just behind the fence
    for (let i = 0; i < 50; i++) {
      const a = (i / 50) * Math.PI * 2 + 0.06;
      const r = ARENA_RADIUS + 1.8;
      t.add(new THREE.IcosahedronGeometry(rand(0.4, 0.7), 1), i % 2 ? "#3c8f32" : "#55ad3a", { p: [Math.sin(a) * r, 0.25, Math.cos(a) * r] });
    }
    this.root.add(t.build(undefined, false));
  }

  private buildFountain(x: number, z: number) {
    this.obstacles.push({ x, z, r: 1.85 });
    const f = new Part()
      .add(cyl(1.75, 1.9, 0.55, 32, true), "#d9d3c4", { p: [x, 0.28, z] })
      .add(torus(1.75, 0.16, Math.PI * 2, 40), "#f2ecdc", { p: [x, 0.56, z], r: [Math.PI / 2, 0, 0] })
      .add(cyl(0.22, 0.35, 1.3, 12), "#e4ddcc", { p: [x, 0.75, z] })
      .add(cyl(0.8, 0.3, 0.3, 24), "#f2ecdc", { p: [x, 1.45, z] })
      .add(sphere(0.28), "#ff9f1c", { p: [x, 1.85, z] })
      .add(cone(0.12, 0.2, 6), "#3f9b35", { p: [x, 2.18, z] });
    this.root.add(f.build(toonMaterial({ side: THREE.DoubleSide }), false));
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), new THREE.MeshStandardMaterial({ color: "#3ec6e8", transparent: true, opacity: 0.85, roughness: 0.15, metalness: 0.2 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(x, 0.42, z);
    this.root.add(water);
    const drops = new Float32Array(120 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(drops, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#d8f6ff", size: 0.13 }));
    pts.position.set(x, 0, z);
    pts.frustumCulled = false;
    this.water.push(pts);
    this.root.add(pts);
  }

  private buildDecor() {
    const d = new Part();
    // royal banners and fruit crates around the arena
    for (const [x, z] of [[-3.8, -3.8], [3.8, -3.8], [-3.8, 3.8], [3.8, 3.8]]) {
      d.add(cyl(0.3, 0.38, 0.3, 12), "#d8c7a0", { p: [x, 0.15, z] });
      d.add(cyl(0.07, 0.07, 3, 8), "#ffc430", { p: [x, 1.6, z] });
      d.add(sphere(0.16), "#ffc430", { p: [x, 3.2, z] });
      d.add(box(0.8, 1.25, 0.06, 0.02), z < 0 ? "#b3122b" : "#6b1fa8", { p: [x, 2.3, z + 0.09] });
      d.add(sphere(0.2), "#f22b24", { p: [x, 2.4, z + 0.13], s: [1, 0.85, 0.25] });
      d.add(cone(0.12, 0.2, 5), "#ffd23f", { p: [x, 2.72, z + 0.13], s: [1.4, 1, 0.3] });
      this.obstacles.push({ x, z, r: 0.4 });
    }
    for (const [x, z] of [[-13, 7], [13.5, 6], [7, 14]]) {
      for (const [ox, oz, oy] of [[0, 0, 0.4], [0.85, 0.15, 0.4], [0.4, 0.05, 1.18]]) {
        d.add(box(0.8, 0.75, 0.8, 0.05), "#b87a3d", { p: [x + ox, oy, z + oz] });
        d.add(box(0.84, 0.1, 0.84, 0.02), "#8a5326", { p: [x + ox, oy + 0.2, z + oz] });
      }
      for (let i = 0; i < 5; i++) d.add(sphere(0.16), ["#ff3b30", "#ff9f1c", "#8ac926"][i % 3], { p: [x + 0.2 + i * 0.13, 1.68, z + (i % 2) * 0.2 - 0.1] });
      this.obstacles.push({ x: x + 0.4, z, r: 1.05 });
    }
    // giant mushrooms
    for (const [x, z, s] of [[-15, -3, 1], [15.5, -2, 0.8], [-6, 15.5, 0.7]]) {
      d.add(capsule(0.25 * s, 0.7 * s), "#fff1d6", { p: [x, 0.55 * s, z] });
      d.add(new THREE.SphereGeometry(0.85 * s, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), "#e5383b", { p: [x, 1.0 * s, z] });
      for (let i = 0; i < 6; i++) d.add(sphere(0.12 * s, 8, 6), "#ffffff", { p: [x + Math.cos(i) * 0.55 * s, (1.6 - (i % 2) * 0.12) * s, z + Math.sin(i) * 0.55 * s], s: [1, 0.6, 1] });
      this.obstacles.push({ x, z, r: 0.5 * s });
    }
    this.root.add(d.build(undefined, false));
  }

  private buildCastle() {
    const c = new Part();
    const wall = "#f3dfc1";
    const z = -36;
    c.add(box(22, 6, 3, 0.2), wall, { p: [0, 3, z] });
    for (let x = -10; x <= 10; x += 2) c.add(box(1.1, 0.9, 3.1, 0.1), wall, { p: [x, 6.4, z] });
    for (const [x, h] of [[-12, 10], [12, 10], [-5, 12], [5, 12]]) {
      c.add(cyl(2, 2.2, h, 20), wall, { p: [x, h / 2, z] });
      c.add(cone(2.6, 4, 20), x < 0 ? "#d62839" : "#7b2cbf", { p: [x, h + 2, z] });
      c.add(sphere(0.4), "#ffc430", { p: [x, h + 4.2, z] });
      c.add(box(0.7, 1.4, 0.3, 0.3), "#3b2a5a", { p: [x, h - 2, z + 2] });
    }
    c.add(box(4, 4.2, 0.4, 0.2), "#8a5326", { p: [0, 2.1, z + 1.5] });
    c.add(cyl(2, 2, 0.4, 32), "#8a5326", { p: [0, 4.2, z + 1.5], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 62;
      c.add(sphere(rand(9, 15), 20, 12), i % 2 ? "#5da84a" : "#72ba55", { p: [Math.sin(a) * r, -4, Math.cos(a) * r], s: [1, 0.65, 1] });
    }
    this.root.add(c.build(undefined, false, false));
  }

  private buildPlants() {
    const flowerGeo = new Part();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      flowerGeo.add(sphere(0.09, 5, 3), "#ffffff", { p: [Math.cos(a) * 0.1, 0.2, Math.sin(a) * 0.1], s: [1, 0.35, 1] });
    }
    flowerGeo.add(sphere(0.06, 5, 3), "#ffb000", { p: [0, 0.23, 0] });
    flowerGeo.add(cyl(0.015, 0.015, 0.2, 4), "#3c8f32", { p: [0, 0.1, 0] });
    const proto = flowerGeo.build(undefined, false, false);
    const flowers = new THREE.InstancedMesh(proto.geometry, proto.material, 420);
    const tuftParts = new Part();
    for (let i = 0; i < 4; i++) tuftParts.add(cone(0.05, 0.34, 3), i % 2 ? "#5cb338" : "#82d14a", { p: [(i - 1.5) * 0.07, 0.15, (i % 2) * 0.06], r: [0, 0, (i - 1.5) * -0.28] });
    const tp = tuftParts.build(undefined, false, false);
    const tufts = new THREE.InstancedMesh(tp.geometry, tp.material, 700);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const palette = ["#ff5d8f", "#ffffff", "#ffd60a", "#b388ff", "#ff7b54"];
    const color = new THREE.Color();
    const scatter = (mesh: THREE.InstancedMesh, i: number, x: number, z: number) => {
      q.setFromEuler(e.set(0, rand(0, 6.3), 0));
      const s = rand(0.7, 1.3);
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s)));
    };
    const onPath = (x: number, z: number) => Math.hypot(x, z) < 5.4 || Math.abs(x) < 1.6 || Math.abs(z) < 1.6 || Math.abs(Math.hypot(x, z) - 13) < 1.1;
    const point = (max: number): [number, number] => {
      for (;;) {
        const x = rand(-max, max);
        const z = rand(-max, max);
        if (!onPath(x, z) && Math.hypot(x, z) < max) return [x, z];
      }
    };
    for (let i = 0; i < 420; i += 6) {
      const [cx, cz] = point(26);
      const col = palette[(i / 6) % palette.length];
      for (let j = 0; j < 6; j++) {
        scatter(flowers, i + j, cx + rand(-0.7, 0.7), cz + rand(-0.7, 0.7));
        flowers.setColorAt(i + j, color.set(col));
      }
    }
    for (let i = 0; i < 700; i++) scatter(tufts, i, ...point(28));
    tufts.receiveShadow = true;
    this.root.add(flowers, tufts);
  }

  update(dt: number) {
    this.time += dt;
    const t = this.time;
    for (const f of this.flags) {
      const pos = f.geometry.attributes.position as THREE.BufferAttribute;
      const base = f.userData.base as Float32Array;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3] + 0.45;
        pos.setZ(i, Math.sin(x * 6 - t * 5) * 0.13 * x);
      }
      pos.needsUpdate = true;
    }
    for (const w of this.water) {
      const pos = w.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const life = (t * 0.9 + i * 0.0377) % 1;
        const a = i * 2.39996;
        const r = 0.15 + life * 1.3;
        pos.setXYZ(i, Math.cos(a) * r, 2.0 + life * 1.4 - life * life * 3.1, Math.sin(a) * r);
      }
      pos.needsUpdate = true;
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    this.petalData.forEach((p, i) => {
      p.y -= dt * p.s * 0.6;
      p.x += Math.sin(t + i) * dt * 0.5;
      if (p.y < 0) p.y = 9;
      q.setFromEuler(e.set(t * p.s + i, t * 0.7 + i, 0));
      this.petals.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(1, 0.7, 1)));
    });
    this.petals.instanceMatrix.needsUpdate = true;
  }
}
