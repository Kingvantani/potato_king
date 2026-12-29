import * as THREE from "three";
import type { Emotion } from "../systems/DialogueManager";
import { Part, box, capsule, group, sphere, torus } from "./builder";

interface FaceOpts {
  surfaceZ: (x: number, y: number) => number;
  eyeX: number;
  eyeY: number;
  eyeR: number;
  mouthY: number;
  mouthW: number;
  browColor: THREE.ColorRepresentation;
  cheeks?: boolean;
  lashes?: boolean;
}

interface Expr {
  brow: number; // + = angry (inner end down), - = worried
  browY: number;
  eye: number;
  pupil: number;
  smile: number; // -1 frown .. 1 smile
  open: number;
  wide: number;
  closed: number; // happy closed eyes
}

const EXPR: Record<Emotion, Expr> = {
  neutral: { brow: 0, browY: 0, eye: 1, pupil: 1, smile: 0.7, open: 0, wide: 1, closed: 0 },
  happy: { brow: -0.1, browY: 0.04, eye: 1, pupil: 1.1, smile: 1, open: 0.12, wide: 1.15, closed: 0 },
  proud: { brow: 0.15, browY: 0.06, eye: 0.75, pupil: 1, smile: 1, open: 0, wide: 1.2, closed: 0 },
  laugh: { brow: -0.2, browY: 0.08, eye: 1, pupil: 1, smile: 1, open: 0.75, wide: 1.3, closed: 1 },
  scared: { brow: -0.45, browY: 0.08, eye: 1.22, pupil: 0.6, smile: -1, open: 0.3, wide: 0.85, closed: 0 },
  angry: { brow: 0.5, browY: -0.04, eye: 0.9, pupil: 0.85, smile: -0.8, open: 0.05, wide: 1.05, closed: 0 },
  shock: { brow: -0.15, browY: 0.14, eye: 1.35, pupil: 0.45, smile: -0.3, open: 0.65, wide: 0.75, closed: 0 },
  pain: { brow: -0.5, browY: -0.02, eye: 0.35, pupil: 1, smile: -1, open: 0.45, wide: 1.1, closed: 0 },
  sad: { brow: -0.55, browY: 0.02, eye: 0.85, pupil: 1.15, smile: -1, open: 0.15, wide: 0.9, closed: 0 },
};

/** An expressive cartoon face with blinking eyes, brows and a lip-synced mouth. */
export class Face {
  readonly root = new THREE.Group();
  private eyes: THREE.Group[] = [];
  private pupils: THREE.Group[] = [];
  private arcs: THREE.Mesh[] = [];
  private brows: THREE.Mesh[] = [];
  private smile: THREE.Mesh;
  private frown: THREE.Mesh;
  private openMouth: THREE.Group;
  private cur: Expr = { ...EXPR.neutral };
  private blink = 2;
  private mouthOpen = 0;
  private opts: FaceOpts;
  emotion: Emotion = "neutral";
  look = new THREE.Vector2();

  constructor(opts: FaceOpts) {
    this.opts = opts;
    const { surfaceZ, eyeX, eyeY, eyeR, mouthY, mouthW } = opts;
    for (const side of [-1, 1]) {
      const z = surfaceZ(eyeX, eyeY);
      const eye = group(this.root, [side * eyeX, eyeY, z - eyeR * 0.15]);
      eye.rotation.y = side * 0.22;
      const white = new Part().add(sphere(eyeR), "#ffffff", { s: [1, 1.18, 0.55] });
      if (opts.lashes) white.add(torus(eyeR * 1.02, eyeR * 0.1, Math.PI * 0.8), "#2a1020", { p: [0, eyeR * 0.12, eyeR * 0.3], r: [0, 0, 0.3] });
      eye.add(white.build(undefined, true, false));
      const pupil = group(eye, [0, 0, eyeR * 0.5]);
      pupil.add(
        new Part()
          .add(sphere(eyeR * 0.58), "#3a1d12", { s: [1, 1.12, 0.35] })
          .add(sphere(eyeR * 0.36), "#0c0508", { p: [0, 0, eyeR * 0.1], s: [1, 1.1, 0.4] })
          .add(sphere(eyeR * 0.17, 10, 8), "#ffffff", { p: [eyeR * 0.18, eyeR * 0.24, eyeR * 0.24] })
          .add(sphere(eyeR * 0.08, 8, 6), "#ffffff", { p: [-eyeR * 0.18, -eyeR * 0.18, eyeR * 0.24] })
          .build(undefined, false, false),
      );
      this.eyes.push(eye);
      this.pupils.push(pupil);

      const arc = new Part().add(torus(eyeR * 0.8, eyeR * 0.18, Math.PI), "#2a1020").build(undefined, false, false);
      arc.position.set(side * eyeX, eyeY - eyeR * 0.2, z + 0.03);
      arc.visible = false;
      this.root.add(arc);
      this.arcs.push(arc);

      const brow = new Part().add(capsule(eyeR * 0.2, eyeR * 1.4), opts.browColor, { r: [0, 0, Math.PI / 2] }).build(undefined, true, false);
      brow.position.set(side * eyeX, eyeY + eyeR * 1.55, surfaceZ(eyeX, eyeY + eyeR * 1.55) + 0.06);
      this.root.add(brow);
      this.brows.push(brow);

      if (opts.cheeks) {
        const cx = eyeX * 1.6;
        const cy = mouthY + eyeR * 0.55;
        const cheek = new THREE.Mesh(
          new THREE.CircleGeometry(eyeR * 0.6, 20),
          new THREE.MeshBasicMaterial({ color: "#ff7aa0", transparent: true, opacity: 0.45, depthWrite: false }),
        );
        cheek.position.set(side * cx, cy, surfaceZ(cx, cy) + 0.02);
        cheek.rotation.y = side * 0.55;
        cheek.scale.y = 0.6;
        this.root.add(cheek);
      }
    }
    const mz = surfaceZ(0, mouthY);
    const arcGeo = () => torus(mouthW * 0.62, mouthW * 0.11, Math.PI * 0.72);
    this.smile = new Part().add(arcGeo(), "#3d0712", { r: [0, 0, Math.PI * 1.14] }).build(undefined, false, false);
    this.smile.position.set(0, mouthY + mouthW * 0.4, mz + 0.035);
    this.frown = new Part().add(arcGeo(), "#3d0712", { r: [0, 0, Math.PI * 0.14] }).build(undefined, false, false);
    this.frown.position.set(0, mouthY - mouthW * 0.55, mz + 0.035);
    this.openMouth = group(this.root, [0, mouthY, mz - mouthW * 0.12]);
    this.openMouth.add(
      new Part()
        .add(sphere(mouthW * 0.75), "#4a0614", { s: [1, 0.85, 0.34] })
        .add(sphere(mouthW * 0.42), "#ff5d7a", { p: [0, -mouthW * 0.34, mouthW * 0.12], s: [1, 0.55, 0.4] })
        .add(box(mouthW * 0.82, mouthW * 0.2, mouthW * 0.1), "#fffdf2", { p: [0, mouthW * 0.4, mouthW * 0.2] })
        .build(undefined, true, false),
    );
    this.root.add(this.smile, this.frown);
  }

  update(dt: number, talk: number) {
    const target = EXPR[this.emotion];
    const k = 1 - Math.exp(-dt * 12);
    for (const key of Object.keys(target) as (keyof Expr)[]) this.cur[key] += (target[key] - this.cur[key]) * k;
    const c = this.cur;
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.6 + Math.random() * 3;
    const blinkScale = this.blink < 0 ? 0.08 : 1;
    const closed = c.closed > 0.5;
    const { eyeR, eyeY, mouthY } = this.opts;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      this.eyes[i].visible = !closed;
      this.arcs[i].visible = closed;
      this.eyes[i].scale.set(c.eye > 1 ? c.eye : 1, c.eye * blinkScale, 1);
      this.pupils[i].scale.setScalar(c.pupil);
      this.pupils[i].position.x = this.look.x * eyeR * 0.32;
      this.pupils[i].position.y = this.look.y * eyeR * 0.32;
      this.brows[i].rotation.z = side * c.brow;
      this.brows[i].position.y = eyeY + eyeR * 1.55 + c.browY * 1.4;
    }
    this.mouthOpen += (Math.max(talk, c.open) - this.mouthOpen) * (1 - Math.exp(-dt * 25));
    const open = this.mouthOpen;
    const isOpen = open > 0.08;
    this.openMouth.visible = isOpen;
    this.openMouth.scale.set(c.wide * (0.85 + open * 0.15), 0.18 + open * 0.95, 1);
    this.openMouth.position.y = mouthY - open * 0.04;
    this.smile.visible = !isOpen && c.smile >= 0;
    this.frown.visible = !isOpen && c.smile < 0;
    this.smile.scale.set(c.wide, Math.max(0.3, c.smile), 1);
    this.frown.scale.set(c.wide, Math.max(0.3, -c.smile), 1);
  }
}
