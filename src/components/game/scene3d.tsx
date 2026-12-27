/**
 * 3B sahnenin çizim araçları: tuvalde üretilen dokular (zemin, etiket, paket) ve düz gölgeli model parçaları.
 * Dokular modül içinde önbelleklenir; sahne kapanınca disposeScene() ile GPU'dan bırakılır.
 */
import { Edges } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { MODELS, type Prim, type Tone } from "./isoModels";
import type { Shape } from "@/lib/game/components";
import { PACKET_PATH, TONE_COLOR, type PacketShape } from "./shared";

export const INK = "#0f1f38";
export const FLOOR = "#eef3f9";

const cache = new Map<string, THREE.Texture>();
const materials = new Map<string, THREE.SpriteMaterial>();

export function disposeScene() {
  materials.forEach((m) => m.dispose());
  cache.forEach((t) => t.dispose());
}

function canvasTexture(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.lineCap = ctx.lineJoin = "round";
  draw(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

/** Sivri ucu yukarıda altıgen yolu. */
function hexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(cx + Math.sin((i * Math.PI) / 3) * r, cy - Math.cos((i * Math.PI) / 3) * r);
  ctx.closePath();
}

/** Teknik çalışma yüzeyi: ince ızgara ve ortası artılı altıgen yuvalar. */
export const floorSheet = (sw: number, sd: number, slots: { x: number; z: number }[], radius: number) =>
  canvasTexture("floor", Math.round(sw * 100), Math.round(sd * 100), (ctx) => {
    const [w, h] = [sw * 100, sd * 100];
    ctx.fillStyle = FLOOR;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#dbe4ef";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = (w / 2) % 65; x < w; x += 65) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = (h / 2) % 65; y < h; y += 65) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    for (const s of slots) {
      const [x, y] = [(s.x + sw / 2) * 100, (s.z + sd / 2) * 100];
      hexPath(ctx, x, y, radius * 100);
      ctx.fillStyle = "#ffffffd9";
      ctx.fill();
      ctx.strokeStyle = "#93a8c3";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = "#a9bacf";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 16, y);
      ctx.lineTo(x + 16, y);
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x, y + 16);
      ctx.stroke();
    }
  });

/** Bırakma hedefi: uygunsa ✓, değilse × (renk malzemeden). */
export const cellMark = (ok: boolean) =>
  canvasTexture(`cell-${ok}`, 256, 256, (ctx) => {
    hexPath(ctx, 128, 128, 118);
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.lineWidth = 14;
    ctx.stroke(new Path2D(ok ? "M98 130L120 152L160 106" : "M102 102L154 154M154 102L102 154"));
  });

/** Zeminle temas gölgesi. */
export const contactShadow = () =>
  canvasTexture("shadow", 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
    g.addColorStop(0, "rgba(15,31,56,0.55)");
    g.addColorStop(1, "rgba(15,31,56,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });

/** Modelin üstündeki logo etiketi: ikon ya da kısa harf. */
export const badge = (key: string, path: string | undefined, text: string | undefined, color: string) =>
  canvasTexture(`badge-${key}`, 160, 160, (ctx) => {
    ctx.beginPath();
    ctx.roundRect(14, 14, 132, 132, 30);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.strokeStyle = "#93a8c3";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = color;
    if (path) {
      ctx.translate(38, 38);
      ctx.scale(84 / 24, 84 / 24);
      ctx.fill(new Path2D(path));
    } else if (text) {
      ctx.font = "700 60px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 80, 84);
    }
  });

/** Paket biçimleri ±7,5 birimlik karede çizili (shared.ts → PACKET_PATH); 64 px'lik dokuyu bu ölçekle doldurur. */
const PACKET_SCALE = 3.75;

/** Bağlantıda ilerleyen istek: biçimi trafik türünü gösterir; düşen istek kırmızı ×. Malzemeler paylaşılır. */
export function packetMaterial(shape: PacketShape, color: string, drop: boolean): THREE.SpriteMaterial {
  const key = drop ? "drop" : `packet-${shape}-${color}`;
  let m = materials.get(key);
  if (!m) {
    const map = canvasTexture(key, 64, 64, (ctx) => {
      ctx.translate(32, 32);
      ctx.strokeStyle = "#fff";
      if (drop) {
        const disc = new Path2D("M-26 0a26 26 0 1 0 52 0a26 26 0 1 0-52 0z");
        ctx.lineWidth = 7;
        ctx.fillStyle = TONE_COLOR.bad;
        ctx.stroke(disc);
        ctx.fill(disc);
        ctx.stroke(new Path2D("M-9-9L9 9M9-9L-9 9"));
        return;
      }
      const path = new Path2D(PACKET_PATH[shape]);
      ctx.scale(PACKET_SCALE, PACKET_SCALE);
      ctx.lineWidth = 7 / PACKET_SCALE;
      ctx.fillStyle = color;
      ctx.stroke(path);
      ctx.fill(path);
    });
    m = new THREE.SpriteMaterial({ map, depthWrite: false });
    materials.set(key, m);
  }
  return m;
}

const lerp = (c: string, to: string, k: number) => `#${new THREE.Color(c).lerp(new THREE.Color(to), k).getHexString()}`;
function toneColor(tone: Tone, color: string, led: string, dim: boolean): string {
  if (tone === "led") return led;
  if (tone === "line") return "#33486a";
  const c = tone === "glass" ? "#ffffff" : tone === "light" ? lerp(color, "#ffffff", 0.42) : tone === "dark" ? lerp(color, INK, 0.62) : color;
  return dim ? lerp(c, "#cdd8e6", 0.6) : c;
}

function Piece({ p, color, basic }: { p: Prim; color: string; basic: boolean }) {
  const [x, y, z] = p.at;
  // Yalnız gövdeler ince kenar çizgisi alır; ayrıntılar sade kalır.
  const outlined = !basic && p.tone !== "glass" && p.k !== "ring" && (p.k !== "box" || Math.min(...p.size) > 0.06);
  const h = p.k === "box" ? p.size[1] : p.k === "cyl" ? p.h : 0;
  return (
    <mesh position={[x, p.k === "sphere" ? y + p.r : y + h / 2, z]} rotation={p.k === "ring" ? (p.axis === "y" ? [Math.PI / 2, 0, 0] : [0, Math.PI / 2, 0]) : undefined}>
      {p.k === "box" && <boxGeometry args={p.size} />}
      {p.k === "cyl" && <cylinderGeometry args={[p.r, p.r, p.h, 36]} />}
      {p.k === "sphere" && <sphereGeometry args={[p.r, 32, 20]} />}
      {p.k === "ring" && <torusGeometry args={[p.r, 0.028, 8, 48]} />}
      {basic ? <meshBasicMaterial color={color} /> : <meshLambertMaterial color={color} />}
      {outlined && <Edges threshold={30} lineWidth={1.1} color={lerp(color, INK, 0.55)} />}
    </mesh>
  );
}

/** Servisin modeli. Soluk (boşta/arızalı) model griye çekilir; ışıkları durum rengindedir. */
export function Model({ shape, color, led, dim }: { shape: Shape; color: string; led: string; dim: boolean }) {
  const pieces = useMemo(() => MODELS[shape].map((p) => ({ p, color: toneColor(p.tone, color, led, dim) })), [shape, color, led, dim]);
  return pieces.map(({ p, color }, i) => <Piece key={i} p={p} color={color} basic={p.tone === "led" || p.tone === "line"} />);
}
