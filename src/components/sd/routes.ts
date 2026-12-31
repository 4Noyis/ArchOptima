/**
 * Tasarım masasında bağlantıların yolu; 2D harita ve 3D sahne aynı yolu çizer.
 * Her bağlantı parçanın kenarında kendi noktasından çıkar ve parçaların arasındaki boşlukta kendi şeridinden gider:
 * iki bağlantı üst üste binmez, başka bir parçanın arkasından geçmez. Birim mattaki ızgara karesidir.
 */
export type Pt = { x: number; y: number };
export type Side = "left" | "right" | "top" | "bottom";
/** Parçalar `col` × `row` karede bir durur, `w` × `h` kare yer kaplar; `x` ve `y` sol üst köşedir. */
export type Grid = { col: number; row: number; w: number; h: number };
/** 2B haritanın ve 3B sahnenin ızgarası. */
export const GRID_2D: Grid = { col: 10, row: 5, w: 8, h: 3 };
export const GRID_3D: Grid = { col: 5, row: 4, w: 3, h: 2 };
export type Route = { pts: Pt[]; out: Side; into: Side; /** Yazının ortası. */ label: Pt; /** Yazı çizginin dışındaysa sapının çizgideki ucu. */ stem?: Pt };
/** `over`: çoklu örneklerin arkadaki kartonları sağa ve yukarı bu kadar taşar. */
export type Box = Pt & { over?: number };
type Ends = { from: string; to: string; /** Yazının eni ve boyu. */ text?: { w: number; h: number } };

/** Yan yana iki şeridin arası. */
export const LANE = 0.58;
/** Üst üste kalan yollar için en çok bu kadar yeni düzen denenir; her deneme bütün yolları yeniden dizer. */
const TRIES = 40;
/** Dönüş, okun ucuna bundan çok yaklaşmaz. */
const TURN = 0.42;

/** Yolun bir parçası: `axis` ekseninde `at + off` konumunda durur, öbür eksen boyunca uzanır. */
type Track = { axis: "x" | "y"; at: number; off: number };
type Line = { start: number; end: number; tracks: Track[]; out: Side; into: Side; from: string; to: string };
type Group = { tracks: Track[]; lines: Line[]; /** Şeritlere ayrılan en. */ room: number; port: boolean };

const other = (a: "x" | "y") => (a === "x" ? "y" : "x");
const pos = (t: Track) => t.at + t.off;

function points({ start, end, tracks }: Line): Pt[] {
  const corner = (a: "x" | "y", v: number, w: number): Pt => (a === "x" ? { x: v, y: w } : { x: w, y: v });
  const pts = [corner(tracks[0].axis, pos(tracks[0]), start)];
  for (let i = 1; i < tracks.length; i++) pts.push(corner(tracks[i].axis, pos(tracks[i]), pos(tracks[i - 1])));
  pts.push(corner(tracks[tracks.length - 1].axis, pos(tracks[tracks.length - 1]), end));
  // Aynı doğrultudaki ara noktalar atılır.
  return pts.filter((p, i) => {
    const [a, b] = [pts[i - 1], pts[i + 1]];
    if (!a || !b) return true;
    return !((near(a.x, p.x) && near(p.x, b.x)) || (near(a.y, p.y) && near(p.y, b.y)));
  });
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const span = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a]);
const shared = (a: [number, number], b: [number, number]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]);

/** İki yol nerede çakışır? `cross` kesişme sayısı, `along` üst üste gidilen uzunluk. */
export function clash(p: Pt[], q: Pt[]): { cross: number; along: number } {
  let [cross, along] = [0, 0];
  for (let i = 1; i < p.length; i++)
    for (let j = 1; j < q.length; j++) {
      const [a, b, c, d] = [p[i - 1], p[i], q[j - 1], q[j]];
      const [ax, ay, cx, cy] = [span(a.x, b.x), span(a.y, b.y), span(c.x, d.x), span(c.y, d.y)];
      const [flatP, flatQ] = [near(a.y, b.y), near(c.y, d.y)];
      if (flatP !== flatQ) cross += Number(shared(ax, cx) >= 0 && shared(ay, cy) >= 0);
      else if (flatP ? Math.abs(a.y - c.y) < LANE / 2 : Math.abs(a.x - c.x) < LANE / 2) along += Math.max(0, flatP ? shared(ax, cx) : shared(ay, cy));
    }
  return { cross, along };
}

/** Yol bu parçanın üstünden geçiyor mu? */
export function passes(pts: Pt[], o: Pt, g: Grid): boolean {
  return pts.slice(1).some((b, i) => shared(span(pts[i].x, b.x), [o.x, o.x + g.w]) > -1e-6 && shared(span(pts[i].y, b.y), [o.y, o.y + g.h]) > -1e-6);
}

/** `a` ile `b` arasındaki olası yollar: parçaların arasındaki boşluklardan, bir ya da iki kez dolanarak. */
function candidates(from: string, to: string, a: Pt, b: Pt, g: Grid): Line[] {
  const make = (axis: "x" | "y"): Line[] => {
    const cross = other(axis);
    const [size, step] = axis === "x" ? [g.w, g.col] : [g.h, g.row];
    const [wide, stride] = axis === "x" ? [g.h, g.row] : [g.w, g.col];
    if (Math.abs(b[axis] - a[axis]) < size) return [];
    const ahead = b[axis] > a[axis];
    const [start, end] = ahead ? [a[axis] + size, b[axis]] : [a[axis], b[axis] + size];
    const sides: [Side, Side] = axis === "x" ? (ahead ? ["right", "left"] : ["left", "right"]) : ahead ? ["bottom", "top"] : ["top", "bottom"];
    const line = (...mid: [axis: "x" | "y", at: number][]): Line => ({
      start, end, from, to, out: sides[0], into: sides[1],
      tracks: [{ axis: cross, at: a[cross] + wide / 2, off: 0 }, ...mid.map(([m, at]) => ({ axis: m, at, off: 0 })), { axis: cross, at: b[cross] + wide / 2, off: 0 }],
    });
    /** Bu eksendeki boşlukların ortaları. */
    const gap = (step - size) / 2;
    const [lo, hi] = span(start, end);
    const gaps: number[] = [];
    for (let k = Math.floor(lo / step) - 1; k * step - gap < hi; k++) if (k * step - gap > lo) gaps.push(k * step - gap);
    if (!ahead) gaps.reverse();
    if (!gaps.length) return [line([axis, (start + end) / 2])];
    const out = gaps.map((x) => line([axis, x]));
    if (gaps.length > 1) {
      const side = (stride - wide) / 2;
      const rows = new Set([a[cross] - side, a[cross] + wide + side, b[cross] - side, b[cross] + wide + side]);
      for (const y of rows) out.push(line([axis, gaps[0]], [cross, y], [axis, gaps[gaps.length - 1]]));
    }
    return out;
  };
  return [...make("x"), ...make("y")];
}

/**
 * Karşılıklı iki kenardan çıkıp aynı doğrultuda ilerleyen iki uç var mı? Bir kenarın noktaları birlikte dizilir ama
 * karşı kenarınkinden habersizdir; bu yüzden böyle bir yol baştan seçilmez.
 */
function faceOff(p: Line, q: Line): boolean {
  if ((p.from === q.from && p.to === q.to) || (p.from === q.to && p.to === q.from)) return false;
  const ends = ({ tracks: t, start, end, from, to, out, into }: Line) => [
    { key: `${from}/${out}`, t: t[0], s: span(start, t[1].at) },
    { key: `${to}/${into}`, t: t[t.length - 1], s: span(t[t.length - 2].at, end) },
  ];
  return ends(p).some((a) => ends(q).some((b) => a.key !== b.key && a.t.axis === b.t.axis && Math.abs(a.t.at - b.t.at) < LANE && shared(a.s, b.s) > 0));
}

const length = (pts: Pt[]) => pts.slice(1).reduce((s, p, i) => s + Math.abs(p.x - pts[i].x) + Math.abs(p.y - pts[i].y), 0);

/** Gruptaki şeritleri sıraya göre yan yana dizer. Kenardaki düz bağlantılar ortada kalır ki kırılmasın. */
function spread(g: Group) {
  const n = g.tracks.length;
  const straight = g.port ? g.tracks.flatMap((t, i) => (near(g.lines[i].tracks[0].at, g.lines[i].tracks[g.lines[i].tracks.length - 1].at) && g.lines[i].tracks.length === 3 ? [i] : [])) : [];
  const middle = straight.length ? straight.reduce((s, i) => s + i, 0) / straight.length : (n - 1) / 2;
  const reach = Math.max(middle, n - 1 - middle);
  const gap = reach ? Math.min(LANE, g.room / 2 / reach) : 0;
  g.tracks.forEach((t, i) => (t.off = (i - middle) * gap));
}

/** `retry`: üst üste kalan yollara ikinci bir deneme yapılır. Parça sürüklenirken her karede yeniden çizildiği için kapatılır. */
export function routeAll(boxes: Map<string, Box>, edges: Ends[], g: Grid, retry = true): (Route | null)[] {
  const parts = [...boxes];
  // Kısa bağlantılar önce yerleşir; uzunlar kalan yola uyar.
  const order = edges
    .map((e, i) => ({ i, e, a: boxes.get(e.from), b: boxes.get(e.to) }))
    .flatMap(({ i, e, a, b }) => (a && b ? [{ i, e, a, b, far: Math.abs(a.x - b.x) + Math.abs(a.y - b.y) }] : []))
    .sort((p, q) => p.far - q.far || p.i - q.i);
  const lines: (Line | undefined)[] = edges.map(() => undefined);
  const options: Line[][] = edges.map(() => []);
  const done: { line: Line; pts: Pt[] }[] = [];
  for (const { i, e, a, b } of order) {
    let best: { line: Line; pts: Pt[]; cost: number } | null = null;
    /** Uzak olduğu yöne bakan kenardan çıkmak daha okunaklıdır. */
    const natural = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) * 0.9 ? "y" : "x";
    options[i] = candidates(e.from, e.to, a, b, g);
    for (const line of options[i]) {
      const pts = points(line);
      const behind = parts.filter(([id, o]) => id !== e.from && id !== e.to && passes(pts, o, g)).length;
      let cost = behind * 60 + length(pts) + pts.length * 1.5 + (line.tracks[0].axis === natural ? 0 : 3);
      for (const p of done) {
        const c = clash(pts, p.pts);
        cost += c.cross * 1.2 + Math.min(4, c.along * 0.6) + (c.along && faceOff(line, p.line) ? 20 : 0);
      }
      if (!best || cost < best.cost - 1e-6) best = { line, pts, cost };
    }
    if (!best) continue;
    lines[i] = best.line;
    done.push(best);
  }

  settle(lines, g);
  if (retry) reroute(lines, options, parts, g);

  const routes = lines.map((l): Route | null => {
    if (!l) return null;
    const pts = points(l);
    const k = pts.slice(1).reduce((m, p, n) => (length([p, pts[n]]) > length([pts[m], pts[m + 1]]) ? n : m), 0);
    return { pts, out: l.out, into: l.into, label: { x: (pts[k].x + pts[k + 1].x) / 2, y: (pts[k].y + pts[k + 1].y) / 2 } };
  });
  placeTexts(routes, edges, [...boxes.values()], g);
  return routes;
}

/** Seçilmiş yolları yan yana dizer: kenarlardaki noktalar ve boşluklardaki şeritler. */
function settle(lines: (Line | undefined)[], g: Grid) {
  const all = lines.filter((l): l is Line => !!l);
  for (const l of all) for (const t of l.tracks) t.off = 0;
  const groups: Group[] = [];
  // 1. Parçanın aynı kenarına bağlananlar, gittikleri yöne göre dizilir.
  const ports = new Map<string, { t: Track; l: Line; toward: number }[]>();
  for (const l of all) {
    const [first, last] = [l.tracks[0], l.tracks[l.tracks.length - 1]];
    const put = (key: string, t: Track, next: number) => ports.set(key, [...(ports.get(key) ?? []), { t, l, toward: next }]);
    put(`${l.from}/${l.out}`, first, l.tracks[2].at);
    put(`${l.to}/${l.into}`, last, l.tracks[l.tracks.length - 3].at);
  }
  for (const list of ports.values()) {
    list.sort((p, q) => p.toward - q.toward);
    const side = list[0].t.axis === "y" ? g.h : g.w;
    groups.push({ tracks: list.map((x) => x.t), lines: list.map((x) => x.l), room: side - 0.6, port: true });
  }
  groups.forEach(spread);
  // 2. Aynı boşlukta yan yana gidenler ayrı şeritlere ayrılır.
  const runs = all.flatMap((l) =>
    l.tracks.slice(1, -1).flatMap((t, i) => {
      const s = span(pos(l.tracks[i]), pos(l.tracks[i + 2]));
      return s[1] - s[0] < 1e-6 ? [] : [{ t, l, s }];
    }),
  );
  const left = new Set(runs);
  for (const r of runs) {
    if (!left.delete(r)) continue;
    const list = [r];
    for (const m of list) for (const o of [...left]) if (o.t.axis === m.t.axis && Math.abs(o.t.at - m.t.at) < LANE && shared(o.s, m.s) > -LANE / 2 && left.delete(o)) list.push(o);
    if (list.length < 2) continue;
    const gap = r.t.axis === "x" ? g.col - g.w : g.row - g.h;
    list.sort((p, q) => p.s[0] + p.s[1] - q.s[0] - q.s[1]);
    groups.push({ tracks: list.map((x) => x.t), lines: list.map((x) => x.l), room: gap - 2 * TURN, port: false });
  }
  groups.forEach(spread);
  untangle(groups, all);
}

/**
 * Dizildikten sonra hâlâ üst üste giden iki yol kaldıysa birine başka yol dener. Çok bağlantılı tasarımda gerekir: orada
 * yolların kenarda ve boşlukta nereye kayacağı, seçildikleri anda bilinmez. Çakışma yoksa hiçbir şey değişmez.
 */
function reroute(lines: (Line | undefined)[], options: Line[][], parts: [string, Box][], g: Grid) {
  const hidden = ({ from, to }: Line, pts: Pt[]) => parts.some(([id, o]) => id !== from && id !== to && passes(pts, o, g));
  const measure = () => {
    const pts = lines.map((l) => l && points(l));
    const stuck = new Set<number>();
    let cost = 0;
    pts.forEach((p, i) => {
      if (!p) return;
      cost += length(p) * 0.1 + p.length * 0.3 + (hidden(lines[i]!, p) ? 60 : 0);
      for (let j = 0; j < i; j++) {
        const q = pts[j];
        if (!q) continue;
        const c = clash(p, q);
        cost += c.cross;
        if (c.along < 0.01) continue;
        cost += 15 + c.along * 4;
        stuck.add(i).add(j);
      }
    });
    return { cost, stuck };
  };
  let now = measure();
  if (!now.stuck.size) return;
  let tries = TRIES;
  for (let pass = 0, better = true; better && now.stuck.size && pass < 3; pass++) {
    better = false;
    for (const i of [...now.stuck]) {
      if (!now.stuck.has(i)) continue;
      let kept = lines[i]!;
      for (const line of options[i]) {
        if (line === kept || !now.stuck.size || !tries || hidden(line, points(line))) continue;
        tries--;
        lines[i] = line;
        settle(lines, g);
        const next = measure();
        if (next.cost < now.cost - 1e-6) [now, kept, better] = [next, line, true];
      }
      lines[i] = kept;
    }
  }
  settle(lines, g);
}

/** Sıradaki iki şeridi değiştirmek kesişmeyi azaltıyorsa değiştirir. */
function untangle(groups: Group[], all: Line[]) {
  const pts = new Map(all.map((l) => [l, points(l)]));
  const rank = new Map(all.map((l, i) => [l, i]));
  const cost = (some: Set<Line>) => {
    let sum = 0;
    for (const l of some) {
      const p = pts.get(l)!;
      sum += p.length * 0.3;
      for (const o of all) {
        if (o === l || (some.has(o) && rank.get(o)! < rank.get(l)!)) continue;
        const c = clash(p, pts.get(o)!);
        sum += c.cross + c.along * 4;
      }
    }
    return sum;
  };
  const refresh = (g: Group, some: Set<Line>) => {
    spread(g);
    for (const l of some) pts.set(l, points(l));
  };
  const swap = (g: Group, i: number, j: number) => {
    [g.tracks[i], g.tracks[j]] = [g.tracks[j], g.tracks[i]];
    [g.lines[i], g.lines[j]] = [g.lines[j], g.lines[i]];
  };
  for (let pass = 0, better = true; better && pass < 4; pass++) {
    better = false;
    for (const g of groups) {
      const some = new Set(g.lines);
      for (let i = 0; i < g.tracks.length; i++)
        for (let j = i + 1; j < g.tracks.length; j++) {
          const before = cost(some);
          swap(g, i, j);
          refresh(g, some);
          if (cost(some) < before - 1e-6) better = true;
          else {
            swap(g, i, j);
            refresh(g, some);
          }
        }
    }
  }
}

type Rect = { x: [number, number]; y: [number, number] };
const rect = (x: number, y: number, w: number, h: number): Rect => ({ x: [x - w / 2, x + w / 2], y: [y - h / 2, y + h / 2] });
const area = (a: Rect, b: Rect) => Math.max(0, shared(a.x, b.x)) * Math.max(0, shared(a.y, b.y));
/** Yolun kolları, `pad` kadar kalınlaştırılmış. */
const legsOf = (pts: Pt[], pad: number): Rect[] =>
  pts.slice(1).map((b, i) => {
    const [x, y] = [span(pts[i].x, b.x), span(pts[i].y, b.y)];
    return { x: [x[0] - pad, x[1] + pad], y: [y[0] - pad, y[1] + pad] };
  });

/**
 * Yazıların yeri. Yazı kendi çizgisinin üstünde durur; oraya sığmazsa parçaların arasındaki boşluğa çıkar ve çizgisine sapla bağlanır.
 * Parçaların altında kalmaz, öbür yazılara binmez, olabildiğince başka çizginin üstüne ve okun ucuna gelmez.
 */
function placeTexts(routes: (Route | null)[], edges: Ends[], boxes: Box[], g: Grid) {
  const cards = boxes.map(({ x, y, over = 0 }): Rect => ({ x: [x - 0.1, x + g.w + Math.max(over, 0.1)], y: [y - Math.max(over, 0.1), y + g.h + 0.2] }));
  const texts: Rect[] = [];
  const jobs = routes.flatMap((r, i) => (r && edges[i].text ? [{ r, i, text: edges[i].text! }] : []));
  for (const { r, i, text } of jobs) {
    const pad = text.h / 4;
    const others = routes.flatMap((o, j) => (o && j !== i ? [legsOf(o.pts, pad)] : []));
    const tip = r.pts[r.pts.length - 1];
    const arrow = rect(tip.x, tip.y, 1.1, 1.1);
    const longest = Math.max(...r.pts.slice(1).map((b, k) => length([r.pts[k], b])));
    let best = { cost: Infinity, label: r.label, stem: undefined as Pt | undefined, box: rect(r.label.x, r.label.y, text.w, text.h) };
    const attempt = (base: number, label: Pt, stem?: Pt) => {
      if (base >= best.cost) return;
      const box = rect(label.x, label.y, text.w, text.h);
      const hidden = [...cards, ...texts].reduce((sum, o) => sum + area(box, o), 0);
      let cost = base + (hidden > 0.001 ? 20 + hidden * 10 : 0) + (area(box, arrow) > 0 ? 3 : 0);
      if (cost >= best.cost) return;
      // Ucu ucuna değmek, üstünü kapatmaktan iyidir.
      for (const legs of others) {
        const over = legs.reduce((sum, l) => sum + area(box, l), 0);
        if (over > 0) cost += 1 + Math.min(2, over * 3);
      }
      if (stem) {
        const line: Rect = { x: [stem.x - 0.05, stem.x + 0.05], y: span(stem.y, label.y) };
        cost += [...cards, ...texts].filter((o) => area(line, o) > 0).length * 20 + others.filter((legs) => legs.some((l) => area(line, l) > 0)).length * 3;
      }
      if (cost < best.cost - 1e-6) best = { cost, label, stem, box };
    };
    for (const out of [false, true])
      r.pts.slice(1).forEach((b, k) => {
        const a = r.pts[k];
        const len = length([a, b]);
        const flat = near(a.y, b.y);
        const n = Math.max(2, 2 * Math.round(len));
        for (let m = 0; m <= n; m++) {
          const q: Pt = { x: a.x + ((b.x - a.x) * m) / n, y: a.y + ((b.y - a.y) * m) / n };
          const base = Math.abs(m / n - 0.5) * len * 0.08 + (longest - len) * 0.05;
          if (!out) {
            attempt(base, q);
            // Çizginin tam üstü doluysa yazı yana kayar ama çizgisine değmeye devam eder.
            for (const d of [-1, 1]) attempt(base + 0.8, flat ? { x: q.x, y: q.y + d * (text.h / 2 - 0.12) } : { x: q.x + d * (text.w / 2 - 0.12), y: q.y });
          } else if (flat)
            // Sap yazının ortasından ya da bayrak gibi bir ucundan çıkar.
            for (let d = text.h / 2 + 0.5; d <= g.row; d += 0.2)
              for (const up of [-1, 1]) for (const side of [0, -1, 1]) attempt(base + 1.5 + d * 0.3 + Math.abs(side) * 0.5, { x: q.x + side * (text.w / 2 - 0.1), y: q.y + up * d }, q);
        }
      });
    r.label = best.label;
    r.stem = best.stem;
    texts.push(best.box);
    if (best.stem) texts.push({ x: [best.stem.x - 0.1, best.stem.x + 0.1], y: span(best.stem.y, best.label.y) });
  }
}

/** Barlow Semi Condensed'de yazının yaklaşık eni; birimi yazı boyudur. */
export const textWidth = (text: string): number =>
  [...text].reduce((sum, c) => sum + (/[ıijlİI'.,:;() ]/.test(c) ? 0.26 : /[tfr1/-]/.test(c) ? 0.35 : /[mwMW%→]/.test(c) ? 0.77 : c !== c.toLowerCase() ? 0.55 : 0.48), 0);

/** Noktalardan geçen, köşeleri `r` kadar yuvarlatılmış SVG yolu. */
export function roundedPath(pts: Pt[], r: number): string {
  return pts
    .map((p, i) => {
      const [a, b] = [pts[i - 1], pts[i + 1]];
      if (!a) return `M${p.x} ${p.y}`;
      if (!b) return `L${p.x} ${p.y}`;
      const toward = (q: Pt) => {
        const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
        const k = Math.min(r, d / 2) / (d || 1);
        return `${p.x + (q.x - p.x) * k} ${p.y + (q.y - p.y) * k}`;
      };
      return `L${toward(a)}Q${p.x} ${p.y} ${toward(b)}`;
    })
    .join("");
}
