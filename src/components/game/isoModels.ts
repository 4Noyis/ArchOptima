/**
 * Servislerin izometrik modelleri. Tek tanım iki yerde çizilir: 3B sahnede geometri (Board3D),
 * 2B tahtada, katalogda ve ayrıntı kartında SVG simge (IsoIcon). Böylece iki görünümde aynı nesne görülür.
 * Eksenler: x sağa, y yukarı, z izleyiciye. `at`, parçanın taban ortasıdır. Sıra arkadan öne, alttan üstedir.
 */
import type { Role, Shape } from "@/lib/game/components";

/** body/light/dark servis renginin tonları; led durum rengini alır. */
export type Tone = "body" | "light" | "dark" | "glass" | "line" | "led";
type V3 = [number, number, number];
export type Prim =
  | { k: "box"; at: V3; size: V3; tone: Tone }
  | { k: "cyl"; at: V3; r: number; h: number; tone: Tone }
  | { k: "sphere"; at: V3; r: number; tone: Tone }
  | { k: "ring"; at: V3; r: number; axis: "x" | "y"; tone: Tone };

const box = (at: V3, size: V3, tone: Tone = "body"): Prim => ({ k: "box", at, size, tone });
const cyl = (at: V3, r: number, h: number, tone: Tone = "body"): Prim => ({ k: "cyl", at, r, h, tone });

const laptop = (x: number, z: number): Prim[] => [
  box([x, 0, z], [0.98, 0.09, 0.66], "light"),
  box([x, 0.09, z - 0.28], [0.98, 0.68, 0.08]),
  box([x, 0.15, z - 0.235], [0.84, 0.55, 0.012], "glass"),
  box([x - 0.12, 0.5, z - 0.225], [0.44, 0.06, 0.01], "line"),
  box([x - 0.04, 0.34, z - 0.225], [0.6, 0.06, 0.01], "line"),
];
const drum = (x: number, z: number, r: number, bands: number, h: number): Prim[] =>
  Array.from({ length: bands }, (_, i) => i * h).flatMap((y, i) => [
    cyl([x, y, z], r, h - 0.06, i === bands - 1 ? "light" : "body"),
    ...(i < bands - 1 ? [cyl([x, y + h - 0.06, z], r * 0.94, 0.06, "dark")] : []),
    box([x + r * 0.1, y + h * 0.35, z + r - 0.01], [0.14, 0.09, 0.03], "led"),
  ]);

export const MODELS: Record<Shape, Prim[]> = {
  client: [...laptop(-0.42, -0.3), ...laptop(0.36, 0.36)],
  // Kenar: kaide üstünde dünya
  globe: [cyl([0, 0, 0], 0.52, 0.14, "dark"), { k: "sphere", at: [0, 0.16, 0], r: 0.62, tone: "body" }, { k: "ring", at: [0, 0.78, 0], r: 0.63, axis: "y", tone: "glass" }, { k: "ring", at: [0, 0.78, 0], r: 0.63, axis: "x", tone: "glass" }, box([0.05, 0.03, 0.51], [0.16, 0.08, 0.03], "led")],
  // Yük dengeleyici: üstünde "bir giriş, üç çıkış" işareti
  router: [
    box([0, 0, 0], [1.7, 0.46, 1.16]),
    box([-0.42, 0.46, 0], [0.56, 0.03, 0.12], "glass"),
    ...[-0.34, 0, 0.34].map((z) => box([0.3, 0.46, z], [0.72, 0.03, 0.12], "glass")),
    box([-0.1, 0.46, 0], [0.12, 0.03, 0.8], "glass"),
    ...[-0.6, -0.36, -0.12, 0.12].map((x) => box([x, 0.14, 0.585], [0.15, 0.15, 0.02], "dark")),
    box([0.58, 0.17, 0.585], [0.18, 0.1, 0.02], "led"),
  ],
  // Sunucu: raf dolabı
  rack: [
    box([0, 0, 0], [1.06, 1.56, 0.98]),
    ...[0.14, 0.48, 0.82, 1.16].flatMap((y): Prim[] => [box([0, y, 0.495], [0.88, 0.25, 0.02], "dark"), box([-0.14, y + 0.1, 0.51], [0.42, 0.05, 0.01], "light"), box([0.3, y + 0.08, 0.51], [0.13, 0.09, 0.01], "led")]),
    ...[0.4, 0.75, 1.1].map((y) => box([0.535, y, 0], [0.02, 0.06, 0.6], "dark")),
  ],
  // Önbellek: üst üste bellek katmanları
  disks: [0, 0.36, 0.72].flatMap((y, i): Prim[] => [box([0, y, 0], [1.24, 0.24, 1.24], i === 2 ? "light" : "body"), box([0.36, y + 0.07, 0.625], [0.18, 0.1, 0.02], "led"), ...(i < 2 ? [box([0, y + 0.24, 0], [0.9, 0.12, 0.9], "dark")] : [])]),
  // Kuyruk: taşıyıcı üstünde sırada bekleyen iletiler
  pipe: [box([0, 0, 0], [1.9, 0.24, 0.92], "dark"), ...[-0.68, -0.23, 0.22, 0.67].map((x, i) => box([x, 0.24, 0], [0.32, 0.42, 0.6], i === 3 ? "light" : "body")), box([0.72, 0.07, 0.465], [0.18, 0.1, 0.02], "led")],
  cylinder: drum(0, 0, 0.66, 3, 0.44),
  replica: [...drum(-0.36, -0.26, 0.4, 2, 0.44), ...drum(0.36, 0.3, 0.4, 2, 0.44)],
};

/** Servis rengi role göre: mavi ve mor tonlar. Aynı biçimi paylaşan roller (raf: sunucu, servis, işçi) renkle ayrılır. Yeşil, sarı ve kırmızı yalnız durum içindir. */
export const ROLE_COLOR: Record<Role, string> = {
  client: "#64748b",
  edge: "#2f9bd8",
  lb: "#1f6feb",
  app: "#5b7fb8",
  cache: "#1596b0",
  queue: "#6c66d6",
  db: "#2c539f",
  replica: "#7d9bd0",
  store: "#9c4f82",
  worker: "#a86cc4",
  service: "#4fb4d8",
  control: "#7a86a0",
  gate: "#8579cf",
};

const top = (p: Prim) => p.at[1] + (p.k === "box" ? p.size[1] : p.k === "cyl" ? p.h : p.k === "sphere" ? p.r * 2 : p.r);
/** Modelin yüksekliği; logo etiketi bunun üstünde durur. */
export const MODEL_HEIGHT = Object.fromEntries(Object.entries(MODELS).map(([k, prims]) => [k, Math.max(...prims.map(top))])) as Record<Shape, number>;
