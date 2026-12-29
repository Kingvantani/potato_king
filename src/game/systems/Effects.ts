import * as THREE from "three";

interface P { pos: THREE.Vector3; vel: THREE.Vector3; life: number; max: number; size: number; grav: number }
interface Fx { obj: THREE.Mesh | THREE.Sprite; life: number; max: number; update: (t: number, dt: number) => void; own: boolean }

const MAX = 600;

export class Effects {
  private particles: P[] = [];
  private mesh: THREE.InstancedMesh;
  private fx: Fx[] = [];
  private cursor = 0;
  private textCache = new Map<string, THREE.SpriteMaterial>();
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), MAX);
    this.mesh.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const c = new THREE.Color("#fff");
    for (let i = 0; i < MAX; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, c);
      this.particles.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, max: 1, size: 0, grav: 0 });
    }
    scene.add(this.mesh);
  }

  burst(at: THREE.Vector3, colors: string[], count: number, speed = 5, size = 0.1, grav = 14, up = 1) {
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const idx = this.cursor++ % MAX;
      const p = this.particles[idx];
      p.pos.copy(at);
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      p.vel.set(Math.cos(a) * s, Math.random() * speed * up, Math.sin(a) * s);
      p.max = p.life = 0.45 + Math.random() * 0.45;
      p.size = size * (0.6 + Math.random() * 0.8);
      p.grav = grav;
      this.mesh.setColorAt(idx, c.set(colors[i % colors.length]));
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  private add(obj: THREE.Mesh | THREE.Sprite, max: number, update: Fx["update"], own = true) {
    this.scene.add(obj);
    this.fx.push({ obj, life: 0, max, update, own });
  }

  ring(at: THREE.Vector3, radius: number, color: string, duration = 0.45) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 1, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(at.x, 0.12, at.z);
    this.add(m, duration, (t) => {
      m.scale.setScalar(0.2 + radius * (1 - Math.pow(1 - t, 3)));
      (m.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    });
  }

  dome(at: THREE.Vector3, radius: number, color: string) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    m.position.set(at.x, 0, at.z);
    this.add(m, 0.55, (t) => {
      const s = radius * (1 - Math.pow(1 - t, 2));
      m.scale.set(s, s * 0.5, s);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - t);
    });
  }

  /** Ground warning before a heavy enemy attack. */
  telegraph(at: THREE.Vector3, radius: number, duration: number) {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 40),
      new THREE.MeshBasicMaterial({ color: "#ff2a2a", transparent: true, opacity: 0.25, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(at.x, 0.09, at.z);
    this.add(m, duration, (t) => {
      (m.material as THREE.MeshBasicMaterial).opacity = 0.15 + t * 0.35 + Math.sin(t * 30) * 0.05;
    });
  }

  slash(at: THREE.Vector3, facing: number, radius: number, arc: number, color: string, dir = 1) {
    const geo = new THREE.RingGeometry(radius * 0.45, radius, 32, 1, -Math.PI / 2 - arc / 2, arc);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(at.x, 1, at.z);
    this.add(m, 0.2, (t) => {
      m.rotation.y = facing + dir * (t - 0.5) * 1.2;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t);
    });
  }

  private textMaterial(text: string, color: string) {
    const key = text + color;
    let mat = this.textCache.get(key);
    if (!mat) {
      const canvas = document.createElement("canvas");
      canvas.width = 384;
      canvas.height = 128;
      const c = canvas.getContext("2d")!;
      c.direction = "rtl";
      c.font = "900 68px Vazirmatn, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const width = c.measureText(text).width;
      if (width > 356) c.font = `900 ${Math.floor((68 * 356) / width)}px Vazirmatn, sans-serif`;
      c.lineWidth = 12;
      c.lineJoin = "round";
      c.strokeStyle = "#2a0d18";
      c.strokeText(text, 192, 66);
      c.fillStyle = color;
      c.fillText(text, 192, 66);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
      if (this.textCache.size > 150) this.clearTextCache();
      this.textCache.set(key, mat);
    }
    return mat;
  }

  text(at: THREE.Vector3, text: string, color: string, scale = 1) {
    const s = new THREE.Sprite(this.textMaterial(text, color));
    s.position.copy(at);
    s.position.x += (Math.random() - 0.5) * 0.6;
    s.renderOrder = 20;
    this.add(s, 0.85, (t, dt) => {
      s.position.y += dt * 1.6;
      const k = scale * (t < 0.15 ? 0.6 + t * 4 : t > 0.7 ? 1.2 - (t - 0.7) * 2.5 : 1.2);
      s.scale.set(2.1 * k, 0.7 * k, 1);
    }, false);
  }

  update(dt: number) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    this.particles.forEach((p, i) => {
      if (p.life <= 0) return;
      p.life -= dt;
      p.vel.y -= p.grav * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.05) {
        p.pos.y = 0.05;
        p.vel.multiplyScalar(0.6);
        p.vel.y *= -0.5;
      }
      const k = p.life <= 0 ? 0 : p.size * Math.min(1, (p.life / p.max) * 2);
      this.mesh.setMatrixAt(i, m.compose(p.pos, q, s.setScalar(k)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.fx = this.fx.filter((f) => {
      f.life += dt;
      const t = Math.min(1, f.life / f.max);
      f.update(t, dt);
      if (t < 1) return true;
      this.remove(f);
      return false;
    });
  }

  private remove(f: Fx) {
    this.scene.remove(f.obj);
    if (f.own) {
      (f.obj as THREE.Mesh).geometry.dispose();
      ((f.obj as THREE.Mesh).material as THREE.Material).dispose();
    }
  }

  private clearTextCache() {
    this.textCache.forEach((m) => {
      m.map?.dispose();
      m.dispose();
    });
    this.textCache.clear();
  }

  clear() {
    this.fx.forEach((f) => this.remove(f));
    this.fx = [];
    this.particles.forEach((p, i) => {
      p.life = 0;
      this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.clear();
    this.clearTextCache();
  }
}
