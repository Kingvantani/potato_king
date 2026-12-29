import * as THREE from "three";
import { disposeTree } from "./models/builder";
import type { Quality } from "./settings";

/**
 * Three graphics presets:
 *  low    – no shadow pass, native pixel ratio (fastest, for weak/mobile GPUs)
 *  medium – 1024 shadow map, pixel ratio capped at 1.5
 *  high   – 2048 shadow map, pixel ratio capped at 2
 */
export const QUALITY_PRESETS: Record<Quality, { pixelRatio: number; shadowSize: number }> = {
  low: { pixelRatio: 1, shadowSize: 0 },
  medium: { pixelRatio: 1.5, shadowSize: 1024 },
  high: { pixelRatio: 2, shadowSize: 2048 },
};

/** Owns the renderer, camera, lights and camera motion. */
export class SceneManager {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.5, 260);
  readonly renderer: THREE.WebGLRenderer;
  readonly camPos = new THREE.Vector3(20, 18, 28);
  readonly camLook = new THREE.Vector3(0, 1, 0);
  private look = new THREE.Vector3(0, 1, 0);
  private base = new THREE.Vector3(20, 18, 28);
  private sun: THREE.DirectionalLight;
  private shakeAmount = 0;
  private observer: ResizeObserver;
  private container: HTMLElement;
  shakeEnabled = true;

  constructor(container: HTMLElement, quality: Quality) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.touchAction = "none";
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight("#dff1ff", "#7a9a4a", 1.35));
    this.sun = new THREE.DirectionalLight("#fff0d2", 2.3);
    this.sun.position.set(14, 26, 14);
    this.sun.castShadow = true;
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -25;
    c.right = c.top = 25;
    c.near = 5;
    c.far = 70;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    const back = new THREE.DirectionalLight("#b9c8ff", 0.7);
    back.position.set(-12, 10, -16);
    this.scene.add(back);

    this.setQuality(quality);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
  }

  setQuality(q: Quality) {
    const preset = QUALITY_PRESETS[q];
    const shadows = preset.shadowSize > 0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatio));
    const shadowStateChanged = this.renderer.shadowMap.enabled !== shadows || this.sun.castShadow !== shadows;
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    if (shadowStateChanged) {
      // Shadows change the compiled shader, so every material must recompile.
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.scene.traverse((obj) => {
        const mat = (obj as THREE.Mesh).material;
        if (!mat) return;
        if (Array.isArray(mat)) mat.forEach((m) => (m.needsUpdate = true));
        else mat.needsUpdate = true;
      });
    }
    if (preset.shadowSize > 0 && this.sun.shadow.mapSize.x !== preset.shadowSize) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
    }
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Extra distance needed on narrow (portrait) screens. */
  get distanceFactor() {
    return Math.pow(Math.max(1, 1.45 / this.camera.aspect), 0.6);
  }

  shake(amount: number) {
    if (this.shakeEnabled) this.shakeAmount = Math.min(1, this.shakeAmount + amount);
  }

  update(dt: number, rate: number) {
    const k = 1 - Math.exp(-dt * rate);
    this.base.lerp(this.camPos, k);
    this.look.lerp(this.camLook, k);
    this.camera.position.copy(this.base);
    if (this.shakeAmount > 0.001) {
      const s = this.shakeAmount * this.shakeAmount * 0.8;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.2);
    }
    this.camera.lookAt(this.look);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.observer.disconnect();
    disposeTree(this.scene);
    (this.scene.background as THREE.Texture | null)?.dispose?.();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
