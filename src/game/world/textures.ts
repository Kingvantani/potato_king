import * as THREE from "three";

function canvasTexture(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, repeat = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

export const grassTexture = () =>
  canvasTexture(512, (c, s) => {
    c.fillStyle = "#6fbf3f";
    c.fillRect(0, 0, s, s);
    const blob = (x: number, y: number, r: number, color: string) => {
      // draw wrapped so the texture tiles seamlessly
      for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, color);
        g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
        c.fillStyle = g;
        c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    };
    for (let i = 0; i < 40; i++) blob(Math.random() * s, Math.random() * s, 30 + Math.random() * 60, i % 2 ? "rgba(150,215,70,0.45)" : "rgba(60,145,50,0.4)");
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      c.strokeStyle = ["#57a832", "#8bd24e", "#4b9a2e", "#a4dc5c"][i % 4];
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.random() * 4 - 2, y - 4 - Math.random() * 6);
      c.stroke();
    }
  }, 10);

export const stoneTexture = () =>
  canvasTexture(256, (c, s) => {
    c.fillStyle = "#9a8a70";
    c.fillRect(0, 0, s, s);
    const n = 4;
    const cell = s / n;
    for (let y = 0; y < n; y++)
      for (let x = -1; x < n; x++) {
        const ox = x * cell + (y % 2) * cell * 0.5;
        const l = 66 + Math.random() * 12;
        c.fillStyle = `hsl(38, ${18 + Math.random() * 12}%, ${l}%)`;
        c.beginPath();
        c.roundRect(ox + 3, y * cell + 3, cell - 6, cell - 6, 13);
        c.fill();
        c.fillStyle = "rgba(255,255,255,0.22)";
        c.fillRect(ox + 10, y * cell + 7, cell - 24, 4);
      }
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(80,60,40,${Math.random() * 0.18})`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });

export const woodTexture = () =>
  canvasTexture(256, (c, s) => {
    c.fillStyle = "#a96b32";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = `rgba(${Math.random() > 0.5 ? "70,35,10" : "225,165,90"},${0.15 + Math.random() * 0.3})`;
      c.lineWidth = 1 + Math.random() * 3;
      const x = Math.random() * s;
      c.beginPath();
      c.moveTo(x, 0);
      c.bezierCurveTo(x + 10, s * 0.3, x - 10, s * 0.6, x + 4, s);
      c.stroke();
    }
  });

export const skyTexture = () => {
  const t = canvasTexture(256, (c, s) => {
    const g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, "#4a9fe8");
    g.addColorStop(0.6, "#a8dcf5");
    g.addColorStop(1, "#ffe7b8");
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};
