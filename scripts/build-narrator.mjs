/**
 * Mimar'ın pozlarını üretir: `node scripts/build-narrator.mjs [önizleme.png]`
 *
 * Kafa ve kapüşon, asıl çizimden (assets/narrator.webp) piksel piksel alınır; kaşlar oradan kesilip taşınır.
 * Gözler, ağız, kollar ve eller aynı kontur kalınlığıyla burada çizilir. Asıl çizimdeki kâğıdın yerini ozalit rulosu alır; yumruk asıl çizimden, rulonun üstüne biner. Her poz iki yöne bakar:
 * `poz-left` balonun solunda, `poz-right` sağında durur. Aynalanan tik ters dönmez.
 * Yeni poz eklerken `Pose` türüne (lib/game/story.ts) ve components/game/poses.ts'e de ekleyin.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), "../src/components/game/assets");
const OUT = join(ASSETS, "poses");
const W = 688;
const H = 883;
const INK = "#21130a";
const SKIN = "#fdd0a4";
const HOOD = "#52443b";
const BLUE = "#2f74dc";

/* ------------------------------ Asıl çizimden parçalar ------------------------------ */
const source = join(ASSETS, "narrator.webp");
const { data: px } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const uri = (buf) => `data:image/png;base64,${buf.toString("base64")}`;
const original = uri(await sharp(source).png().toBuffer());

const inside = (poly, x, y) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
/** Tenin üstündeki koyu çizgileri saydam zeminle keser. */
async function lift(poly) {
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!inside(poly, x, y)) continue;
      const i = (y * W + x) * 4;
      const a = Math.max(0, Math.min(1, (205 - px[i]) / 60));
      out[i] = px[i];
      out[i + 1] = px[i + 1];
      out[i + 2] = px[i + 2];
      out[i + 3] = Math.round(a * 255);
    }
  return uri(await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer());
}
const BROW_L = [[206, 340], [222, 300], [290, 281], [345, 284], [368, 300], [368, 333], [330, 334], [290, 336], [240, 345], [214, 359], [206, 356]];
const BROW_R = [[403, 285], [440, 258], [480, 255], [500, 262], [509, 278], [510, 294], [480, 306], [447, 321], [417, 329], [403, 324]];
const PALM = [[508, 700], [510, 640], [530, 600], [570, 575], [625, 580], [688, 600], [688, 672], [640, 700], [574, 703], [560, 702], [540, 701], [522, 688]];
const browL = await lift(BROW_L);
const browR = await lift(BROW_R);
const pts = (p) => p.map((q) => q.join()).join(" ");

/* ------------------------------ Çizim yardımcıları ------------------------------ */
const line = (d, w = 9, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const tube = (d, w, fill) => line(d, w + 23, INK) + line(d, w, fill);
const at = (x, y, r, body, flip = 1, s = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${flip * s} ${s})">${body}</g>`;
const finger = (d, w = 25) => tube(d, w, SKIN);
const fine = (d) => line(d, 6, "#6b3d1c");
const oval = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${SKIN}" stroke="${INK}" stroke-width="11.5" paint-order="stroke"/>`;
const plain = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${SKIN}"/>`;

/** Kol: omuz-dirsek-bilek hattı ve bilekte kalın manşet. `joint` omuzdaki konturu gövdeye açar. */
const arm = (d, cuff, folds = "", w = 92, joint) => tube(d, w, HOOD) + (joint ? `<circle cx="${joint[0]}" cy="${joint[1]}" r="${w / 2 + 1}" fill="${HOOD}"/>` : "") + tube(cuff, 26, HOOD) + (folds && line(folds, 7));

/* Eller: bilek (0,0), parmaklar yukarı. Asıl çizimdeki gibi üç parmak ve başparmak. */
const HANDS = {
  open: oval(0, -44, 42, 44) + finger("M-24 -62L-38 -112") + finger("M22 -62L34 -112") + finger("M0 -66L-2 -126") + finger("M34 -34Q54 -44 66 -66", 24) + plain(0, -42, 41, 42) + fine("M-16 -30Q0 -46 20 -40"),
  point: oval(0, -40, 42, 40) + finger("M-16 -56L-20 -132", 28) + plain(-10, -40, 30, 32) + finger("M12 -66L14 -46", 24) + finger("M34 -58L34 -40", 22) + plain(6, -26, 34, 22) + finger("M-24 -28Q-4 -34 14 -28", 22) + plain(-22, -26, 14, 14),
  thumb: oval(0, -42, 46, 42) + finger("M-18 -62Q-26 -90 -18 -118", 30) + plain(-14, -46, 28, 30) + finger("M2 -66H32", 21) + finger("M2 -42H36", 21) + finger("M2 -18H30", 21) + plain(-14, -42, 22, 34),
  fist: oval(0, -34, 36, 36) + finger("M-20 -48L-20 -62", 19) + finger("M2 -50L2 -66", 19) + finger("M22 -48L23 -60", 19) + plain(0, -34, 34, 30),
  chin: oval(0, -38, 44, 40) + finger("M26 -52Q44 -86 44 -122", 26) + plain(6, -42, 36, 34) + finger("M-28 -62H2", 21) + finger("M-32 -40H0", 21) + finger("M-26 -18H2", 21) + plain(14, -38, 22, 34),
};

/* ------------------------------ Yüz ------------------------------ */
const eye = (n, { open = 0.5, look = [0, 0], small = 1, shut } = {}) => {
  const [cx, cy, rx, ry] = n ? [482, 384, 39, 42] : [309, 411, 49, 47];
  const id = `eye${n}`;
  if (shut === "smile") return `<g transform="rotate(-9 ${cx} ${cy})">${line(`M${cx - rx + 4} ${cy + 12}Q${cx} ${cy - 40} ${cx + rx - 4} ${cy + 12}`, 11)}</g>`;
  if (shut === "calm") return `<g transform="rotate(-9 ${cx} ${cy})">${line(`M${cx - rx + 2} ${cy - 4}Q${cx} ${cy + 26} ${cx + rx - 2} ${cy - 4}`, 11)}</g>`;
  // Göz kapağı: açıklık arttıkça yukarı çıkar ve kavislenir
  const top = cy + ry - 2 * ry * (0.24 + 0.72 * open);
  const bend = 6 + 30 * Math.max(0, open - 0.45);
  const lid = `M${cx - rx - 2} ${top + bend}Q${cx} ${top - bend} ${cx + rx + 2} ${top + bend}`;
  const ix = cx + 8 + look[0];
  const iy = cy + 2 + look[1];
  return `<g transform="rotate(-9 ${cx} ${cy})"><clipPath id="${id}"><path d="${lid}V${cy + ry + 9}H${cx - rx - 9}Z"/></clipPath>
    <g clip-path="url(#${id})"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fdead3"/><ellipse cx="${ix}" cy="${iy}" rx="${20 * small}" ry="${27 * small}" fill="#2b3009"/><ellipse cx="${ix}" cy="${iy + 9 * small}" rx="${15 * small}" ry="${16 * small}" fill="#36450f"/>${open > 0.6 ? `<circle cx="${ix + 6 * small}" cy="${iy - 11 * small}" r="${5.5 * small}" fill="#fff"/>` : ""}</g>
    ${line(lid, 10.5)}${open < 0.8 ? line(`M${cx - rx + 14} ${top - 15}Q${cx - 14} ${top - 25} ${cx + 4} ${top - 24}`, 4.5, "#a8683c") : ""}${line(`M${cx - 4} ${cy + ry + 1}Q${cx + 16} ${cy + ry + 2} ${cx + 30} ${cy + ry - 11}`, 4.5, "#a8683c")}</g>`;
};
const MOUTHS = {
  flat: line("M410 509Q434 498 458 500", 7),
  smile: line("M400 503Q434 526 468 494", 7.5),
  skew: line("M412 512Q430 514 442 504T466 497", 7.5),
  frown: line("M406 516Q432 492 462 507", 7.5),
  small: `<ellipse cx="436" cy="507" rx="13" ry="11" transform="rotate(-9 436 507)" fill="#6d2a1c" stroke="${INK}" stroke-width="7"/>`,
  gasp: `<path d="M408 520Q412 496 436 494Q460 492 464 510Q450 505 436 508Q420 510 408 520Z" fill="#6d2a1c" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`,
  grin: `<path d="M392 503Q434 506 474 490Q472 527 438 530Q404 531 392 503Z" fill="#6d2a1c" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/><path d="M400 506Q434 508 468 495L466 503Q436 515 404 513Z" fill="#fff"/>`,
};
const brow = (img, [cx, cy], [dx, dy, r] = [0, 0, 0]) => `<image href="${img}" width="${W}" height="${H}" transform="translate(${dx} ${dy}) rotate(${r} ${cx} ${cy})"/>`;
const face = ({ eyes = [{}, {}], brows = [], mouth = "flat" }) => `
  <g filter="url(#soft)" fill="${SKIN}">
    <polygon points="${pts(BROW_L)}"/><polygon points="${pts(BROW_R)}"/>
    <ellipse cx="310" cy="413" rx="65" ry="52" transform="rotate(-9 310 413)"/>
    <ellipse cx="483" cy="383" rx="40" ry="50" transform="rotate(-9 483 383)"/>
    <path d="M447 372L517 356" stroke="${SKIN}" stroke-width="15" stroke-linecap="round"/>
    <path d="M410 509Q434 499 458 501" stroke="${SKIN}" stroke-width="17" stroke-linecap="round"/>
  </g>
  ${eye(0, eyes[0])}${eye(1, eyes[1])}
  ${brow(browL, [288, 318], brows[0])}${brow(browR, [456, 292], brows[1])}${MOUTHS[mouth]}`;

/* ------------------------------ Gövde ------------------------------ */
const TORSO = `<path d="M108 872C100 800 90 720 128 660Q300 600 470 640C512 700 508 800 498 872Q300 880 108 872Z" fill="${HOOD}" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/>`;
const COLLAR = `<path d="M126 560C120 600 120 626 126 643C118 660 116 670 120 690C150 656 172 643 205 643C270 644 332 668 352 700C372 692 398 682 430 664Q450 654 468 654C474 650 478 654 482 660C492 640 494 600 484 566Z" fill="${HOOD}" stroke="${INK}" stroke-width="11.5" stroke-linejoin="round"/>
  <path d="M289 570V612Q316 628 347 674Q378 652 396 622V570Z" fill="#ffc695" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
  `;
const RIGHT_HOOD = `<path d="M389 540H514L520 600L515 636L503 655L488 664L470 690L430 702L402 712L396 660L389 604Z"/>`;
const HEAD_MASK = `<path d="M-20 -20H780V562H560V572H514V590H293V604H-20Z"/><path d="M70 560H291V606L262 608L225 617L188 631L172 650L106 712L80 690Z"/><rect x="291" y="560" width="99" height="44"/>${RIGHT_HOOD}`;
/** Sol kol: kâğıdın solunda kalan bölüm. */
const ARM_MASK = `${HEAD_MASK}<path d="M-20 540H172V645L190 702L226 716L226 796L214 808L214 832L196 866L170 900H-20Z"/>`;
/** Asıl duruş: kâğıt dışında her şey. */
const SHEET = "172,634 336,602 354,618 406,812 398,828 240,862 216,850 214,808 214,700 192,702";
const FIST = [[134, 760], [138, 730], [153, 709], [180, 697], [205, 697], [226, 704], [233, 718], [233, 734], [240, 750], [239, 766], [242, 785], [237, 798], [224, 805], [209, 808], [205, 819], [185, 829], [164, 822], [146, 800]];
/** Yumruk; konturuna bulaşan kâğıt beyazı mürekkebe çevrilir (ten sıcak, kâğıt nötrdür). */
const fist = await (async () => {
  const out = Buffer.alloc(W * H * 4);
  for (let y = 690; y < 835; y++)
    for (let x = 130; x < 246; x++) {
      if (!inside(FIST, x, y)) continue;
      const i = (y * W + x) * 4;
      const edge = x > 196 && (y < 712 || x > 226 || y > 798);
      const paper = edge && px[i] > 60 && px[i + 2] > px[i] * 0.74;
      out.set(paper ? [33, 19, 10, 255] : px.subarray(i, i + 4), i);
    }
  return uri(await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer());
})();
/** Rulo: kol altından yukarı uzanan ozalit. */
const ROLL = `<g transform="translate(222 752) rotate(33)">
  <path d="M-31 -152V104Q0 122 31 104V-152Z" fill="${BLUE}" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/>
  ${line("M-16 -132V104", 7, "#5b97f0")}${line("M14 -118V-66M14 -50V-40", 4.5, "#cfe2ff")}
  <path d="M-31 -92Q0 -76 31 -92V-72Q0 -56 -31 -72Z" fill="#fff" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
  <ellipse cy="-152" rx="31" ry="15" fill="#cfe2ff" stroke="${INK}" stroke-width="11"/>${line("M12 -152Q8 -160 -4 -158Q-16 -154 -8 -148Q0 -145 4 -151", 5)}</g>`;
/** Açılmış çizim: iki sunuculu küçük bir şema ve tik. Tik aynalanınca düz kalsın diye burada ters çizilir. */
const PLAN = (flip) => {
  const box = (x, y) => `<rect x="${x - 15}" y="${y - 11}" width="30" height="22" rx="4" fill="none" stroke="#fff" stroke-width="5"/>`;
  const tick = "M-30 8L-6 36L44 -30";
  return `<g transform="translate(296 733) rotate(-11)">
    <path d="M-76 -92H76V92H-76Z" fill="${BLUE}" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/>
    ${line("M-38 -84V84M0 -84V84M38 -84V84M-70 -46H70M-70 0H70M-70 46H70", 2, "#5b97f0")}
    ${box(0, -58)}${box(-36, -14)}${box(40, -14)}${line("M-8 -45L-28 -27M8 -45L32 -27", 5, "#fff")}
    <g transform="translate(6 32) scale(${flip ? -1 : 1} 1)">${line(tick, 31)}${line(tick, 20, "#fff")}${line(tick, 12, "#1f9d55")}</g>
    ${tube("M-78 -94H78", 13, "#cfe2ff")}${tube("M-78 94H78", 13, "#cfe2ff")}</g>`;
};
const held = (body) => `${body}<image href="${fist}" width="${W}" height="${H}"/>`;

const RAISED = arm("M446 724Q500 850 566 800T602 640", "M570 622L630 616", "", 92, [436, 724]);

/* ------------------------------ Pozlar ------------------------------ */
const POSES = {
  /** El sallar: karşılama. */
  wave: { holds: "roll", front: RAISED + at(596, 604, 0, HANDS.open), eyes: [{ open: 0.66 }, { open: 0.66 }], brows: [[0, -8, 0], [0, -8, 0]], mouth: "smile" },
  /** Balonu ya da işaretli alanı gösterir. */
  point: { holds: "roll", front: arm("M446 724Q480 850 530 800T540 706", "M512 690L572 684", "", 88, [436, 724]) + at(518, 652, 82, HANDS.point, 1, 0.98), eyes: [{ open: 0.55, look: [12, 2] }, { open: 0.6, look: [8, 2] }], brows: [[0, 0, 0], [0, -14, -4]], mouth: "skew" },
  /** Eli çenesinde, yukarı bakar: soru sorarken. */
  think: {
    front: arm("M150 724Q50 850 170 838L330 830", "M356 800L360 850", "M104 800Q122 778 146 776", 84, [158, 716]) + at(372, 828, 88, HANDS.fist) + arm("M452 724Q530 850 520 780T462 706", "M432 700L490 682", "M520 750Q514 772 502 784", 84, [444, 716]) + at(456, 678, -10, HANDS.chin),
    eyes: [{ open: 0.72, look: [8, -17] }, { open: 0.72, look: [6, -17] }], brows: [[0, 2, 4], [0, -16, -6]], mouth: "skew",
  },
  /** Parmağı havada: ipucu verirken. */
  idea: { holds: "roll", front: RAISED + at(600, 604, 4, HANDS.point), eyes: [{ open: 0.92 }, { open: 0.92 }], brows: [[0, -15, -3], [0, -15, 3]], mouth: "grin" },
  /** İki eli yanaklarında: işler ters giderken. */
  worried: { front: arm("M150 724Q70 850 90 770T186 652", "M164 632L220 650", "", 92, [158, 716]) + arm("M452 724Q540 850 584 780T578 650", "M548 640L608 632", "", 92, [444, 716]) + at(196, 622, 10, HANDS.open, -1, 0.95) + at(574, 618, -14, HANDS.open, 1, 0.95), eyes: [{ open: 1, small: 0.62, look: [-4, 0] }, { open: 1, small: 0.62, look: [-4, 0] }], brows: [[0, -14, -16], [0, -14, 20]], mouth: "gasp" },
  /** Başparmak yukarıda, kâğıtta koca bir tik: kazanınca. */
  cheer: { holds: "plan", front: RAISED + at(598, 604, 6, HANDS.thumb), eyes: [{ shut: "smile" }, { shut: "smile" }], brows: [[0, -10, 0], [0, -10, 0]], mouth: "grin" },
  /** Kahvesini iki eliyle tutar: beklerken. */
  coffee: {
    front: `${arm("M150 724Q50 850 130 836T200 806", "M206 776L212 830", "M104 800Q122 778 146 776", 88, [158, 716])}${arm("M452 724Q560 850 490 836T428 806", "M422 776L416 830", "M514 800Q496 778 474 776", 88, [444, 716])}
      <path d="M250 722H378V812Q376 850 340 850H288Q252 850 250 812Z" fill="#8fc0ff" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/><ellipse cx="314" cy="722" rx="64" ry="15" fill="#5a3218" stroke="${INK}" stroke-width="11"/>
      ${finger("M240 772H276", 22)}${finger("M240 797H280", 22)}${finger("M242 822H274", 22)}${plain(238, 797, 13, 32)}${finger("M388 772H352", 22)}${finger("M388 797H348", 22)}${finger("M386 822H354", 22)}${plain(390, 797, 13, 32)}
      ${line("M296 700Q284 684 298 668M332 700Q320 682 334 664", 13, INK)}${line("M296 700Q284 684 298 668M332 700Q320 682 334 664", 6, "#fff")}`,
    eyes: [{ shut: "calm" }, { shut: "calm" }], brows: [[0, -4, 0], [0, -4, 0]], mouth: "smile",
  },
  /** İki avucu açık, omuz silker: kaybedince. */
  shrug: { front: arm("M150 724Q90 860 96 790T134 716", "M102 694L162 702", "M120 800Q114 776 118 756", 84, [160, 720]) + arm("M448 724Q590 870 564 780T554 716", "M526 702L586 694", "M520 800Q526 776 520 756", 84, [438, 720]) + `<g clip-path="url(#palm)"><image href="${original}" width="${W}" height="${H}"/></g><g transform="translate(688 0) scale(-1 1)"><g clip-path="url(#palm)"><image href="${original}" width="${W}" height="${H}"/></g></g>`, eyes: [{ open: 0.42, look: [6, 0] }, { open: 0.42, look: [4, 0] }], brows: [[0, -14, -9], [0, -14, 12]], mouth: "frown" },
  /** Avucu karşıya dönük: "dur" derken. */
  stop: { holds: "roll", front: arm("M446 724Q490 850 556 810T582 720", "M550 704L614 700", "", 88, [436, 724]) + at(582, 684, 0, HANDS.open, 1, 1.12), eyes: [{ open: 0.55 }, { open: 0.55 }], brows: [[4, 10, 12], [-2, 8, -14]], mouth: "frown" },
};

function svg(pose, flip) {
  const inHand = pose.holds ? held(pose.holds === "plan" ? PLAN(flip) : ROLL) : "";
  const body = `<g clip-path="url(#below)">${TORSO}${COLLAR}</g><g mask="url(#keep)"><image href="${original}" width="${W}" height="${H}"/></g>${inHand}${pose.original ? "" : face(pose) + pose.front}`;
  const mask = pose.original ? `<rect width="${W}" height="${H}"/><polygon points="${SHEET}" fill="#000"/>` : pose.holds ? ARM_MASK : HEAD_MASK;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.8"/></filter>
    <filter id="edge" filterUnits="userSpaceOnUse" x="-40" y="-40" width="800" height="1000"><feGaussianBlur stdDeviation="1"/></filter>
    <mask id="keep" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><g fill="#fff" filter="url(#edge)">${mask}</g></mask>
    <clipPath id="below"><rect y="586" width="${W}" height="${H}"/></clipPath><clipPath id="palm"><polygon points="${pts(PALM)}"/></clipPath></defs>
    <g${flip ? ` transform="translate(${W} 0) scale(-1 1)"` : ""}>${body}</g></svg>`;
}

mkdirSync(OUT, { recursive: true });
const all = { present: { original: true, holds: "roll" }, ...POSES };
const sheet = [];
for (const [name, pose] of Object.entries(all))
  for (const side of ["left", "right"]) {
    const png = await sharp(Buffer.from(svg(pose, side === "right"))).png().toBuffer();
    await sharp(png).webp({ quality: 88, alphaQuality: 95, effort: 6 }).toFile(join(OUT, `${name}-${side}.webp`));
    sheet.push(png);
  }
console.log(`${sheet.length} çizim: ${OUT}`);

if (process.argv[2]) {
  const w = 344;
  const h = 442;
  const cols = 5;
  const cells = await Promise.all([0, 1].flatMap((side) => Object.keys(all).map(async (_, i) => ({ input: await sharp(sheet[i * 2 + side]).resize(w, h).toBuffer(), left: (i % cols) * w, top: (Math.floor(i / cols) + side * 2) * h }))));
  await sharp({ create: { width: w * cols, height: h * 4, channels: 4, background: "#eef3fa" } }).composite(cells).png().toFile(process.argv[2]);
}
