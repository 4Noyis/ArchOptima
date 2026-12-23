import * as THREE from "three";
import { tTr, upper, type Lang, type T } from "@/i18n/core";
import type { GraphNode } from "@/lib/engine/types";
import { logoFor, readableHex, type Logo } from "@/lib/logos";
import { kindColor, palette } from "@/lib/theme";
import { NODE_WIDTH, nodeHeight } from "../diagram/layout";
import { kindStyle, phaseLabel, primaryLogoId } from "../diagram/parts";

/** Doku çözünürlüğü: yerleşim pikseli başına kanvas pikseli. */
const K = 3;

const fontFamily = () =>
  typeof document === "undefined" ? "sans-serif" : getComputedStyle(document.body).fontFamily || "sans-serif";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: Logo, x: number, y: number, size: number) {
  const color = readableHex(logo.hex);
  if (logo.kind === "icon") {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(logo.path));
    ctx.restore();
    return;
  }
  ctx.fillStyle = color;
  roundRect(ctx, x, y, size, size, size * 0.18);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `700 ${size * (logo.text.length > 2 ? 0.38 : 0.5)}px ${fontFamily()}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(logo.text, x + size / 2, y + size / 2 + size * 0.04);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function finish(canvas: HTMLCanvasElement) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

const chipLabel = (tool: GraphNode["tools"][number], t: T) => (tool.owned ? tool.name : t("{name} · öneri", { name: tool.name }));

/** Kartın gereken yüksekliği (yerleşim pikseli): çip satırları kanvasta ölçülür. */
function cardHeight(ctx: CanvasRenderingContext2D, n: GraphNode, t: T): number {
  const w = NODE_WIDTH * K;
  const pad = 12 * K;
  let h = 10 + 22 + 4 + (n.sublabel || n.phase ? 16 : 0) + 8;
  if (n.tools.length) {
    ctx.font = `500 ${11 * K}px ${fontFamily()}`;
    let rows = 1;
    let x = pad;
    for (const tool of n.tools) {
      const cw = Math.min(ctx.measureText(chipLabel(tool, t)).width, w - pad * 2 - 24 * K) + 26 * K;
      if (x + cw > w - pad) {
        rows++;
        x = pad;
      }
      x += cw + 5 * K;
    }
    h += 4 + rows * 20 + (rows - 1) * 6 + 4;
  }
  return Math.max(h, nodeHeight(n) - 8);
}

/** Düğümün üst yüzüne yapışan kart dokusu (başlık, alt başlık, logolu araç çipleri). */
export function cardTexture(n: GraphNode, runtime?: string, t: T = tTr, lang: Lang = "tr"): { tex: THREE.CanvasTexture; depthPx: number } {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const depthPx = cardHeight(ctx, n, t);
  const w = NODE_WIDTH * K;
  const h = depthPx * K;
  canvas.width = w;
  canvas.height = h;
  const ff = fontFamily();
  const color = kindStyle[n.kind].color;

  // zemin
  roundRect(ctx, 0, 0, w, h, 12 * K);
  ctx.fillStyle = palette.card;
  ctx.fill();
  if (n.kind === "env") {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, `${color}33`);
    g.addColorStop(0.6, `${color}00`);
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.strokeStyle = `${color}55`;
  ctx.lineWidth = 1.5 * K;
  ctx.stroke();
  // sol renk şeridi
  ctx.fillStyle = color;
  roundRect(ctx, 0, 12 * K, 3 * K, h - 24 * K, 1.5 * K);
  ctx.fill();

  // başlık satırı: ana logo (yoksa tür simgesi) + etiket
  const pad = 12 * K;
  const top = 10 * K;
  const badge = 22 * K;
  const logoId = primaryLogoId(n, runtime);
  const logo = logoId ? logoFor(logoId) : undefined;
  ctx.fillStyle = `${color}1c`;
  roundRect(ctx, pad, top, badge, badge, 6 * K);
  ctx.fill();
  if (logo) {
    drawLogo(ctx, logo, pad + 4 * K, top + 4 * K, badge - 8 * K);
  } else {
    ctx.fillStyle = color;
    ctx.font = `700 ${10 * K}px ${ff}`;
    ctx.textAlign = "center";
    ctx.fillText(kindStyle[n.kind].icon, pad + badge / 2, top + badge / 2 + 3.5 * K);
    ctx.textAlign = "left";
  }

  const isGate = n.kind === "gate" || n.gate;
  ctx.fillStyle = palette.ink;
  ctx.font = `600 ${13.5 * K}px ${ff}`;
  ctx.fillText(fitText(ctx, n.label, w - pad * 2 - badge - (isGate ? 44 * K : 8 * K)), pad + badge + 8 * K, top + 15.5 * K);
  if (isGate) {
    ctx.fillStyle = `${kindColor.gate}26`;
    roundRect(ctx, w - pad - 34 * K, top + 4 * K, 34 * K, 14 * K, 3 * K);
    ctx.fill();
    ctx.fillStyle = kindColor.gate;
    ctx.font = `700 ${8.5 * K}px ${ff}`;
    ctx.fillText(t("KAPI"), w - pad - 29 * K, top + 14 * K);
  }

  let y = top + badge + 4 * K;
  const sub = n.sublabel ?? (n.phase ? upper(t(phaseLabel[n.phase]), lang) : undefined);
  if (sub) {
    const prod = n.kind === "env" && n.sublabel?.includes("·");
    ctx.fillStyle = prod ? kindColor.env : palette.muted;
    ctx.font = `${prod ? 600 : 400} ${11 * K}px ${ff}`;
    ctx.fillText(fitText(ctx, sub, w - pad * 2), pad, y + 8 * K);
    y += 16 * K;
  }

  // araç çipleri
  if (n.tools.length) {
    y += 4 * K;
    let x = pad;
    const chipH = 20 * K;
    ctx.font = `500 ${11 * K}px ${ff}`;
    for (const tool of n.tools) {
      const label = chipLabel(tool, t);
      const tw = Math.min(ctx.measureText(label).width, w - pad * 2 - 24 * K);
      const cw = tw + 26 * K;
      if (x + cw > w - pad) {
        x = pad;
        y += chipH + 6 * K;
      }
      roundRect(ctx, x, y, cw, chipH, 5 * K);
      if (tool.owned) {
        ctx.fillStyle = palette.sand;
        ctx.fill();
        ctx.strokeStyle = palette.line;
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = `${color}aa`;
        ctx.setLineDash([4 * K, 3 * K]);
      }
      ctx.lineWidth = 1.2 * K;
      ctx.stroke();
      ctx.setLineDash([]);
      const lg = logoFor(tool.id);
      if (lg) drawLogo(ctx, lg, x + 5 * K, y + 4 * K, 12 * K);
      ctx.fillStyle = tool.owned ? palette.ink : palette.muted;
      ctx.fillText(fitText(ctx, label, tw), x + 21 * K, y + 14 * K);
      x += cw + 5 * K;
    }
  }
  return { tex: finish(canvas), depthPx };
}

/** Şerit platformunun üstüne yatırılan şerit başlığı. */
export function laneLabelTexture(label: string, color: string, lang: Lang = "tr"): { tex: THREE.CanvasTexture; aspect: number } {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = `600 ${13 * K}px ${fontFamily()}`;
  ctx.font = font;
  const text = upper(label, lang);
  const w = Math.ceil(ctx.measureText(text).width + 8 * K);
  const h = 20 * K;
  canvas.width = w;
  canvas.height = h;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, 2 * K, 15 * K);
  return { tex: finish(canvas), aspect: w / h };
}

/** "Tamamlandı" rozeti. */
export function checkTexture(): THREE.CanvasTexture {
  const s = 64;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = kindColor.env;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(18, 33);
  ctx.lineTo(28, 43);
  ctx.lineTo(47, 22);
  ctx.stroke();
  return finish(canvas);
}

/**
 * Küpün üst yüzü: kâğıt zemin, tür renginde ince çerçeve ve ortada büyük logo
 * (logo yoksa tür simgesi). Kapılarda köşede okra elmas.
 */
export function topTexture(n: GraphNode, runtime?: string): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d")!;
  const color = kindStyle[n.kind].color;
  ctx.fillStyle = palette.card;
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = `${color}`;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 6;
  roundRect(ctx, 14, 14, s - 28, s - 28, 22);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Araçları olan bölgelerde logolar üstteki nesnelerde (araç pulları) durur; yüz sade kalır.
  const id = n.tools.length ? undefined : primaryLogoId(n, runtime);
  const logo = id ? logoFor(id) : undefined;
  const ls = 116;
  if (n.tools.length) {
    // yalnız çerçeve
  } else if (logo) {
    drawLogo(ctx, logo, (s - ls) / 2, (s - ls) / 2, ls);
  } else {
    ctx.fillStyle = color;
    ctx.font = `700 64px ${fontFamily()}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(kindStyle[n.kind].icon, s / 2, s / 2 + 4);
  }
  if (n.kind === "gate" || n.gate) {
    ctx.fillStyle = kindColor.gate;
    ctx.beginPath();
    ctx.moveTo(s - 40, 26);
    ctx.lineTo(s - 24, 42);
    ctx.lineTo(s - 40, 58);
    ctx.lineTo(s - 56, 42);
    ctx.closePath();
    ctx.fill();
  }
  return finish(canvas);
}

/**
 * Araç nesnesinin (pul) üst yüzü. Beyan edilen araç düz kenarlı; önerilen araç
 * kesik çizgili kil kenarlı — iki durum görsel olarak karışmaz.
 */
export function toolTexture(toolId: string, status: "declared" | "recommended"): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = palette.card;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 7;
  if (status === "recommended") {
    ctx.strokeStyle = palette.clay;
    ctx.setLineDash([12, 9]);
  } else {
    ctx.strokeStyle = palette.ink;
    ctx.globalAlpha = 0.55;
  }
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  const logo = logoFor(toolId);
  if (logo) drawLogo(ctx, logo, s * 0.25, s * 0.25, s * 0.5);
  return finish(canvas);
}
