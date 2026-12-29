export type Action = "attack" | "dodge" | "special" | "heavy" | "spin" | "pause";

/** Logical keys first (works on any layout), physical codes as a fallback. */
const ACTION_KEYS: Record<string, Action> = {
  " ": "dodge",
  Space: "dodge",
  e: "special",
  KeyE: "special",
  q: "heavy",
  KeyQ: "heavy",
  r: "spin",
  KeyR: "spin",
  Escape: "pause",
  p: "pause",
  KeyP: "pause",
};

/** Unified keyboard / mouse / touch input. Keyboard shortcuts use physical key positions,
 *  so they also work while a Persian keyboard layout is active. */
export class Input {
  keys = new Set<string>();
  joystick = { x: 0, y: 0 };
  mouse = { x: 0, y: 0 };
  usingMouse = false;
  blockHeld = false;
  attackHeld = false;
  attackHeldTime = 0;
  private queue = new Set<Action>();
  private cleanup: (() => void)[] = [];

  attach(canvas: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(target: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void) => {
      target.addEventListener(type, fn as EventListener);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener));
    };
    on(window, "keydown", (e) => {
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code) && !(e.target instanceof HTMLInputElement)) e.preventDefault();
      const logical = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys.add(e.code);
      this.keys.add(logical);
      if (e.repeat) return;
      const action = ACTION_KEYS[logical] ?? ACTION_KEYS[e.code];
      if (action) this.press(action);
      if (logical === "j" || e.code === "KeyJ") this.startAttack();
    });
    on(window, "keyup", (e) => {
      const logical = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys.delete(e.code);
      this.keys.delete(logical);
      if (logical === "j" || e.code === "KeyJ") this.attackHeld = false;
    });
    on(window, "blur", () => this.releaseAll());
    on(canvas, "pointerdown", (e) => {
      if (e.pointerType !== "mouse") return;
      this.usingMouse = true;
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      if (e.button === 0) this.startAttack();
      if (e.button === 2) this.blockHeld = true;
    });
    on(window, "pointerup", (e) => {
      if (e.pointerType !== "mouse") return;
      if (e.button === 0) this.attackHeld = false;
      if (e.button === 2) this.blockHeld = false;
    });
    on(window, "pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      this.usingMouse = true;
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    on(canvas, "contextmenu", (e) => e.preventDefault());
  }

  press(a: Action) {
    this.queue.add(a);
  }

  startAttack() {
    this.attackHeld = true;
    this.attackHeldTime = 0;
    this.press("attack");
  }

  consume(a: Action): boolean {
    return this.queue.delete(a);
  }

  moveVector(): { x: number; y: number } {
    let x = this.joystick.x;
    let y = this.joystick.y;
    const k = this.keys;
    if (k.has("KeyA") || k.has("a") || k.has("ArrowLeft")) x -= 1;
    if (k.has("KeyD") || k.has("d") || k.has("ArrowRight")) x += 1;
    if (k.has("KeyW") || k.has("w") || k.has("ArrowUp")) y -= 1;
    if (k.has("KeyS") || k.has("s") || k.has("ArrowDown")) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  clearQueue() {
    this.queue.clear();
  }

  releaseAll() {
    this.keys.clear();
    this.blockHeld = false;
    this.attackHeld = false;
    this.joystick.x = this.joystick.y = 0;
  }

  dispose() {
    this.cleanup.forEach((f) => f());
    this.cleanup = [];
  }
}
