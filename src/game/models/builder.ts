import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type V3 = [number, number, number];
export type ColorFn = (p: THREE.Vector3) => THREE.ColorRepresentation;

/** Cartoon material: vertex colours + soft rim light. */
export function toonMaterial(opts: { metal?: boolean; side?: THREE.Side } = {}) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: opts.metal ? 0.28 : 0.62,
    metalness: opts.metal ? 0.75 : 0,
    side: opts.side ?? THREE.FrontSide,
  });
  if (opts.metal) m.userData.metal = true;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
      totalEmissiveRadiance += diffuseColor.rgb * rim * 0.55;`,
    );
  };
  return m;
}

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x2a1020, side: THREE.BackSide });
outlineMat.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    "#include <begin_vertex>",
    "vec3 transformed = vec3(position) + normalize(normal) * 0.022;",
  );
};

export interface Xf {
  p?: V3;
  r?: V3;
  s?: V3 | number;
}

const tmpColor = new THREE.Color();
const tmpVec = new THREE.Vector3();

/** Collects many coloured shapes and merges them into one mesh (one draw call). */
export class Part {
  private geos: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation | ColorFn, xf: Xf = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      if (typeof color === "function") tmpColor.set((color as ColorFn)(tmpVec.fromBufferAttribute(pos, i)));
      else tmpColor.set(color as THREE.ColorRepresentation);
      colors.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const s = xf.s ?? 1;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(xf.p ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(xf.r ?? [0, 0, 0]))),
      typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    );
    g.applyMatrix4(m);
    this.geos.push(g);
    return this;
  }

  get empty() {
    return this.geos.length === 0;
  }

  build(material: THREE.Material = toonMaterial(), outline = true, shadow = true): THREE.Mesh {
    const merged = mergeGeometries(this.geos, false)!;
    this.geos.forEach((g) => g.dispose());
    this.geos = [];
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    if (outline) {
      const o = new THREE.Mesh(merged, outlineMat);
      o.userData.outline = true;
      mesh.add(o);
    }
    return mesh;
  }
}

export const sphere = (r = 1, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
export const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 5, 12);
export const cyl = (rt: number, rb: number, h: number, seg = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const cone = (r: number, h: number, seg = 12) => new THREE.ConeGeometry(r, h, seg);
export const box = (w: number, h: number, d: number, radius = 0.05) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.01, h / 2.01, d / 2.01));
export const torus = (r: number, tube: number, arc = Math.PI * 2, seg = 24) => new THREE.TorusGeometry(r, tube, 8, seg, arc);

export function group(parent: THREE.Object3D, p: V3 = [0, 0, 0]) {
  const g = new THREE.Group();
  g.position.set(...p);
  parent.add(g);
  return g;
}

/** Collect the unique materials of a character (used for hit flashes and fading). */
export function materialsOf(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const set = new Set<THREE.MeshStandardMaterial>();
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) set.add(m as THREE.MeshStandardMaterial);
  });
  return [...set];
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry && !(o as THREE.Sprite).isSprite) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      if (m === outlineMat) continue;
      (m as THREE.MeshStandardMaterial).map?.dispose();
      m.dispose();
    }
  });
}
