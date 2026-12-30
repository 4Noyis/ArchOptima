import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/ledger";
import type { LevelDef } from "./types";

/** İki defter o dalgada karşılaştırıldı mı? Bağlı olmayan parça yüklerde görünmez. */
const compared = (h: WaveResult) => Object.keys(h.loads).some((part) => part.startsWith("recon-"));

/** Ödeme Sistemi. Belge: docs/arena/levels/22-ledger.md · İngilizcesi: src/i18n/en/levels/ledger.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "ledger",
  data,
  title: "Ödeme Sistemi",
  blurb: "Para ne kaybolacak ne de ikiye katlanacak.",
  focus: "Aynı anahtarla yeniden deneme, devre kesici ve mutabakat",
  waves: ["İlk mağazalar", "Sağlayıcı susuyor", "Bir onay eksik", "A sağlayıcısı çöktü", "Maaş günü, üstüne disk arızası"],

  dial: {
    on: "psp-adapter",
    title: "Zaman aşımından sonra",
    initial: "nothing",
    options: [
      { id: "nothing", label: "Hiçbir şey yapma", effect: "Alıcı ne olduğunu bilmez, bir daha öder. İkinci ödemenin anahtarı başkadır: para iki kez çekilir." },
      { id: "new-key", label: "Yeni anahtarla yeniden dene", effect: "Sağlayıcı iki ayrı ödeme görür, ikisini de çeker." },
      { id: "same-key", label: "Aynı anahtarla yeniden dene", effect: "Sağlayıcı anahtarı tanır: ikinci bir ödeme açmaz, ilkinin sonucunu döner." },
    ],
  },

  rules: [
    { damage: "down", hint: "Para sağlayıcıdan geçer: sunucuya bağlı bir ödeme bağlayıcısı gerek.", why: "Alıcılar “öde”ye bastı, sağlayıcıya haber veren olmadı. Sepetler dolu, kasa boş." },
    { damage: "wrong", hint: "Her ödeme deftere iki satır yazar, ikisi tek işlemde yazılmalı: Cassandra'nın yerine PostgreSQL gerek.", why: "Bir hesaptan düşen satır yazıldı, ötekine ekleyen satır yazılmadı. Cassandra ikisini tek işlemde tutmaz, defter de tutmadı." },
    { damage: "duplicate", hint: "Yeniden denenen ödeme ilk anahtarını taşımalı: anahtarları saklayan, sunucuya bağlı bir Idempotency deposu gerek.", why: "Yanıtsız kalan ödeme bir daha gönderildi. İlk anahtar hiçbir yerde yazmıyordu, ikinci deneme yeni ödeme sayıldı." },
    { damage: "lost", hint: "Yanıtsız kalan ödeme sonra yeniden denenecek: sunucu ile ödeme bağlayıcısının arasına bir RabbitMQ gerek.", why: "Yeniden denenecek ödemeler sunucunun belleğinde bekliyordu. İstek bitti, onlar da unutuldu." },
    { damage: "duplicate", hint: "Yanıt gelmeyen ödeme aynı anahtarla sorulmalı, yoksa para iki kez çekilir. Ayarı ödeme bağlayıcısında değiştir.", why: "Yanıt gelmedi, aynı alışveriş için ikinci bir ödeme gitti. Anahtarı başkaydı, sağlayıcı ikisini de çekti." },
    { damage: "wrong", hint: "Bir onay yolda kaybolacak: ödeme bağlayıcısına ve PostgreSQL'e bağlı bir mutabakat işi gerek.", why: "Sağlayıcının raporunda bir ödeme fazla. İki defteri karşılaştıran olmadı, bir alıcı parasını hâlâ arıyor." },
    { damage: "down", hint: "A sağlayıcısı her çağrıya hata dönüyor: ödeme bağlayıcılarına bağlı bir devre kesici gerek.", why: "Bütün ödemeler çökmüş sağlayıcıyı aramayı sürdürdü. Her biri hatayı bekledi, hepsi birlikte bekledi." },
    { damage: "down", hint: "A sağlayıcısı çöktü, ödemeler B'ye gitmeli: RabbitMQ'ya bağlı ikinci bir ödeme bağlayıcısı gerek.", why: "Tek sağlayıcı vardı, o da çöktü. Alıcılar ödemeye hazırdı, ödeyecek yer yoktu." },
    { damage: "lost", hint: "Gönderilemeyen ödeme atılmaz, kenara alınır: RabbitMQ'ya bağlı bir ölü mektup kuyruğu gerek.", why: "Üst üste hata alan ödemeler kuyruktan silindi. Kimin ödeyemediğini artık kimse bilmiyor." },
    { damage: "lost", hint: "Ana veritabanının diski gidecek: PostgreSQL'e bağlı bir yedek veritabanı gerek.", why: "Disk gitti, defter de onunla gitti. Paralar sağlayıcıda, kimin olduğu yazmıyor." },
  ],

  // Mutabakat iki tarafı da okur: sağlayıcının raporunu ve defteri. Sunucuya istek göndermez.
  wires: [["recon", "psp-adapter"], ["recon", "postgres"]],
  worksWith: {
    go: ["client", "haproxy"],
    java: ["client", "haproxy"],
    "psp-adapter": ["go", "java", "rabbitmq"],
    rabbitmq: ["go", "java"],
    "idem-store": ["go", "java", "psp-adapter"],
    breaker: ["psp-adapter"],
    dlq: ["rabbitmq", "psp-adapter"],
    recon: ["psp-adapter"],
    standby: ["postgres"],
  },
  feeds: { rabbitmq: ["psp-adapter"], recon: ["postgres"] },

  cards: [
    {
      id: "second-eyes", category: "Veri", icon: "◎", needs: ["recon"],
      title: "İkinci göz",
      benefit: "Mutabakat her saat çalışır, alıcılar “param nerede” diye daha az sorar: okuma istekleri %20 azalır.",
      tradeoff: "Yazma istekleri azalmaz. Mutabakat işi bağlı değilse işe yaramaz.",
      prerequisite: "Tahtada mutabakat işi",
    },
    {
      id: "provider-discount", category: "Ekonomi", icon: "%", needs: ["psp-adapter"], grant: { budget: 20 },
      title: "Sağlayıcı indirimi",
      benefit: "İkinci sağlayıcı bağlantıda $20 indirim yapar: para hemen bütçene eklenir.",
      tradeoff: "Bir kez verilir, kapasite getirmez.",
      prerequisite: "Tahtada ödeme bağlayıcısı",
    },
  ],

  stars: { spent: 350, third: { text: "Defterler onay kaybolmadan önce de karşılaştırılsın (mutabakat işi 2. dalgadan beri çalışsın)", ok: (f) => f.history.slice(1).every(compared) } },

  story: {
    intro: [
      { text: "Soru: ödeme sistemi maaş gününde saniyede 53 istek bekliyor. Dörtte biri ödeme." },
      { text: "Bütçen $150. 5 dalga gelecek, sınır 300 ms." },
      { text: "Sağlayıcı yanıt vermiyor. Alıcı ödedi mi?", mood: "idea" },
    ],
    answers: [
      { text: "Ödedi, umalım", reply: "Defterde “umut” diye bir sütun yok." },
      { text: "Ödemedi, yeniden deneriz", reply: "Belki de ödedi. O zaman iki kez ödemiş olur ve sana yazar." },
      { text: "Bilmiyoruz, aynı anahtarla bir daha sorarız", reply: "Doğru. Aynı anahtar, aynı ödeme. Kaç kez sorarsan sor.", good: true },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Akşam oldu. Bizim defter 1.204 ödeme diyor, sağlayıcı 1.205. Şimdi ne olacak?", mood: "idea" }],
        answers: [
          { text: "Yuvarlarız", reply: "Deftere bir daha yaklaşmıyorsun." },
          { text: "Bekleriz, kendiliğinden düzelir", reply: "Kendiliğinden büyür. Sessizce." },
          { text: "Satır satır karşılaştırır, yeni bir kayıtla düzeltiriz", reply: "Evet. Eski satır değişmez. Yanına onu açıklayan bir satır yazılır.", good: true },
        ],
      },
      {
        after: 3,
        intro: [{ text: "A sağlayıcısı her çağrıya hata dönüyor. Sistemin ne yapsın?", mood: "idea" }],
        answers: [
          { text: "A'yı aramayı bırakıp B'ye geçsin, A'yı ara sıra yoklasın", reply: "Güzel. Bunun adı devre kesici: açık, yarı açık, kapalı.", good: true },
          { text: "Bütün ödemeleri durdursun", reply: "Rakiplerin de bunu umuyor." },
          { text: "Daha sık arasın", reply: "Çökmüştü. Şimdi hem çökmüş hem meşgul." },
        ],
      },
    ],
    won: { text: "Defter kuruşu kuruşuna tutuyor. Muhasebeci gülümsedi. Kaydı bende.", mood: "happy" },
    lost: { text: "Bir kuruş eksik. Hep bir kuruşla başlar. Tek bir ödemeyi tıklamadan deftere kadar izle.", mood: "worried" },
  },
});
