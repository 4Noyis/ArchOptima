"use client";
/**
 * Arenada kazanılan tahtanın masaya geçişi (yalnız bu tarayıcıda, localStorage). Tahtanın kendisi saklanır, çizimi değil:
 * masa onu her açılışta etkin dilde çizer. Masada yapılan değişiklikler ayrı bir anahtarda (`draftKey`) durur.
 */
import { useSyncExternalStore } from "react";
import type { Board } from "@/lib/game/board";
import { boardFrom } from "@/lib/game/saved";
import type { Scenario } from "@/lib/game/scenario";

export const draftKey = (id: string) => `archoptima.sd.v1.arena.${id}`;
export const boardKey = (id: string) => `${draftKey(id)}.board`;

/** Mimariyi değiştirmeyen alanlar (alındığı dalga, ödenen para) sabitlenir: aynı tahta hep aynı kaydı verir. */
const pack = (board: Board, dial: string) =>
  JSON.stringify({ dial, board: { level: board.level, nodes: board.nodes.map(({ id, kind, at }) => ({ id, kind, at, boughtWave: 0, paid: 0 })), links: board.links.map(({ from, to }) => ({ from, to })) } });

/**
 * Tahtayı masaya bırakır. Masada bu bölümün başka bir tahtası üstünde çalışılmışsa önce sorulur; oyuncu vazgeçerse
 * hiçbir şey değişmez ve false döner. Aynı tahta yeniden açılırsa değişiklikler kalır.
 */
export function keepBoard(id: string, board: Board, dial: string, confirm: () => boolean): boolean {
  const next = pack(board, dial);
  try {
    if (localStorage.getItem(boardKey(id)) === next) return true;
    if (localStorage.getItem(draftKey(id)) !== null && !confirm()) return false;
    localStorage.setItem(boardKey(id), next);
    localStorage.removeItem(draftKey(id));
  } catch {
    /* depolama kapalı: masa, tahtanın bulunamadığını söyler */
  }
  return true;
}

/** Kaydı açar; kayıt yoksa, bozuksa ya da bölümün eski bir haline aitse null. */
export function openBoard(raw: string | null, sc: Scenario): { board: Board; dial: string } | null {
  if (!raw) return null;
  try {
    const kept = JSON.parse(raw) as { board?: unknown; dial?: unknown } | null;
    const board = boardFrom(kept?.board, sc);
    return board && { board, dial: typeof kept?.dial === "string" ? kept.dial : "" };
  } catch {
    return null;
  }
}

const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};
const read = (id: string) => {
  try {
    return localStorage.getItem(boardKey(id));
  } catch {
    return null;
  }
};
/** Bölümün masaya bırakılmış tahtası; sayfa tarayıcıda açılana kadar undefined. */
export const useKeptBoard = (id: string): string | null | undefined => useSyncExternalStore<string | null | undefined>(subscribe, () => read(id), () => undefined);
