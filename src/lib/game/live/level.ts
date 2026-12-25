/** Canlı akış denemesinin parçaları ve tek bölümü. Sayılar oyun dengesi içindir, ölçüm değildir. */
import { m, mAll } from "@/i18n/core";
import type { Line } from "@/lib/game/story";

export type Kind = "client" | "server" | "db" | "cache" | "balancer" | "filter";
/** r: okuma, w: yazma, b: bot. */
export type ReqKind = "r" | "w" | "b";
export type Spec = {
  name: string;
  /** Seçilince görünen tek cümle. */
  does: string;
  cost: number;
  /** Bir isteği işleme süresi (sn), 1. seviyede. */
  service: number;
  /** Önünde bekleyebilen istek sayısı; taşan istek düşer. */
  room: number;
};

export const PARTS: Record<Exclude<Kind, "client">, Spec> = mAll<Record<Exclude<Kind, "client">, Spec>>({
  server: { name: "Sunucu", does: "İsteği cevaplanacak hâle getirir.", cost: 25, service: 0.42, room: 6 },
  db: { name: "Veritabanı", does: "Veriyi saklar, yolu bitirir.", cost: 20, service: 0.46, room: 6 },
  cache: { name: "Önbellek", does: "Okumaların bir kısmını yolda cevaplar.", cost: 20, service: 0.1, room: 8 },
  balancer: { name: "Dengeleyici", does: "Yolu kollara ayırır, boş kola gönderir.", cost: 15, service: 0.05, room: 10 },
  filter: { name: "Süzgeç", does: "Botları durdurur, gerisini geçirir.", cost: 15, service: 0.09, room: 8 },
});
export const CLIENT_NAME: string = m("Kullanıcı");
/** Seviyeye göre hız çarpanı ve bir üst seviyenin fiyat oranı. */
export const SPEED = [1, 1.6, 2.3];
export const MAX_LEVEL = SPEED.length;
export const upgradeCost = (kind: Exclude<Kind, "client">, level: number) => Math.round(PARTS[kind].cost * (level === 1 ? 0.8 : 1.4));

export type LiveWave = {
  /** Sırayla gelen istekler. */
  requests: string;
  /** İki istek arası (sn). */
  gap: number;
  /** Dalgayla birlikte açılan parçalar. */
  unlocks: Exclude<Kind, "client">[];
  /** Önbellek bu kadar okumayı kaçırarak başlar. */
  cold?: number;
  reward: number;
  intro: readonly Line[];
};

export const START_MONEY = 55;
export const MAX_HEARTS = 5;
/** Yıldız hedefleri: ortalama cevap süresi (sn) ve toplam harcama. */
export const GOALS = { seconds: 1.8, spent: 130 };

/** Son düşen isteğin nedeni: Mimar tek cümleyle anlatır. */
export const WHY = mAll<Record<"full" | "bot" | "slow" | "cut", Line>>({
  full: { text: "İstekler burada birikti ve taştı. Önüne yükü azaltan bir parça koy ya da burayı hızlandır.", mood: "worried" },
  bot: { text: "Botlar veritabanına kadar yürüdü. Süzgeç yolun üstünde değilse işe yaramaz.", mood: "worried", pose: "stop" },
  slow: { text: "İstekler yolda çok bekledi. Sıranın en uzun olduğu yere bak.", mood: "worried", pose: "coffee" },
  cut: { text: "Yol yarıda kesildi, istekler boşluğa düştü. Her kol veritabanına varmalı.", mood: "worried", pose: "shrug" },
});
export const WON: Line = mAll({ text: "Yazar mutlu, blog ayakta. Parçalar aynıydı; farkı dizdiğin sıra yarattı.", mood: "happy" as const });

export const WAVES: readonly LiveWave[] = mAll<readonly LiveWave[]>([
  {
    requests: "rrrrwrrrrrrwrrrrrrrwrrrr", gap: 0.62, unlocks: ["server", "db"], reward: 10,
    intro: [
      { text: "Bir yazar aradı: bloguna okur gelecek, ayakta kalsın istiyor. Tahta boş, yolu sen kuracaksın.", mood: "happy", pose: "wave" },
      { text: "Sunucu cevaplar, veritabanı saklar. İstekler, bağladığın sırayla yürür.", mood: "idea" },
    ],
  },
  {
    requests: "rrrrrwrrrw".repeat(5), gap: 0.36, unlocks: ["cache"], cold: 4, reward: 10,
    intro: [{ text: "Önbellek geldi. Aynı yazıyı tekrar tekrar sormayı keser. Nereye koyduğun fark eder.", mood: "idea", pose: "think" }],
  },
  {
    requests: "rrrrwrrrrrrrwrr".repeat(6), gap: 0.2, unlocks: ["balancer"], reward: 15,
    intro: [{ text: "Bir yazı patladı. Dengeleyici yolu ikiye ayırır, ama arkasında paylaşacak sunucu ister.", mood: "worried" }],
  },
  {
    requests: "rrbrwbrrbrrbrbw".repeat(8), gap: 0.155, unlocks: ["filter"], reward: 0,
    intro: [{ text: "Üçgenler bot. Cevap beklemezler ama sıra kaplarlar. Süzgeç onları durdurur; nerede durdurduğu sana kalmış.", mood: "worried", pose: "stop" }],
  },
]);
