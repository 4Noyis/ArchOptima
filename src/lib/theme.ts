/** Kesim matı (docs/tema.md). CSS karşılıkları: src/app/globals.css → @theme. */
export const mat = {
  mat: "#1d5a5e",
  deep: "#154649",
  line: "#3f7d80",
  text: "#f3f8f7",
  textMuted: "#cfe1de",
  foam: "#fdfdfb",
  foam2: "#edf2f0",
  foamEdge: "#aeb9b7",
  ink: "#12302f",
  inkMuted: "#4c6462",
  petrol: "#17666b",
  cutter: "#f4c430",
  cutterEdge: "#b98f12",
} as const;

/**
 * Tasarım masasındaki parçalara yapıştırılan renkli fon kartonu. Renk bileşenin ailesini söyler, türünü üstündeki
 * işaret (KindMark) söyler. Arenadaki aynı işi yapan parçayla aynı renktir: oyuncu veritabanını burada da tanır.
 * Hepsi beyaz kartonla en az 4,5 karşıtlık verir.
 */
export const cardstock = {
  /** İstemci, dış servis ve denetim: gri karton. */
  plain: "#5a6967",
  edge: "#3f6e8f",
  entry: "#17666b",
  app: "#23757a",
  worker: "#87602f",
  cache: "#1d73a0",
  db: "#4059a0",
  store: "#9a4570",
  queue: "#6c55a8",
} as const;

/** Karton şeridin üstündeki bağlantı çizgisi; arenadaki trafik renkleri. Desen ve kalınlık da türe göre değişir (edgeMeta). */
export const thread = {
  sync: "#12302f",
  data: "#b03d70",
  async: "#4a2688",
  replication: "#3c55c0",
  manage: "#6b5030",
} as const;

/** Eski renkler. Yalnız oyunun bileşen tablosu (src/lib/game/components.ts) kullanıyor; o geçince silinecek. */
export const palette = {
  clay: "#c0623f",
  clayDeep: "#9c4a2d",
  ochre: "#b9832b",
  sage: "#5f7f52",
  lilac: "#7f6a9a",
  slate: "#4f7a8a",
  umber: "#8a7d70",
} as const;
