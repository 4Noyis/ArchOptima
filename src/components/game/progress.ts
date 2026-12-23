"use client";
/**
 * Tamamlanan senaryolar (yalnız bu tarayıcıda, localStorage). Koşunun kendisi kaydedilmez;
 * yalnız hangi senaryoların kazanıldığı, önerilen sıradaki senaryoyu göstermek için tutulur.
 */
import { useMemo, useSyncExternalStore } from "react";

const KEY = "archoptima-game-cleared";
const listeners = new Set<() => void>();

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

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
  try {
    localStorage.setItem(KEY, JSON.stringify([...list]));
  } catch {
    return;
  }
  listeners.forEach((l) => l());
}

export function useCleared(): Set<string> {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  return useMemo(() => new Set(parse(raw)), [raw]);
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
