"use client";

/**
 * Canlı akış denemesi (/game/lab): boş tahta, serbest bağlantı, gerçek zamanlı dalga.
 * Arenayla aynı masada durur: mat, karton parçalar, sarı cetvel. Kurallar src/lib/game/live/engine.ts içinde.
 */
import { useEffect, useReducer, useRef, useState } from "react";
import { useI18n } from "@/i18n/context";
import { tenths } from "@/i18n/core";
import { useHandoff } from "@/i18n/handoff";
import { averageSeconds, byId, newLive, problem, reduce, refund, unlocked, type Live, type Node, type PartKind, type Pos, type Target } from "@/lib/game/live/engine";
import { CLIENT_NAME, GOALS, MAX_HEARTS, MAX_LEVEL, PARTS, upgradeCost, WAVES, WHY, WON, type Kind, type ReqKind } from "@/lib/game/live/level";
import { gameVars } from "../colors";
import { Narrator, NarratorNote } from "../Narrator";
import css from "./live.module.css";

const W = 900;
const H = 360;
const px = (p: Pos): Pos => ({ x: 50 + p.x * 100, y: 72 + p.y * 82 });
const cell = (p: Pos): Pos => ({ x: (p.x - 50) / 100, y: (p.y - 72) / 82 });
const R = 32;
/** Matın tahtanın dışında kalan payı; cetvel buradadır. */
const EDGE = 16;

const ICON: Record<Kind, string> = {
  client: "M-6 -6a6 6 0 1 0 12 0a6 6 0 1 0-12 0M-13 14a13 10 0 0 1 26 0",
  server: "M-13 -12H13V-1H-13ZM-13 3H13V14H-13ZM-8 -6.5H-6M-8 8.5H-6",
  db: "M-12 -8a12 5 0 0 0 24 0a12 5 0 0 0-24 0v17a12 5 0 0 0 24 0v-17",
  cache: "M3 -14L-9 2H0L-3 14L9 -2H0Z",
  balancer: "M-13 0H-3M-3 0L11 -10M-3 0L11 10M4 -11L11 -10L9 -3M4 11L11 10L9 3",
  filter: "M-13 -11H13L4 1V13L-4 9V1Z",
};
const nameOf = (k: Kind) => (k === "client" ? CLIENT_NAME : PARTS[k].name);

function Dot({ kind, x, y, z = 1 }: { kind: ReqKind; x: number; y: number; z?: number }) {
  if (kind === "r") return <circle cx={x} cy={y} r={7 * z} className={css.read} />;
  if (kind === "w") return <rect x={x - 6.5 * z} y={y - 6.5 * z} width={13 * z} height={13 * z} className={css.write} />;
  return <path d={`M${x} ${y - 8 * z}l${8 * z} ${15 * z}h${-16 * z}Z`} className={css.bot} />;
}
function Glyph({ d, size = 24 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-17 -17 34 34" aria-hidden="true" className={css.glyph}>
      <path d={d} />
    </svg>
  );
}
const UI = {
  play: "M-8 -12L12 0L-8 12Z",
  pause: "M-7 -11V11M7 -11V11",
  bolt: ICON.cache,
  up: "M0 13V-12M-10 -2L0 -12L10 -2",
  left: "M13 0H-12M-2 -10L-12 0L-2 10",
  right: "M-13 0H12M2 -10L12 0L2 10",
  wire: "M-13 6a5 5 0 1 0 10 0a5 5 0 1 0-10 0M3 -6a5 5 0 1 0 10 0a5 5 0 1 0-10 0M-4 3L4 -3",
  sell: "M-11 -8H11M-8 -8L-6 13H6L8 -8M-4 -8V-13H4V-8",
  cut: "M-11 -11L11 11M11 -11L-11 11",
  tidy: "M-13 -9H-3M-13 0H13M-13 9H5",
};

type Drag = { what: "new"; kind: PartKind } | { what: "node"; id: string } | { what: "wire"; id: string };
type Selected = { on: "node"; id: string } | { on: "link"; from: string; to: string } | null;

function nearLink(s: Live, p: Pos, skip?: string) {
  let best: { from: string; to: string } | null = null;
  let score = 30;
  for (const l of s.links) {
    if (l.from === skip || l.to === skip) continue;
    const a = px(byId(s, l.from)!);
    const b = px(byId(s, l.to)!);
    const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const k = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len));
    const d = Math.hypot(p.x - a.x - k * (b.x - a.x), p.y - a.y - k * (b.y - a.y));
    if (d < score) [best, score] = [l, d];
  }
  return best;
}
const nearNode = (s: Live, p: Pos, skip?: string) => s.nodes.find((n) => n.id !== skip && Math.hypot(px(n).x - p.x, px(n).y - p.y) < 48);

export default function LiveGame() {
  const { lang, t } = useI18n();
  const [s, dispatch] = useReducer(reduce, undefined, newLive);
  const [met, setMet] = useState(-1); // Mimar'ın anlattığı son dalga
  const [sel, setSel] = useState<Selected>(null);
  const [wiring, setWiring] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [fast, setFast] = useState(false);
  const [drag, setDrag] = useState<{ d: Drag; from: Pos; at: Pos | null } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  useHandoff("live", { s, met }, (saved) => {
    dispatch({ type: "load", state: saved.s });
    setMet(saved.met);
  });

  const running = s.phase === "wave" && !paused;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function loop(now) {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      for (let i = 0; i < (fast ? 2 : 1); i++) dispatch({ type: "tick", dt });
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, [running, fast]);

  const intro = s.phase === "build" && met < s.wave;
  const wave = WAVES[s.wave];
  const issue = s.phase === "build" ? problem(s) : null;
  const node = sel?.on === "node" ? byId(s, sel.id) : undefined;
  const link = sel?.on === "link" && s.links.some((l) => l.from === sel.from && l.to === sel.to) ? sel : null;
  const over = s.phase === "won" || s.phase === "lost";

  /* ---- sürükleme: parça → çizgi ya da boş yer, ● → parça ---- */
  const toSvg = (e: { clientX: number; clientY: number }): Pos => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };
  const grab = (d: Drag) => (e: React.PointerEvent) => {
    if (e.button !== 0 || over) return;
    e.stopPropagation();
    setDrag({ d, from: { x: e.clientX, y: e.clientY }, at: null });
  };
  const move = (e: React.PointerEvent<HTMLElement>) => {
    if (!drag) return;
    if (!drag.at && Math.hypot(e.clientX - drag.from.x, e.clientY - drag.from.y) < 6) return;
    if (!drag.at) e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ ...drag, at: toSvg(e) });
  };
  const drop = () => {
    if (!drag) return;
    setDrag(null);
    const { d, at } = drag;
    if (!at || at.x < 0 || at.y < 0 || at.x > W || at.y > H) return;
    if (d.what === "wire") {
      const to = nearNode(s, at, d.id);
      if (to) dispatch({ type: "connect", from: d.id, to: to.id });
      return;
    }
    const l = nearLink(s, at, d.what === "node" ? d.id : undefined);
    const target: Exclude<Target, { on: "auto" }> = l ? { on: "link", from: l.from, to: l.to } : { on: "cell", at: cell(at) };
    if (d.what === "new") dispatch({ type: "buy", kind: d.kind, target });
    else dispatch({ type: "drop", id: d.id, target });
  };
  const hotLink = drag?.at && drag.d.what !== "wire" ? nearLink(s, drag.at, drag.d.what === "node" ? drag.d.id : undefined) : null;
  const hotNode = drag?.at && drag.d.what === "wire" ? nearNode(s, drag.at, drag.d.id) : undefined;

  const pick = (n: Node) => {
    if (wiring) {
      if (wiring !== n.id) dispatch({ type: "connect", from: wiring, to: n.id });
      setWiring(null);
    } else setSel(sel?.on === "node" && sel.id === n.id ? null : { on: "node", id: n.id });
  };
  const press = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    fn();
  };

  const hint = wiring ? t("Bağlanacak parçaya dokun.") : s.notice ? t(s.notice.text, s.notice.vars) : issue ? t(issue.text) : s.phase === "build" ? t("Yol hazır.") : "";
  const stars = s.phase === "won" ? [s.hearts === MAX_HEARTS, averageSeconds(s) <= GOALS.seconds, s.spent <= GOALS.spent] : [];
  const clear = () => {
    setSel(null);
    setWiring(null);
    setPaused(false);
  };

  return (
    <main
      className={css.page}
      style={gameVars}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => e.key === "Escape" && (setWiring(null), setSel(null))}
    >
      <h1 className="sr-only">{t("Canlı akış denemesi")}</h1>
      <div className={css.hud}>
        <span role="img" aria-label={t("{n} can", { n: s.hearts })} className={css.hearts}>
          {Array.from({ length: MAX_HEARTS }, (_, i) => (
            <span key={i} data-on={i < s.hearts}>♥</span>
          ))}
        </span>
        <span className={css.pill} aria-label={t("{n} para", { n: s.money })}>${s.money}</span>
        <span role="img" aria-label={t("Dalga {n}/{total}", { n: s.wave + 1, total: WAVES.length })} className={css.waves}>
          {WAVES.map((_, i) => (
            <span key={i} data-on={i < s.wave || s.phase === "won"} data-now={i === s.wave && !over} />
          ))}
        </span>
        {s.phase === "wave" && <progress className={css.progress} max={wave.requests.length} value={s.sent} aria-label={t("Dalga ilerlemesi")} />}
        <span className={css.legend}>
          {([["r", t("okuma")], ["w", t("yazma")], ["b", t("bot")]] as const).filter(([k]) => WAVES.slice(0, s.wave + 1).some((w) => w.requests.includes(k))).map(([k, name]) => (
            <span key={k}>
              <svg width="16" height="16" viewBox="-9 -9 18 18" aria-hidden="true"><Dot kind={k} x={0} y={0} /></svg>
              {name}
            </span>
          ))}
        </span>
      </div>

      <div className={css.scroll}>
        <svg ref={svg} viewBox={`${-EDGE} ${-EDGE} ${W + 2 * EDGE} ${H + 2 * EDGE}`} className={css.board} role="group" aria-label={t("Tahta")} onClick={() => (setSel(null), setWiring(null))}>
          <g aria-hidden="true">
            <path d={Array.from({ length: 37 }, (_, i) => `M${i * 25} 0V${H}`).join("") + Array.from({ length: 18 }, (_, i) => `M0 ${-10 + i * 20.5 + 20.5}H${W}`).join("")} className={css.grid} />
            <rect width={W} height={H} className={css.frame} />
            {Array.from({ length: 9 }, (_, i) => <text key={`c${i}`} x={px({ x: i, y: 0 }).x} y={5} className={css.mark}>{i + 1}</text>)}
            {Array.from({ length: 4 }, (_, i) => <text key={`r${i}`} x={0} y={px({ x: 0, y: i }).y + 5} className={css.mark}>{i + 1}</text>)}
          </g>
          {s.links.map((l) => {
            const a = px(byId(s, l.from)!);
            const b = px(byId(s, l.to)!);
            const hot = hotLink?.from === l.from && hotLink.to === l.to;
            const on = link?.from === l.from && link.to === l.to;
            const choose = () => setSel({ on: "link", from: l.from, to: l.to });
            const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
            return (
              <g key={`${l.from}>${l.to}`} className={css.link} data-hot={hot} data-on={on} role="button" tabIndex={0} aria-label={t("Bağlantı: {from} → {to}", { from: t(nameOf(byId(s, l.from)!.kind)), to: t(nameOf(byId(s, l.to)!.kind)) })} onClick={(e) => (e.stopPropagation(), choose())} onKeyDown={press(choose)}>
                <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} transform="translate(0 4)" className={css.under} />
                <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} className={css.road} />
                <path d="M-5 -6L4 0L-5 6" transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${angle})`} className={css.arrow} />
              </g>
            );
          })}
          {drag?.at && drag.d.what === "wire" && <path d={`M${px(byId(s, drag.d.id)!).x} ${px(byId(s, drag.d.id)!).y}L${drag.at.x} ${drag.at.y}`} className={css.wire} />}
          {s.moving.map((v) => {
            const a = px(byId(s, v.from)!);
            const b = px(byId(s, v.to)!);
            return <Dot key={v.req.id} kind={v.req.kind} x={a.x + (b.x - a.x) * v.p} y={a.y + (b.y - a.y) * v.p} />;
          })}
          {s.nodes.map((n) => {
            const held = drag?.at && drag.d.what === "node" && drag.d.id === n.id;
            const p = held ? drag.at! : px(n);
            const room = n.kind === "client" ? 0 : PARTS[n.kind].room;
            const hurt = n.flash && !n.flash.good;
            return (
              <g key={n.id} transform={`translate(${p.x} ${p.y})`}>
                <g
                  className={css.node}
                  data-on={node?.id === n.id || wiring === n.id || hotNode?.id === n.id}
                  data-off={n.off > 0}
                  data-hurt={!!hurt}
                  data-good={!!n.flash?.good}
                  data-full={room > 0 && n.queue.length >= room - 1}
                  role="button"
                  tabIndex={0}
                  aria-label={t(nameOf(n.kind))}
                  onPointerDown={n.kind === "client" ? undefined : grab({ what: "node", id: n.id })}
                  onClick={(e) => (e.stopPropagation(), pick(n))}
                  onKeyDown={press(() => pick(n))}
                >
                  <rect x={-R} y={-R + 7} width={2 * R} height={2 * R - 4} rx="3" className={css.edge} />
                  <rect x={-R} y={-R + 2} width={2 * R} height={2 * R - 4} rx="3" className={css.face} />
                  <path d={ICON[n.kind]} />
                </g>
                {n.queue.slice(0, 14).map((r, i) => (
                  <Dot key={r.id} kind={r.kind} x={-27 + (i % 6) * 11} y={-42 - Math.floor(i / 6) * 11} z={0.62} />
                ))}
                {n.kind !== "client" && n.level > 1 && Array.from({ length: n.level }, (_, i) => <circle key={i} cx={-6 * (n.level - 1) + i * 12} cy={R + 8} r="3.5" className={css.level} />)}
                {n.off > 0 && <text y={R + 22} className={css.small}>{tenths(n.off, lang)}</text>}
                {hurt && <text x={R + 24} y={-R + 4} className={css.minus}>−♥</text>}
                {!hurt && (n.lost > 0 || issue?.id === n.id) && s.phase !== "won" && (
                  <g transform={`translate(${R - 4} ${-R + 4})`} className={css.badge}>
                    <circle r="10" />
                    <text y="5">!</text>
                  </g>
                )}
                {n.kind !== "db" && !over && (
                  <g className={css.plug} onPointerDown={grab({ what: "wire", id: n.id })} onClick={(e) => (e.stopPropagation(), setWiring(wiring === n.id ? null : n.id))}>
                    <circle cx={R + 3} r="17" fill="transparent" />
                    <circle cx={R + 3} r="7" />
                  </g>
                )}
              </g>
            );
          })}
          {drag?.at && drag.d.what === "new" && (
            <g transform={`translate(${drag.at.x} ${drag.at.y})`} className={css.ghost}>
              <rect x={-R} y={-R} width={2 * R} height={2 * R} rx="3" className={css.face} />
              <path d={ICON[drag.d.kind]} />
            </g>
          )}
        </svg>
      </div>

      {over ? (
        <section className={css.end} aria-live="polite">
          {s.phase === "won" && (
            <p className={css.stars}>
              {([[t("Can kaybetmeden"), stars[0]], [t("Hızlı cevap"), stars[1]], [t("Az harcama"), stars[2]]] as const).map(([name, ok]) => (
                <span key={name} data-on={ok}>
                  <b aria-hidden="true">★</b> {name}
                  <span className="sr-only">{ok ? t("alındı") : t("alınmadı")}</span>
                </span>
              ))}
            </p>
          )}
          <NarratorNote line={s.phase === "won" ? WON : WHY[s.lastLoss?.why ?? "full"]} />
          <div className={css.row}>
            {s.phase === "lost" && <button className={css.go} onClick={() => (clear(), dispatch({ type: "retry" }))}>{t("Bu dalgayı yeniden dene")}</button>}
            <button className={s.phase === "won" ? css.go : css.key} onClick={() => (clear(), dispatch({ type: "restart" }))}>{t("Baştan başla")}</button>
          </div>
        </section>
      ) : (
        <>
          <div className={css.strip}>
            {node && node.kind !== "client" ? (
              <>
                <p>
                  <b>{t(nameOf(node.kind))}</b> {t(PARTS[node.kind].does)}
                </p>
                {node.level < MAX_LEVEL && (
                  <button className={css.key} aria-label={t("Hızlandır, ${n}", { n: upgradeCost(node.kind, node.level) })} title={t("Hızlandır")} data-poor={s.money < upgradeCost(node.kind, node.level)} onClick={() => dispatch({ type: "upgrade", id: node.id })}>
                    <Glyph d={UI.up} /> ${upgradeCost(node.kind, node.level)}
                  </button>
                )}
                {node.kind !== "db" && (
                  <>
                    <button className={css.key} aria-label={t("Öne al")} title={t("Öne al")} onClick={() => dispatch({ type: "shift", id: node.id, dir: -1 })}><Glyph d={UI.left} /></button>
                    <button className={css.key} aria-label={t("Geriye al")} title={t("Geriye al")} onClick={() => dispatch({ type: "shift", id: node.id, dir: 1 })}><Glyph d={UI.right} /></button>
                    <button className={css.key} aria-label={t("Bağla")} title={t("Bağla")} aria-pressed={wiring === node.id} onClick={() => setWiring(wiring === node.id ? null : node.id)}><Glyph d={UI.wire} /></button>
                  </>
                )}
                <button className={css.key} aria-label={t("Sat, +${n}", { n: refund(s, node.id) })} title={t("Sat")} onClick={() => (dispatch({ type: "sell", id: node.id }), setSel(null))}>
                  <Glyph d={UI.sell} /> +${refund(s, node.id)}
                </button>
              </>
            ) : link ? (
              <button className={css.key} onClick={() => (dispatch({ type: "cut", from: link.from, to: link.to }), setSel(null))}><Glyph d={UI.cut} /> {t("Bağlantıyı kes")}</button>
            ) : null}
            <span role="status" className={css.hint}>{hint}</span>
          </div>

          <div className={css.keys}>
            {unlocked(s.wave).map((k) => (
              <button key={k} className={css.part} aria-label={`${t(PARTS[k].name)}, $${PARTS[k].cost}`} title={t(PARTS[k].name)} data-poor={s.money < PARTS[k].cost || (k === "db" && s.nodes.some((n) => n.kind === "db"))} onPointerDown={grab({ what: "new", kind: k })} onClick={() => dispatch({ type: "buy", kind: k, target: { on: "auto" } })}>
                <Glyph d={ICON[k]} size={32} />
                <span>${PARTS[k].cost}</span>
              </button>
            ))}
            <span className={css.gap} />
            {s.phase === "build" ? (
              <>
                {s.manual && <button className={css.key} aria-label={t("Düzenle##yol")} title={t("Düzenle##yol")} onClick={() => dispatch({ type: "tidy" })}><Glyph d={UI.tidy} /></button>}
                <button className={css.go} data-poor={!!issue} onClick={() => (setPaused(false), dispatch({ type: "start" }))}><Glyph d={UI.play} /> {t("Başlat##dalga")}</button>
              </>
            ) : (
              <>
                <button className={css.key} aria-pressed={fast} aria-label={t("İki kat hız")} onClick={() => setFast(!fast)}>2×</button>
                <button className={css.key} aria-label={paused ? t("Sürdür") : t("Duraklat")} onClick={() => setPaused(!paused)}><Glyph d={paused ? UI.play : UI.pause} /></button>
                <button className={css.go} disabled={s.boostUsed} onClick={() => dispatch({ type: "boost" })}><Glyph d={UI.bolt} /> {s.boost > 0 ? tenths(s.boost, lang) : t("Acil güç")}</button>
              </>
            )}
          </div>
        </>
      )}

      {intro && <Narrator key={s.wave} lines={wave.intro} choices={[{ label: t("Hadi başlayalım"), primary: true, onSelect: () => setMet(s.wave) }]} onClose={() => setMet(s.wave)} />}
    </main>
  );
}
