/**
 * Oyunun renkleri. Temanın kendisi docs/tema.md ile src/lib/theme.ts'tedir; burada yalnız orada karşılığı olmayanlar durur:
 * durum, trafik türü, rol, kart kategorisi ve kademe. Hepsi kartonun üstünde okunacak kadar koyudur, matın üstüne konmaz.
 * CSS bu değerleri `gameVars` ile alır; stil dosyalarında ayrı renk yazılmaz.
 */
import { mAll } from "@/i18n/core";
import type { Role } from "@/lib/game/components";
import type { Tier } from "@/lib/game/scenario";
import { cardstock, mat, thread } from "@/lib/theme";

/** Durum: işaret, halka ve çubuk. Sarısı hardaldır; ana düğmenin sarısına benzemez. Koyuluk sarıdan kırmızıya artar: renk körü oyuncu da sırayı görür. */
export const STATUS = { ok: "#15803f", warn: "#b28200", close: "#c94c00", bad: "#a30f24", off: "#73827f" } as const;

/** Trafik türü; tasarım masasıyla ortak renkler theme.ts'ten gelir. Açıklıkları da farklıdır: renk körü oyuncu da çizgileri ayırır, paketin biçimi ayrıca söyler. */
export const TRAFFIC = { http: thread.sync, cache: "#2a8fbe", db: thread.replication, queue: thread.async, store: thread.data, job: thread.manage } as const;

/**
 * Rol: renkli fon kartonları. Birkaç sakin aile vardır: petrol (trafiği dağıtan ve karşılayan), mavi (veri), mor (kuyruk),
 * gül (depo), kraft (arka plan işi) ve gri karton (istemci, denetim). Aynı biçimi paylaşan roller açıklıkla da ayrılır.
 */
export const ROLE_COLOR: Record<Role, string> = {
  client: "#93a19f",
  edge: "#8db4cf",
  lb: mat.petrol,
  app: "#2f8f93",
  service: "#8cc4bc",
  cache: "#2a8fbe",
  db: "#4059a0",
  replica: "#93a5d2",
  queue: "#8570bd",
  store: "#b35c83",
  worker: "#a97e4e",
  gate: thread.manage,
  control: "#6f7b79",
};
/** Kısaltmanın zemini: rol renginin, üstünde beyaz yazı okunacak kadar koyusu. */
export const ROLE_DEEP: Record<Role, string> = {
  client: cardstock.plain,
  edge: cardstock.edge,
  lb: cardstock.entry,
  app: cardstock.app,
  service: "#35776f",
  cache: cardstock.cache,
  db: cardstock.db,
  replica: "#5468a3",
  queue: cardstock.queue,
  store: cardstock.store,
  worker: cardstock.worker,
  gate: thread.manage,
  control: cardstock.plain,
};

/** Kart kategorisi: bandın zemini ve yazısı. */
export const CATEGORY_COLOR: Record<string, string> = mAll<Record<string, string>>({ Ekonomi: cardstock.worker, Kapasite: mat.petrol, Veri: thread.replication, "Önbellek": cardstock.cache, "Ağ": thread.async });

/** Kademe: petrol, zorlaştıkça koyulaşır. İlk ikisinin üstünde yazı mürekkep, ötekilerde karton rengidir. */
export const TIER_COLOR: Record<Tier, { fill: string; text: string }> = {
  kolay: { fill: "#cfe3e1", text: mat.ink },
  orta: { fill: "#7fb8b7", text: mat.ink },
  zor: { fill: mat.petrol, text: mat.foam },
  uzman: { fill: "#0d3a3d", text: mat.foam },
};

/** `.game` ve deneme sayfasının kökünde tanımlanan CSS değişkenleri. */
export const gameVars = {
  "--ink": mat.ink,
  "--muted": mat.inkMuted,
  "--ok-line": STATUS.ok,
  "--bad-line": STATUS.bad,
  // Aynı renklerin yazı tonu
  "--ok": "var(--color-ok)",
  "--warn": "var(--color-warn)",
  "--close": "#a84300",
  "--bad": STATUS.bad,
  // Karton üstünde açık zemini
  "--ok-soft": "var(--color-ok-tint)",
  "--close-soft": "#fdeee0",
  "--bad-soft": "var(--color-bad-tint)",
  // Çizimlerde
  "--tint": TIER_COLOR.orta.fill,
  "--cache": TRAFFIC.cache,
  "--queue": TRAFFIC.queue,
} as React.CSSProperties;
