/**
 * Bölüm sonu kartları (Nine Kings esinli): her başarılı dalgadan sonra üç farklı karttan biri seçilir.
 * Kartlar bedavadır; etkileri tahtadaki bileşenlere ve bütçeye uygulanır.
 */
import { mAll } from "@/i18n/core";
import { freeCell, type Board } from "./board";
import { SPECS, roleOf } from "./components";
import type { LevelDef } from "./levels/types";
import type { Mods } from "./simulation";

export type CardId = "funding" | "freeServer" | "appTune" | "dbTune" | "cacheWarm" | "lbTune";
export type CardCategory = "Ekonomi" | "Kapasite" | "Veri" | "Önbellek" | "Ağ";
export type Card = { id: CardId; title: string; benefit: string; tradeoff: string; prerequisite: string; max: number; category: CardCategory; icon: string };

export const CARDS: Record<CardId, Card> = mAll<Record<CardId, Card>>({
  funding: { id: "funding", category: "Ekonomi", icon: "$", title: "Melek yatırım", benefit: "+$50 bütçe; hemen harcanabilir.", tradeoff: "Kapasite getirmez; doğru bileşene harcanmazsa boşa gider.", prerequisite: "Yok", max: 9 },
  freeServer: { id: "freeServer", category: "Kapasite", icon: "▣", title: "Hibe sunucu", benefit: "Ücretsiz bir Node.js sunucu tahtaya eklenir (30 istek/sn).", tradeoff: "Bağlanmazsa boşta kalır; birden fazla sunucu için yük dengeleyici gerekir. Satılırsa para getirmez.", prerequisite: "Tahtada boş hücre", max: 9 },
  appTune: { id: "appTune", category: "Kapasite", icon: "⚙", title: "Uygulama profili", benefit: "Her sunucu +8 istek/sn kapasite kazanır.", tradeoff: "Veritabanı yükünü azaltmaz; darboğaz veri katmanındaysa işe yaramaz.", prerequisite: "En az bir sunucu", max: 2 },
  dbTune: { id: "dbTune", category: "Veri", icon: "◫", title: "İndeks + sorgu optimizasyonu", benefit: "Veritabanı +15 okuma, +8 yazma /sn.", tradeoff: "Uygulama kapasitesi değişmez.", prerequisite: "Tahtada veritabanı", max: 2 },
  cacheWarm: { id: "cacheWarm", category: "Önbellek", icon: "ϟ", title: "Önbellek ısıtma", benefit: "Önbellek isabeti +15 puan (Redis'te en az %80); soğuk önbellek olayından etkilenmez.", tradeoff: "Yazmalara faydası yok; sunucular önbelleğe bağlı değilse etkisiz.", prerequisite: "Tahtada önbellek", max: 1 },
  lbTune: { id: "lbTune", category: "Ağ", icon: "⇄", title: "Açık tutulan bağlantılar", benefit: "Yük dengeleyicinin gecikmesi 4 ms azalır, kapasitesi +150 istek/sn olur.", tradeoff: "Yalnız yük dengeleyici trafik yolundaysa fark yaratır.", prerequisite: "Tahtada yük dengeleyici", max: 1 },
});
/** Kartın görünen yüzü: genel kart ya da bölümün kendi kartı. */
export const cardOf = (id: string, level?: LevelDef): Omit<Card, "id" | "max"> => level?.cards.find((c) => c.id === id) ?? CARDS[id as CardId];
export const FUNDING = 50;
export const CARD_ORDER: CardId[] = ["funding", "freeServer", "appTune", "dbTune", "cacheWarm", "lbTune"];

const has = (b: Board, role: ReturnType<typeof roleOf>) => b.nodes.some((n) => roleOf(n.kind) === role);

export function eligibleCards(board: Board, picked: CardId[]): CardId[] {
  return CARD_ORDER.filter((id) => {
    if (picked.filter((p) => p === id).length >= CARDS[id].max) return false;
    if (id === "freeServer") return freeCell(board, SPECS.node.home) !== null;
    if (id === "appTune") return has(board, "app");
    if (id === "dbTune") return has(board, "db");
    if (id === "cacheWarm") return has(board, "cache");
    if (id === "lbTune") return has(board, "lb");
    return true;
  });
}

/** Tohumlu, deterministik karıştırma (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Aynı tohum + dalga her zaman aynı üç farklı kartı verir. */
export function cardOffer(board: Board, picked: CardId[], waveIndex: number, seed: number): CardId[] {
  const pool = eligibleCards(board, picked);
  const rand = rng(seed * 7919 + waveIndex * 104729);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

export function applyMods(mods: Mods, card: CardId): Mods {
  switch (card) {
    case "appTune": return { ...mods, appBonus: mods.appBonus + 8 };
    case "dbTune": return { ...mods, dbRead: mods.dbRead + 15, dbWrite: mods.dbWrite + 8 };
    case "cacheWarm": return { ...mods, cacheHit: Math.min(0.95, Math.max(0.8, mods.cacheHit + 0.15)), warm: true };
    case "lbTune": return { ...mods, lbMsCut: 4, lbBonus: 150 };
    default: return mods;
  }
}
