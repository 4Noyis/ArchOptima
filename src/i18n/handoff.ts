"use client";

import { useEffect, useRef } from "react";

/**
 * Dil değişince sayfa yeniden yüklenir (iki dilin kök düzeni ayrı). Yalnız bellekte duran işin
 * (profil, oyun koşusu) kaybolmaması için geçiş anında sessionStorage'a bırakılır, yeni sayfada bir kez okunur.
 */
const PREFIX = "archoptima.handoff.";
const savers = new Map<string, () => unknown>();

export function saveHandoffs() {
  for (const [key, get] of savers) {
    try {
      sessionStorage.setItem(PREFIX + key, JSON.stringify(get()));
    } catch {
      /* depolama kapalı: iş taşınamaz, dil yine de değişir */
    }
  }
}

export function useHandoff<S>(key: string, value: S, restore: (v: S) => void) {
  const latest = useRef(value);
  const onRestore = useRef(restore);
  useEffect(() => {
    latest.current = value;
    onRestore.current = restore;
  });
  useEffect(() => {
    savers.set(key, () => latest.current);
    try {
      const raw = sessionStorage.getItem(PREFIX + key);
      if (raw) {
        sessionStorage.removeItem(PREFIX + key);
        onRestore.current(JSON.parse(raw) as S);
      }
    } catch {
      /* bozuk kayıt: varsayılanla devam */
    }
    return () => void savers.delete(key);
  }, [key]);
}
