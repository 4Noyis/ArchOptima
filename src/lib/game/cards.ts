/**
 * Bölüm sonu kartları (Nine Kings esinli): her başarılı dalgadan sonra üç farklı karttan biri seçilir.
 * Kartlar bedavadır; etkileri tahtadaki bileşenlere ve bütçeye uygulanır.
 */
import { mAll } from "@/i18n/core";
import { freeCell, levelOf, type Board } from "./board";
import { SPECS, roleOf, type ComponentKind } from "./components";
import { usesOf } from "./levels/links";
import type { LevelCard, LevelDef } from "./levels/types";
import type { Mods } from "./simulation";

export type GeneralCardId = "funding" | "freeServer" | "appTune" | "dbTune" | "cacheWarm";
/** Genel kart ya da bölüm kartı (LevelCard.id). */
export type CardId = GeneralCardId | (string & {});
export type CardCategory = "Ekonomi" | "Kapasite" | "Veri" | "Önbellek" | "Ağ";
export type Card = { id: CardId; title: string; benefit: string; tradeoff: string; prerequisite: string; max: number; category: CardCategory; icon: string };

const GENERAL: Record<GeneralCardId, Card> = mAll<Record<GeneralCardId, Card>>({
  funding: { id: "funding", category: "Ekonomi", icon: "$", title: "Melek yatırım", benefit: "+$50 bütçe; hemen harcanabilir.", tradeoff: "Kapasite getirmez; doğru bileşene harcanmazsa boşa gider.", prerequisite: "Yok", max: 9 },
  freeServer: { id: "freeServer", category: "Kapasite", icon: "▣", title: "Hibe sunucu", benefit: "Satın alınan en güçlü sunucunun aynısı ücretsiz gelir. Hiç yoksa Node.js gelir.", tradeoff: "Bağlanmazsa boşta kalır; birden fazla sunucu için yük dengeleyici gerekir. Satılırsa para getirmez.", prerequisite: "Tahtada boş hücre", max: 9 },
  appTune: { id: "appTune", category: "Kapasite", icon: "⚙", title: "Uygulama profili", benefit: "Her sunucu +8 istek/sn kapasite kazanır.", tradeoff: "Veritabanı yükünü azaltmaz; darboğaz veri katmanındaysa işe yaramaz.", prerequisite: "En az bir sunucu", max: 2 },
  dbTune: { id: "dbTune", category: "Veri", icon: "◫", title: "İndeks + sorgu optimizasyonu", benefit: "Veritabanı +15 okuma, +8 yazma /sn.", tradeoff: "Uygulama kapasitesi değişmez.", prerequisite: "Tahtada veritabanı", max: 2 },
  cacheWarm: { id: "cacheWarm", category: "Önbellek", icon: "ϟ", title: "Önbellek ısıtma", benefit: "Önbellek isabeti +15 puan (Redis'te en az %80, en çok %95), CDN'in payı da artar; soğuk önbellek olayından etkilenmez.", tradeoff: "Yazmalara faydası yok; sunucular önbelleğe bağlı değilse etkisiz.", prerequisite: "Tahtada önbellek", max: 1 },
});
/** Genel kartlar. Bölüm kartı da gelebilecek yerde `cardOf` kullanın. */
export const CARDS: Readonly<Record<string, Card>> = GENERAL;
const levelCard = (id: CardId, level?: LevelDef): LevelCard | undefined => level?.cards.find((c) => c.id === id);
/** Kartın görünen yüzü: genel kart ya da bölümün kendi kartı. */
export const cardOf = (id: CardId, level?: LevelDef): Omit<Card, "id" | "max"> => levelCard(id, level) ?? CARDS[id];
export const FUNDING = 50;
/** Artık sunulmayan genel kart ("Açık tutulan bağlantılar"). Onu almış eski kayıtlar açılsın diye tanınır ve etkisi (applyMods) sürer. */
const RETIRED = "lbTune";
export const CARD_ORDER: GeneralCardId[] = ["funding", "freeServer", "appTune", "dbTune", "cacheWarm"];
export const isCardId = (id: unknown, level?: LevelDef): id is CardId => typeof id === "string" && (CARD_ORDER.some((c) => c === id) || id === RETIRED || !!levelCard(id, level));
/**
 * Bedava sunucunun türü: satın alınanların en güçlüsü (kapasitesi en yüksek olan) neyse o; satın alınmış sunucu yoksa Node.js.
 * Bedava ve hazır gelen sunucular sayılmaz. Yük sunuculara eşit bölünür: Go'nun yanına gelen Node.js en zayıf halka olur ve
 * kazanan mimariye kaybettirebilirdi. Java'nın tuzak olduğu bölümlerde ayrı bir kural yok: hediyeyle bile Java planı Go planından
 * ucuza gelmiyor (tests/balance.test.ts).
 */
export const giftServer = (board: Board): ComponentKind =>
  board.nodes.reduce<ComponentKind | null>((best, n) => (n.paid > 0 && roleOf(n.kind) === "app" && (!best || SPECS[n.kind].capacity! > SPECS[best].capacity!) ? n.kind : best), null) ?? "node";
/** Kartın hemen verdikleri: para ya da bedava parça. */
export const grantOf = (id: CardId, board: Board): { budget?: number; part?: ComponentKind } => {
  const own = levelCard(id, levelOf(board));
  if (own) return { budget: own.grant?.budget, part: own.grant?.server ? giftServer(board) : own.grant?.part };
  return id === "funding" ? { budget: FUNDING } : id === "freeServer" ? { part: giftServer(board) } : {};
};

const has = (b: Board, role: ReturnType<typeof roleOf>) => b.nodes.some((n) => roleOf(n.kind) === role);

/** "Hibe sunucu" bu bölümde sunulur mu: model uygulama sunucusunu okur, mağaza Node.js satar ve bölümün aynı sunucuyu veren kendi kartı yoktur. */
const givesServer = (level: LevelDef) => usesOf(level).app && level.data.catalog.includes("node") && !level.cards.some((c) => c.grant?.server);

/** Sunulabilen kartlar. Bölümde yalnız işe yarayanlar kalır: modelin okumadığı parçayı güçlendiren genel kart sunulmaz. */
export function eligibleCards(board: Board, picked: CardId[]): CardId[] {
  const level = levelOf(board);
  const general = CARD_ORDER.filter((id) => {
    if (picked.filter((p) => p === id).length >= CARDS[id].max) return false;
    if (id === "freeServer") return freeCell(board, SPECS.node.home) !== null && (!level || givesServer(level));
    if (id === "appTune") return has(board, "app") && (!level || usesOf(level).app);
    if (id === "dbTune") return level ? usesOf(level).db && board.nodes.some((n) => level.data.dbKinds.includes(n.kind)) : has(board, "db");
    if (id === "cacheWarm") return has(board, "cache") && (!level || usesOf(level).hit);
    return true;
  });
  const fits = (c: LevelCard) => {
    const { part } = grantOf(c.id, board);
    return !part || freeCell(board, SPECS[part].home) !== null;
  };
  const own = (level?.cards ?? []).filter((c) => !picked.includes(c.id) && (!c.needs || c.needs.some((k) => board.nodes.some((n) => n.kind === k))) && fits(c));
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
  const own = levelCard(card, level);
  if (own) return { ...mods, cards: [...(mods.cards ?? []), card], ...(own.cacheHit ? { cacheHit: Math.min(0.95, mods.cacheHit + own.cacheHit) } : {}) };
  switch (card) {
    case "appTune": return { ...mods, appBonus: mods.appBonus + 8 };
    case "dbTune": return { ...mods, dbRead: mods.dbRead + 15, dbWrite: mods.dbWrite + 8 };
    case "cacheWarm": return { ...mods, cacheHit: Math.min(0.95, Math.max(0.8, mods.cacheHit + 0.15)), warm: true };
    case RETIRED: return { ...mods, lbMsCut: 4, lbBonus: 150 };
    default: return mods;
  }
}
