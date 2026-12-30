"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n/context";
import { NARRATOR_NAME, poseOf, type Line, type Mood, type TourTarget } from "@/lib/game/story";
import { POSES, type Side } from "./poses";
import css from "./narrator.module.css";

export type NarratorChoice = { label: string; primary?: boolean; onSelect: () => void };

/* ------------------------------------------------------------------ */
/* Ortak yardımcılar                                                    */
/* ------------------------------------------------------------------ */

function useMedia(query: string) {
  return useSyncExternalStore(
    useCallback(
      (change: () => void) => {
        const mq = window.matchMedia(query);
        mq.addEventListener("change", change);
        return () => mq.removeEventListener("change", change);
      },
      [query],
    ),
    () => window.matchMedia(query).matches,
    () => false,
  );
}

type Box = { x: number; y: number; w: number; h: number };
type View = { vw: number; vh: number; head: number; target: Box | null; cards: boolean };
const find = (target?: TourTarget) => (target ? document.querySelector<HTMLElement>(`[data-tour="${target}"]`) : null);
/** Yapışkan site başlığının alt kenarı; hedef onun altında kalmamalı. */
const headerBottom = () => {
  const h = document.querySelector("header");
  return h && /sticky|fixed/.test(getComputedStyle(h).position) ? Math.max(0, h.getBoundingClientRect().bottom) : 0;
};
const cardsDialog = () => document.querySelector<HTMLElement>('[role="dialog"][aria-labelledby="card-title"]');

/** Görünüm boyutu ve hedefin yeri; kaydırma, boyut ve yerleşim değişikliklerini kare kare izler. */
function useView(target?: TourTarget) {
  const [view, setView] = useState<View>({ vw: 0, vh: 0, head: 0, target: null, cards: false });
  useEffect(() => {
    let frame = 0;
    let last = "";
    const tick = () => {
      const r = find(target)?.getBoundingClientRect();
      const next: View = {
        vw: document.documentElement.clientWidth,
        vh: window.innerHeight,
        head: headerBottom(),
        target: r && r.width && r.height ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
        cards: !!cardsDialog(),
      };
      const key = JSON.stringify(next);
      if (key !== last) {
        last = key;
        setView(next);
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return view;
}

/** Mimar gösterdiği alanın karşısında durur ve ona bakar; hedefsiz sorularda sağdan düşünür. */
function sideOf(line: Line, { target, vw }: View): Side {
  if (!line.target) return poseOf(line) === "think" ? "right" : "left";
  return target && target.x + target.w / 2 < vw * 0.45 ? "right" : "left";
}

const rounded = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1-${r} ${r}H${x + r}a${r} ${r} 0 0 1-${r}-${r}V${y + r}a${r} ${r} 0 0 1 ${r}-${r}Z`;

/** Hedefi çevreleyen yuvarlak köşeli çerçeve (görünüm içine kırpılır). */
function holePath(b: Box, { vw, vh, head }: View) {
  const x = Math.max(5, b.x - 6);
  const y = Math.max(head + 4, b.y - 6);
  const w = Math.min(vw - 5, b.x + b.w + 6) - x;
  const h = Math.min(vh - 5, b.y + b.h + 6) - y;
  if (w < 24 || h < 24) return null;
  return { d: rounded(x, y, w, h, 10), x, y, w, h };
}

function Marker({ d }: { d: string }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} className={css.markerInk} />
      <path d={d} className={css.marker} />
    </g>
  );
}

/** Boş taraftan çerçeveyi gösteren ok. */
function arrowPath(hole: Box, { vw, vh, head }: View, blocked: Box | null) {
  const L = 70;
  const cx = hole.x + hole.w / 2;
  const cy = hole.y + Math.min(hole.h / 2, 90);
  const sides = [
    { tip: [hole.x + hole.w + 12, cy], tail: [hole.x + hole.w + 12 + L, cy + 30] },
    { tip: [hole.x - 12, cy], tail: [hole.x - 12 - L, cy + 30] },
    { tip: [cx, hole.y + hole.h + 12], tail: [cx + 34, hole.y + hole.h + 12 + L] },
    { tip: [cx, hole.y - 12], tail: [cx + 34, hole.y - 12 - L] },
  ];
  const free = ([x, y]: number[]) => x > 8 && x < vw - 8 && y > head + 8 && y < vh - 8 && !(blocked && x > blocked.x && x < blocked.x + blocked.w && y > blocked.y && y < blocked.y + blocked.h);
  const s = sides.find((c) => free(c.tail) && free(c.tip));
  if (!s) return null;
  const [tx, ty] = s.tip;
  const [sx, sy] = s.tail;
  const mx = (tx + sx) / 2 + (ty - sy) * 0.35;
  const my = (ty + sy) / 2 + (sx - tx) * 0.35;
  const a = Math.atan2(ty - my, tx - mx);
  const barb = (o: number) => `${tx - 17 * Math.cos(a + o)} ${ty - 17 * Math.sin(a + o)}`;
  return `M${sx} ${sy}Q${mx} ${my} ${tx} ${ty}M${barb(0.5)}L${tx} ${ty}L${barb(-0.55)}`;
}

/* ------------------------------------------------------------------ */
/* Balon                                                               */
/* ------------------------------------------------------------------ */

/** `down` kuyruğu sol alttan, `downRight` sağ alttan çıkar. */
type Tail = Side | "down" | "downRight" | "none";

/** Balonun çizimi ölçülen piksel boyutuna göre yapılır; böylece köşeler ve kuyruk uzayınca bozulmaz. */
function bubblePath(w: number, h: number, tail: Tail, s: number) {
  const r = 12;
  const y = Math.max(r + 14, Math.min(h - r - 14, h * 0.5));
  const left = tail === "left" ? `V${y + 13 * s}L${-24 * s} ${y}L0 ${y - 13 * s}V${r}` : `V${r}`;
  const right = tail === "right" ? `V${y - 13 * s}L${w + 24 * s} ${y}L${w} ${y + 13 * s}V${h - r}` : `V${h - r}`;
  const x = Math.min(70, w * 0.28);
  const bottom = tail === "down" ? `H${x + 14}L${x - 8} ${h + 20}L${x - 12} ${h}H${r}` : tail === "downRight" ? `H${w - x + 12}L${w - x + 8} ${h + 20}L${w - x - 14} ${h}H${r}` : `H${r}`;
  return `M${r} 0H${w - r}a${r} ${r} 0 0 1 ${r} ${r}${right}a${r} ${r} 0 0 1-${r} ${r}${bottom}a${r} ${r} 0 0 1-${r}-${r}${left}a${r} ${r} 0 0 1 ${r}-${r}Z`;
}

function Bubble({ tail, small, className = "", children }: { tail: Tail; small?: boolean; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.offsetWidth, h: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const s = small ? 0.6 : 1;
  const d = size && bubblePath(size.w, size.h, tail, s);
  return (
    <div ref={ref} className={`${css.bubble} ${small ? css.small : ""} ${d ? "" : css.undrawn} ${className}`}>
      {d && (
        <svg className={css.art} width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden focusable="false">
          <path d={d} className={css.shadow} transform="translate(0 5)" />
          <path d={d} className={css.body} />
        </svg>
      )}
      <div className={css.content}>{children}</div>
    </div>
  );
}

/** Ad etiketi. */
function NameTag({ name }: { name: string }) {
  return (
    <span className={css.name} aria-hidden>
      {name}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Avatar                                                              */
/* ------------------------------------------------------------------ */

function Doodle({ mood, asking }: { mood: Mood; asking: boolean }) {
  if (asking) {
    const d = "M17 20C17 4 44 4 43 21C42 32 30 30 30 41M30 53V53.5";
    return (
      <svg className={`${css.doodle} ${css.doodleAsk}`} viewBox="0 0 60 60" aria-hidden focusable="false">
        <path d={d} className={css.askInk} />
        <path d={d} className={css.askFill} />
      </svg>
    );
  }
  if (mood === "neutral") return null;
  const d =
    mood === "happy"
      ? "M22 6Q24 20 36 22Q24 24 22 38Q20 24 8 22Q20 20 22 6ZM45 30Q46 38 53 39Q46 40 45 48Q44 40 37 39Q44 38 45 30Z"
      : mood === "worried"
        ? "M30 8Q46 30 44 40Q42 52 30 52Q18 52 16 40Q15 30 30 8Z"
        : "M30 6C18 6 11 15 13 24C14 31 21 34 22 42L38 42C39 34 46 31 47 24C49 15 42 6 30 6ZM23 48L37 48M26 54L34 54";
  return (
    <svg className={`${css.doodle} ${css[`doodle_${mood}`]}`} viewBox="0 0 60 60" aria-hidden focusable="false">
      <path d={d} className={css.doodleInk} />
      <path d={d} className={css.doodleFill} />
    </svg>
  );
}

function Avatar({ line, side = "left", beat, sizes, className = "" }: { line: Line; /** Balonun hangi yanında durduğu; içe, balona bakar. */ side?: Side; /** Değişince hareket yeniden oynar. */ beat?: number | string; sizes: string; className?: string }) {
  const { mood = "neutral" } = line;
  const pose = poseOf(line);
  return (
    <div className={`${css.avatar} ${side === "right" ? css.facingLeft : ""} ${className}`} aria-hidden>
      <div key={beat} className={css[`mood_${mood}`]}>
        <div className={css.breathe}>
          <Image src={POSES[pose][side]} alt="" sizes={sizes} loading="eager" className={css.face} draggable={false} />
        </div>
      </div>
      <Doodle key={`${beat}-${pose}`} mood={mood} asking={pose === "think"} />
    </div>
  );
}

/** Sıradaki duruşu önceden indirir; satır değişince karakter kaybolup gelmez. */
function Preload({ line, sizes }: { line?: Line; sizes: string }) {
  if (!line) return null;
  const { left, right } = POSES[poseOf(line)];
  return (
    <div hidden>
      {[left, right].map((src) => (
        <Image key={src.src} src={src} alt="" sizes={sizes} loading="eager" />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tam ekran anlatım                                                    */
/* ------------------------------------------------------------------ */

const FACE_SIZES = "(max-width: 640px) 130px, 320px";

/** Tam ekran anlatım: arka plan kararır, anlatıcı satırları sırayla söyler. Metinler Türkçe anahtardır, burada çevrilir. */
export function Narrator({ lines, choices, quiz = false, note, onClose }: { lines: readonly Line[]; /** Son satırda gösterilen seçenekler. */ choices: readonly NarratorChoice[]; /** Son satır bir soru: seçenekler alt alta cevap olarak dizilir. */ quiz?: boolean; /** Balonun üstündeki küçük bilgi satırı (çevrilmiş metin). */ note?: string; /** "Atla" ya da Esc. */ onClose: () => void }) {
  const t = useT();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const phone = useMedia("(max-width: 640px)");
  const [at, setAt] = useState({ i: 0, n: 0 });
  const { i } = at;
  const line = lines[Math.min(i, lines.length - 1)];
  const text = t(line.text);
  const n = reduced ? text.length : Math.min(at.n, text.length);
  const done = n >= text.length;
  const last = i >= lines.length - 1;
  const view = useView(line.target);
  const side = sideOf(line, view);

  const root = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const [top, setTop] = useState(false);

  // Daktilo efekti
  useEffect(() => {
    if (done) return;
    const timer = setInterval(() => setAt((s) => ({ ...s, n: s.n + 1 })), 18);
    return () => clearInterval(timer);
  }, [done, i]);

  const advance = () => {
    if (!done) setAt({ i, n: text.length });
    else if (!last) setAt({ i: i + 1, n: 0 });
  };
  const back = () => i > 0 && setAt({ i: i - 1, n: Number.MAX_SAFE_INTEGER });

  // Kaydırma kilidi ve odağın geri verilmesi
  useEffect(() => {
    const dialog = root.current!;
    const before = document.activeElement as HTMLElement | null;
    const y = window.scrollY;
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = overflow;
      // inert kalksın diye bir sonraki turda
      setTimeout(() => {
        if (dialog.isConnected) return;
        window.scrollTo({ top: y });
        if (before && before !== document.body && before.isConnected) before.focus({ preventScroll: true });
      });
    };
  }, []);

  useEffect(() => {
    if (done && last) primary.current?.focus({ preventScroll: true });
    else if (!root.current?.contains(document.activeElement)) next.current?.focus({ preventScroll: true });
  }, [done, last, i]);

  // Hedefi balonun örtmediği yere kaydırır; alta sığmıyorsa anlatıcı yukarı geçer.
  useEffect(() => {
    let frame = 0;
    const place = () => {
      const el = find(line.target);
      if (!el || !face.current || !bubble.current) return setTop(false);
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const f = face.current.getBoundingClientRect();
      const underFace = side === "right" ? r.right > f.left + 30 : r.left < f.right - 30;
      const foot = Math.min(vh - 80, (underFace ? Math.max(f.height, bubble.current.offsetHeight + 30) : bubble.current.offsetHeight + 40) + 8);
      const head = headerBottom();
      const doc = r.top + window.scrollY - head;
      const max = Math.max(0, html.scrollHeight - vh);
      const plan = (from: number) => {
        const room = vh - head - foot;
        const want = r.height + 24 <= room ? doc - from - (room - r.height) / 2 : doc - from - 14;
        const y = Math.max(0, Math.min(max, want));
        const seen = Math.max(0, Math.min(doc - y + r.height, from + room) - Math.max(doc - y, from));
        // Uzun hedefte üst kısmın görünmesi gerekir
        return { y, seen: doc - y >= from - 1 ? seen : 0 };
      };
      const low = plan(0);
      const high = plan(foot);
      const need = Math.min(r.height, vh - head - foot, 220);
      const up = low.seen < need && high.seen > low.seen;
      setTop(up);
      window.scrollTo({ top: up ? high.y : low.y, behavior: reduced ? "auto" : "smooth" });
    };
    const html = document.documentElement;
    frame = requestAnimationFrame(place);
    // Yazı tipi ve tahta geç yerleşebilir
    const later = setTimeout(place, 450);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
    };
  }, [line.target, i, side, view.vw, view.vh, reduced]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "Tab") {
      const all = [...root.current!.querySelectorAll<HTMLElement>("button")];
      const k = all.indexOf(document.activeElement as HTMLElement);
      const to = e.shiftKey ? (k <= 0 ? all.length - 1 : k - 1) : k >= all.length - 1 ? 0 : k + 1;
      e.preventDefault();
      all[to]?.focus();
      return;
    }
    const onButton = (e.target as HTMLElement).closest("button");
    if (e.key === "ArrowRight") advance();
    else if (e.key === "ArrowLeft") back();
    else if (e.key === "Enter" || e.key === " ") {
      // Basılı tutulan tuş seçenek tetiklemesin
      if (e.repeat) return e.preventDefault();
      if (onButton) return;
      advance();
    } else return;
    e.preventDefault();
  };

  const hole = view.target && holePath(view.target, view);
  // Ok, anlatıcının durduğu şeridin dışında aranır
  const band = phone ? 320 : 250;
  const arrow = hole && arrowPath(hole, view, { x: 0, y: top ? view.head : view.vh - band, w: view.vw, h: band });
  const choosing = done && last;

  return (
    <div
      ref={root}
      className={css.modal}
      role="dialog"
      aria-modal="true"
      aria-label={t(NARRATOR_NAME)}
      aria-describedby="narrator-line"
      tabIndex={-1}
      onKeyDown={onKey}
      onMouseDown={(e) => !(e.target as HTMLElement).closest("button") && e.preventDefault()}
      onClick={(e) => !(e.target as HTMLElement).closest("button") && advance()}
    >
      <svg className={css.dim} width="100%" height="100%" aria-hidden focusable="false">
        <path className={css.shade} fillRule="evenodd" d={`M0 0H${view.vw + 40}V${view.vh + 40}H0Z${hole ? hole.d : ""}`} />
        {hole && <Marker d={hole.d} />}
        {arrow && (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={arrow} className={css.markerInk} />
            <path d={arrow} className={css.marker} />
          </g>
        )}
      </svg>
      <p id="narrator-line" className={css.sr} aria-live="polite" aria-atomic="true">
        {text}
      </p>
      <div className={`${css.stage} ${top ? css.atTop : ""} ${side === "right" ? css.fromRight : ""}`} style={top ? { top: view.head } : undefined}>
        <div ref={face} className={css.faceCell}>
          <Avatar line={line} side={side} beat={i} sizes={FACE_SIZES} />
          <Preload line={lines[i + 1]} sizes={FACE_SIZES} />
        </div>
        <div ref={bubble} className={css.bubbleCell}>
          <NameTag name={t(NARRATOR_NAME)} />
          <Bubble tail={!phone ? side : side === "right" ? "downRight" : "down"}>
            {note && (
              <p className={css.hint} role="status">
                {note}
              </p>
            )}
            <p className={css.text} aria-hidden>
              {text.slice(0, n)}
              <span className={css.unsaid}>{text.slice(n)}</span>
            </p>
            {quiz && choosing && (
              <div className={css.answers}>
                {choices.map((c, k) => (
                  <button key={c.label} ref={c.primary ? primary : undefined} type="button" onClick={c.onSelect}>
                    <b aria-hidden>{"ABC"[k]}</b>
                    {t(c.label)}
                  </button>
                ))}
              </div>
            )}
            <div className={css.controls}>
              {lines.length > 1 && (
                <span className={css.count}>
                  {i + 1}/{lines.length}
                </span>
              )}
              <button type="button" className={css.skip} onClick={onClose}>
                {t("Atla")}
              </button>
              <span className={css.actions}>
                {choosing && quiz ? null : choosing ? (
                  choices.map((c) => (
                    <button key={c.label} ref={c.primary ? primary : undefined} type="button" className={`${css.btn} ${c.primary ? css.btnMain : ""}`} onClick={c.onSelect}>
                      {t(c.label)}
                    </button>
                  ))
                ) : (
                  <button ref={next} type="button" className={`${css.btn} ${css.btnMain}`} onClick={advance}>
                    {t("Devam")}
                    <svg className={css.nextArrow} viewBox="0 0 30 18" aria-hidden focusable="false">
                      <path d="M2 9H26M19 2L26 9L19 16" />
                    </svg>
                  </button>
                )}
              </span>
            </div>
          </Bubble>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Öğretici balonu                                                      */
/* ------------------------------------------------------------------ */

// Adımlar arasında bileşen yeniden kurulur; odak isteği burada saklanır.
let coachRefocus = false;

/** Oyunu durdurmayan anlatım: öğretici adımları. Hedef alan işaretlenir, oyuncu oynamaya devam eder. */
export function Coach({ line, step, total, onNext, onQuit }: { line: Line; step: number; total: number; /** Yalnız okunup geçilen adımlarda. */ onNext?: () => void; onQuit: () => void }) {
  const t = useT();
  const phone = useMedia("(max-width: 640px)");
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [folded, setFolded] = useState(false);
  // Aynı adımın metni ya da hedefi değişebilir: yeni söz balonu geri açar
  const sig = `${line.text}|${line.target ?? ""}`;
  const [shownSig, setShownSig] = useState(sig);
  if (sig !== shownSig) {
    setShownSig(sig);
    setFolded(false);
  }
  const [said, setSaid] = useState("");
  const view = useView(line.target);
  // Küçültülünce sol köşede bekler
  const side = folded ? "left" : sideOf(line, view);
  const box = useRef<HTMLElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const text = t(line.text);

  useEffect(() => {
    const timer = setTimeout(() => setSaid(text), 120);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    if (!coachRefocus) return;
    coachRefocus = false;
    (main.current ?? toggle.current)?.focus({ preventScroll: true });
  }, []);

  // Adım başlarken hedef görünmüyorsa bir kez kaydırır
  useEffect(() => {
    const timer = setTimeout(() => {
      const el = find(line.target);
      if (!el || cardsDialog()) return;
      const r = el.getBoundingClientRect();
      const room = window.innerHeight - (box.current?.offsetHeight ?? 0) - 16;
      if (Math.min(r.bottom, room) - Math.max(r.top, 0) >= Math.min(r.height, 160)) return;
      const top = window.scrollY + r.top - (r.height < room ? (room - r.height) / 2 : 14);
      window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
    }, 250);
    return () => clearTimeout(timer);
  }, [line.target, reduced]);

  // Sayfanın sonu ve kart penceresi balonun altında kalmasın diye boşluk bırakır
  useEffect(() => {
    const el = box.current!;
    const overlay = view.cards ? cardsDialog()?.parentElement : null;
    const target = overlay ?? document.body;
    const before = target.style.paddingBottom;
    const ro = new ResizeObserver(() => {
      target.style.paddingBottom = `${el.offsetHeight + 24}px`;
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      target.style.paddingBottom = before;
    };
  }, [view.cards]);

  const hole = !view.cards && view.target ? holePath(view.target, view) : null;

  return (
    <>
      {hole && (
        <svg className={css.coachMark} width="100%" height="100%" aria-hidden focusable="false">
          <Marker d={hole.d} />
        </svg>
      )}
      <aside ref={box} className={`${css.coach} ${view.cards ? css.coachOver : ""} ${folded ? css.folded : ""} ${side === "right" ? css.coachRight : ""}`} aria-label={t("Öğretici")}>
        <p className={css.sr} aria-live="polite" aria-atomic="true">
          {said}
        </p>
        <button ref={toggle} type="button" className={css.coachFace} aria-expanded={!folded} aria-label={folded ? t("Öğretici balonunu aç") : t("Öğretici balonunu küçült")} onClick={() => setFolded(!folded)}>
          <Avatar line={line} side={side} beat={sig} sizes="96px" />
          {folded && (
            <span className={css.foldedCount} aria-hidden>
              {step}/{total}
            </span>
          )}
        </button>
        {!folded && (
          <div className={css.coachBubble}>
            <Bubble tail={phone ? "none" : side} small>
              <p key={sig} className={`${css.text} ${css.fresh}`}>
                {text}
              </p>
              <div className={css.controls}>
                <span className={css.count}>
                  {step}/{total}
                </span>
                <button type="button" className={css.skip} onClick={onQuit}>
                  {t("Öğreticiden çık")}
                </button>
                <span className={css.actions}>
                  <button type="button" className={css.skip} onClick={() => setFolded(true)}>
                    {t("Küçült")}
                  </button>
                  {onNext && (
                    <button
                      ref={main}
                      type="button"
                      data-next
                      className={`${css.btn} ${css.btnMain}`}
                      onClick={() => {
                        coachRefocus = true;
                        onNext();
                      }}
                    >
                      {t("Anladım")}
                    </button>
                  )}
                </span>
              </div>
            </Bubble>
          </div>
        )}
      </aside>
    </>
  );
}

/** Panel içinde küçük avatarlı tek cümle: kazanma ve kaybetme yorumu. */
export function NarratorNote({ line }: { line: Line }) {
  const t = useT();
  const side: Side = line.mood === "worried" ? "right" : "left";
  // .finish p/button kuralları sızmasın diye yalnız div kullanılır
  return (
    <div className={`${css.note} ${side === "right" ? css.noteRight : ""}`}>
      <Avatar line={line} side={side} sizes="72px" className={css.noteFace} />
      <Bubble tail={side === "right" ? "downRight" : "down"} small className={css.noteBubble}>
        <div className={css.text}>{t(line.text)}</div>
      </Bubble>
    </div>
  );
}
