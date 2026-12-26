/**
 * Bölüm sonu kartları (Nine Kings esinli): her başarılı dalgadan sonra üç farklı karttan biri seçilir.
 * Kartlar bedavadır; etkileri tahtadaki bileşenlere ve bütçeye uygulanır.
 */
import { mAll } from "@/i18n/core";
import { freeCell, levelOf, type Board } from "./board";
import { SPECS, roleOf } from "./components";
import { usesOf } from "./levels/links";
import type { LevelCard, LevelDef } from "./levels/types";
import type { Mods } from "./simulation";

export type GeneralCardId = "funding" | "freeServer" | "appTune" | "dbTune" | "cacheWarm" | "lbTune";
/** Genel kart ya da bölüm kartı (LevelCard.id). */
export type CardId = GeneralCardId | (string & {});
export type CardCategory = "Ekonomi" | "Kapasite" | "Veri" | "Önbellek" | "Ağ";
export type Card = { id: CardId; title: string; benefit: string; tradeoff: string; prerequisite: string; max: number; category: CardCategory; icon: string };

const GENERAL: Record<GeneralCardId, Card> = mAll<Record<GeneralCardId, Card>>({
  funding: { id: "funding", category: "Ekonomi", icon: "$", title: "Melek yatırım", benefit: "+$50 bütçe; hemen harcanabilir.", tradeoff: "Kapasite getirmez; doğru bileşene harcanmazsa boşa gider.", prerequisite: "Yok", max: 9 },
  freeServer: { id: "freeServer", category: "Kapasite", icon: "▣", title: "Hibe sunucu", benefit: "Ücretsiz bir Node.js sunucu tahtaya eklenir (30 istek/sn).", tradeoff: "Bağlanmazsa boşta kalır; birden fazla sunucu için yük dengeleyici gerekir. Satılırsa para getirmez.", prerequisite: "Tahtada boş hücre", max: 9 },
  appTune: { id: "appTune", category: "Kapasite", icon: "⚙", title: "Uygulama profili", benefit: "Her sunucu +8 istek/sn kapasite kazanır.", tradeoff: "Veritabanı yükünü azaltmaz; darboğaz veri katmanındaysa işe yaramaz.", prerequisite: "En az bir sunucu", max: 2 },
  dbTune: { id: "dbTune", category: "Veri", icon: "◫", title: "İndeks + sorgu optimizasyonu", benefit: "Veritabanı +15 okuma, +8 yazma /sn.", tradeoff: "Uygulama kapasitesi değişmez.", prerequisite: "Tahtada veritabanı", max: 2 },
  cacheWarm: { id: "cacheWarm", category: "Önbellek", icon: "ϟ", title: "Önbellek ısıtma", benefit: "Önbellek isabeti +15 puan (Redis'te en az %80, en çok %95), CDN'in payı da artar; soğuk önbellek olayından etkilenmez.", tradeoff: "Yazmalara faydası yok; sunucular önbelleğe bağlı değilse etkisiz.", prerequisite: "Tahtada önbellek", max: 1 },
  lbTune: { id: "lbTune", category: "Ağ", icon: "⇄", title: "Açık tutulan bağlantılar", benefit: "Yük dengeleyicinin gecikmesi 4 ms azalır, kapasitesi +150 istek/sn olur.", tradeoff: "Yalnız yük dengeleyici trafik yolundaysa fark yaratır.", prerequisite: "Tahtada yük dengeleyici", max: 1 },
});
/** Genel kartlar. Bölüm kartı da gelebilecek yerde `cardOf` kullanın. */
export const CARDS: Readonly<Record<string, Card>> = GENERAL;
const levelCard = (id: CardId, level?: LevelDef): LevelCard | undefined => level?.cards.find((c) => c.id === id);
/** Kartın görünen yüzü: genel kart ya da bölümün kendi kartı. */
export const cardOf = (id: CardId, level?: LevelDef): Omit<Card, "id" | "max"> => levelCard(id, level) ?? CARDS[id];
export const FUNDING = 50;
export const CARD_ORDER: GeneralCardId[] = ["funding", "freeServer", "appTune", "dbTune", "cacheWarm", "lbTune"];
export const isCardId = (id: unknown, level?: LevelDef): id is CardId => typeof id === "string" && (CARD_ORDER.some((c) => c === id) || !!levelCard(id, level));
/** Kartın hemen verdikleri: para ya da bedava parça. */
export const grantOf = (id: CardId, level?: LevelDef): NonNullable<LevelCard["grant"]> => levelCard(id, level)?.grant ?? (id === "funding" ? { budget: FUNDING } : id === "freeServer" ? { part: "node" } : {});

const has = (b: Board, role: ReturnType<typeof roleOf>) => b.nodes.some((n) => roleOf(n.kind) === role);

/** Sunulabilen kartlar. Bölümde yalnız işe yarayanlar kalır: modelin okumadığı parçayı güçlendiren genel kart sunulmaz. */
export function eligibleCards(board: Board, picked: CardId[]): CardId[] {
  const level = levelOf(board);
  const general = CARD_ORDER.filter((id) => {
    if (picked.filter((p) => p === id).length >= CARDS[id].max) return false;
    if (id === "freeServer") return freeCell(board, SPECS.node.home) !== null && (!level || (usesOf(level).app && level.data.catalog.includes("node")));
    if (id === "appTune") return has(board, "app") && (!level || usesOf(level).app);
    if (id === "dbTune") return level ? usesOf(level).db && board.nodes.some((n) => level.data.dbKinds.includes(n.kind)) : has(board, "db");
    if (id === "cacheWarm") return has(board, "cache") && (!level || usesOf(level).hit);
    if (id === "lbTune") return has(board, "lb");
    return true;
  });
  const own = (level?.cards ?? []).filter((c) => !picked.includes(c.id) && (!c.needs || c.needs.some((k) => board.nodes.some((n) => n.kind === k))) && (!c.grant?.part || freeCell(board, SPECS[c.grant.part].home) !== null));
  return [...general, ...own.map((c) => c.id)];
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

/** Aynı tohum + dalga her zaman aynı farklı kartları verir: üç kart, uygun bölüm kartı varsa biri odur. Bölümde uygun kart azsa teklif kısalır. */
export function cardOffer(board: Board, picked: CardId[], waveIndex: number, seed: number): CardId[] {
  const pool = eligibleCards(board, picked);
  const rand = rng(seed * 7919 + waveIndex * 104729);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const own = pool.filter((id) => !(id in CARDS));
  const general = pool.filter((id) => id in CARDS);
  const seats = Math.max(own.length ? 1 : 0, 3 - general.length); // genel kart azsa boş yer bölüm kartlarına kalır
  return [...own.slice(0, seats), ...general].slice(0, 3);
}

export function applyMods(mods: Mods, card: CardId, level?: LevelDef): Mods {
  if (levelCard(card, level)) return { ...mods, cards: [...(mods.cards ?? []), card] };
  switch (card) {
    case "appTune": return { ...mods, appBonus: mods.appBonus + 8 };
    case "dbTune": return { ...mods, dbRead: mods.dbRead + 15, dbWrite: mods.dbWrite + 8 };
    case "cacheWarm": return { ...mods, cacheHit: Math.min(0.95, Math.max(0.8, mods.cacheHit + 0.15)), warm: true };
    case "lbTune": return { ...mods, lbMsCut: 4, lbBonus: 150 };
    default: return mods;
  }
}
