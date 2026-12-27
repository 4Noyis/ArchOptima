"use client";
/**
 * Tamamlanan senaryolar ve yıldızları (yalnız bu tarayıcıda, localStorage). Koşunun kendisi kaydedilmez;
 * hangi senaryoların kazanıldığı ve her bölümün en iyi sonucu ayrı anahtarlarda tutulur.
 */
import { useMemo, useSyncExternalStore } from "react";

const KEY = "archoptima-game-cleared";
const STARS_KEY = "archoptima-game-stars";
const listeners = new Set<() => void>();

function readKey(key: string, empty: string): string {
  try {
    return localStorage.getItem(key) ?? empty;
  } catch {
    return empty;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
  listeners.forEach((l) => l());
}
const read = () => readKey(KEY, "[]");
const readStars = () => readKey(STARS_KEY, "{}");

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function parse(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markCleared(id: string) {
  const list = new Set(parse(read()));
  if (list.has(id)) return;
  list.add(id);
  write(KEY, [...list]);
}

export function useCleared(): Set<string> {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  return useMemo(() => new Set(parse(raw)), [raw]);
}

/** Bir koşunun üç hedefi: tutan true. */
export type StarRow = readonly [boolean, boolean, boolean];
export const starCount = (row: StarRow) => row.filter(Boolean).length;

/** Kayıt: bölüm kimliği → "110" gibi üç hane. Tanınmayan değerler atlanır. */
export function parseStars(raw: string): Record<string, StarRow> {
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).flatMap(([id, x]) => (typeof x === "string" && /^[01]{3}$/.test(x) ? [[id, [x[0] === "1", x[1] === "1", x[2] === "1"] as const]] : [])));
  } catch {
    return {};
  }
}

/** Koşunun sonucunu saklar; daha az ya da eşit yıldızlı koşu eskisinin yerini almaz. */
export function markStars(id: string, row: StarRow) {
  const all = parseStars(readStars());
  if (starCount(row) <= (all[id] ? starCount(all[id]) : 0)) return;
  write(STARS_KEY, Object.fromEntries(Object.entries({ ...all, [id]: row }).map(([k, r]) => [k, r.map(Number).join("")])));
}

export function useBestStars(): Record<string, StarRow> {
  const raw = useSyncExternalStore(subscribe, readStars, () => "{}");
  return useMemo(() => parseStars(raw), [raw]);
}

const TOUR_KEY = "archoptima-game-tour";
/** Karşılama turu bu tarayıcıda görüldü mü? Depolama kapalıysa her girişte açılmaması için "görüldü" sayılır. */
export function tourSeen(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) !== null;
  } catch {
    return true;
  }
}
export function markTourSeen() {
  try {
    localStorage.setItem(TOUR_KEY, "1");
  } catch {
    /* depolama kapalı */
  }
}
