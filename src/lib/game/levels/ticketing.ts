import { mAll } from "@/i18n/core";
import { data } from "./data/ticketing";
import type { LevelDef } from "./types";

/** Konser Bileti Satışı. Belge: docs/arena/levels/10-ticketing.md · İngilizcesi: src/i18n/en/levels/ticketing.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "ticketing",
  data,
  title: "Konser Bileti Satışı##bölüm",
  blurb: "İki kişi, tek koltuk, aynı saniye.",
  focus: "Çifte satışı önleme, koltuk kilidi ve bekleme odası",
  waves: ["Ön kayıt", "Karaborsa botları", "Aceleci parmaklar", "Bir sunucu bayıldı", "Kapılar açıldı"],

  dial: {
    on: "idem-store",
    title: "Çifte satışa karşı koruma",
    initial: "none",
    options: [
      { id: "none", label: "Yok: önce bak, sonra yaz", effect: "İki alıcı aynı anda bakar, koltuk ikisine de boş görünür, ikisi de satın alır." },
      { id: "optimistic", label: "İyimser kilit (sürüm numarası)", effect: "Çakışma azken ucuz ve yeterli. Satış günü üç denemeden ikisi boşa gider ve baştan başlar: yazmalar üç katına çıkar." },
      { id: "unique", label: "Veritabanında benzersizlik kuralı", effect: "İkinci alıcı net bir “satıldı” yanıtı alır. Yazmalar %10 artar." },
    ],
  },

  rules: [
    { damage: "duplicate", hint: "Cassandra koltuğu, siparişi ve ödemeyi tek işlemde yazamaz: sunuculara bağlı bir PostgreSQL ya da MySQL gerek.", why: "Koltuk, sipariş ve ödeme ayrı ayrı yazıldı. Arada kalan bir an yetti: 14B iki kişiye satıldı." },
    { damage: "duplicate", hint: "Aynı satın alma iki kez gelecek: ikincisini tanımak için sunuculara bağlı bir Idempotency deposu gerek.", why: "Beş alıcıdan biri iki kez bastı, iki istek de işlendi. Aynı kişi aynı koltuğu iki kez ödedi." },
    { damage: "duplicate", hint: "Çifte satışa karşı koruma yok: iki alıcı aynı koltuğu alabilir. Ayarı Idempotency deposunda değiştir.", why: "İki alıcı aynı anda baktı, koltuk ikisine de boş göründü. İkisi de ödedi, ikisi de haklı." },
    { damage: "down", hint: "Kapı açılınca alıcıları sıraya alacak bir bekleme odası gerek; istekler sunuculara onun içinden geçerek gitmeli.", why: "Kapı açıldı, herkes aynı anda içeri girdi. Sıra yoktu, satış da olmadı." },
    { damage: "duplicate", hint: "Çifte satışa karşı koruma yok: iki alıcı aynı koltuğu alabilir. Ayarı Idempotency deposunda değiştir.", why: "Kapı açılınca aynı koltuğa onlarca kişi birden baktı, hepsine boş göründü. Birden çok kişi ödedi." },
  ],

  // Çizimdeki yol: HAProxy botları süzer, bekleme odası alıcıları sıraya alır, sunucular onun arkasında durur.
  wires: [["haproxy", "waiting-room"], ["waiting-room", "node"], ["waiting-room", "go"]],

  cards: [
    {
      id: "fan-list", category: "Ağ", icon: "✓",
      title: "Onaylı hayran listesi",
      benefit: "Botların yarısı daha kapıya varmadan elenir.",
      tradeoff: "Yalnız botların geldiği dalgada işe yarar.",
      prerequisite: "Gerekmez",
    },
    {
      id: "seat-map", category: "Önbellek", icon: "▦", needs: ["redis"],
      title: "Koltuk haritası kopyası",
      benefit: "Koltuk haritası iki saniye eski olabilir: Redis isabeti 15 puan artar.",
      tradeoff: "Haritada boş görünen koltuk, tıklayınca dolu çıkabilir.",
      prerequisite: "Tahtada Redis",
    },
  ],

  stars: { spent: 285, third: { text: "Hiçbir dalgada gecikme 250 ms'yi aşmasın", ok: (f) => f.history.every((h) => h.latencyMs <= 250) } },

  story: {
    intro: [
      { text: "Soru: bilet satışı saat onda. İlk dakikada saniyede 90 istek geliyor, yarısı bilet almak istiyor." },
      { text: "Bütçen $95. 5 dalga gelecek, sınır 450 ms." },
      { text: "Veritabanı saniyede 30 kadar satışı onaylayabilir. Kalan alıcılar ne olacak?", mood: "idea" },
    ],
    answers: [
      { text: "Önce satarım, sonra kontrol ederim", reply: "O zaman 14. sırayı üç kez satar, iki kez iade edersin." },
      { text: "Hepsi denesin", reply: "Hepsi birlikte başaramaz. Bir bakıma adil." },
      { text: "Sıraya alır, kaçıncı olduklarını gösteririm", reply: "Doğru. İnsanlar sırayı kabul eder, hata sayfasını etmez.", good: true },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "İki hayran aynı milisaniyede aynı koltuk için “satın al”a basıyor. Kararı kim verir?", mood: "idea" }],
        answers: [
          { text: "İlk yanıt veren sunucu", reply: "İki sunucu, iki kazanan, bir koltuk." },
          { text: "Önbellekteki kayıt", reply: "O, koltuğu hâlâ boş sanıyor olabilir." },
          { text: "Veritabanındaki bir benzersizlik kuralı", reply: "Evet. Kayıtlardan biri yazılır, öteki “satıldı” yanıtını alır.", good: true },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Alıcı koltuğu seçti, şimdi kredi kartını arıyor. Koltuk ne kadar süre onun?", mood: "idea" }],
        answers: [
          { text: "Birkaç dakika, sonra kilit kendiliğinden kalkar", reply: "Güzel. Temizlik gerekmez, işi süre bitince kendisi halleder.", good: true },
          { text: "Hiç ayırmam", reply: "O zaman kartın son rakamını yazarken koltuk gider." },
          { text: "Geri dönene kadar", reply: "Bazıları hiç dönmez. Koltuk konser gecesi boş kalır." },
        ],
      },
    ],
    won: { text: "Biletler bitti, site ayakta. Organizatörün sesi ilk kez sakin geliyor.", mood: "happy" },
    lost: { text: "Ya sıra kapıda dağıldı ya da aynı koltuk iki kez satıldı. Hangisi olduğuna bak, çaresi farklı.", mood: "worried" },
  },
});
