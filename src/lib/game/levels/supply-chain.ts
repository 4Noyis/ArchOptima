import { mAll } from "@/i18n/core";
import { data } from "./data/supply-chain";
import type { LevelDef } from "./types";

/** Güvenilir Boru Hattı. Belge: docs/arena/levels/21-supply-chain.md · İngilizcesi: src/i18n/en/levels/supply-chain.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "supply-chain",
  data,
  title: "Güvenilir Boru Hattı",
  blurb: "Saldırgan artık ön kapıyı zorlamıyor. Derleme hattında bekliyor.",
  focus: "Her saldırıya ayrı kapı, yabancı koda yalıtılmış derleme ve girişte bakılan imza",
  waves: ["Kodda bir anahtar", "Eski bir kütüphane", "Sorguya giren metin", "Yardımsever bir yabancı", "İmaj değişmiş", "Tatilden önce herkes yayında"],

  dial: {
    on: "secret-scan",
    title: "Tarayıcılar sorun bulunca",
    initial: "report",
    options: [
      { id: "report", label: "Yalnız raporla", effect: "Kimse beklemez, hiçbir şey de durmaz. Bulunan sorun yayına girer." },
      { id: "serious", label: "Ciddi bulguyu durdur", effect: "Tehlikeli olan durur, küçükler iş listesine yazılır." },
      { id: "all", label: "Her bulguyu durdur", effect: "Yanlış alarmlar da durdurur: değişikliklerin bir kısmı hattan yeniden geçer, bütün kapıların yükü %25 artar." },
    ],
  },

  rules: [
    { damage: "unsafe", hint: "Koddaki anahtarı durduran yok: İstemciler'in hemen arkasına bir Sır tarayıcı gerek.", why: "Kodun içindeki gerçek anahtar herkesin okuyabildiği yere girdi. Artık senin anahtarın sayılmaz." },
    { damage: "unsafe", hint: "Tarayıcılar yalnız rapor yazıyor, hiçbir şeyi durdurmuyor. Sır tarayıcıdaki ayarı değiştir.", why: "Rapor doğruydu, ayrıntılıydı ve okunmadı. Bulunan sorun yayına girdi." },
    { damage: "unsafe", hint: "Kütüphanelerden birinin bilinen bir açığı var: Sır tarayıcının arkasına bir Bağımlılık taraması (SCA) gerek.", why: "Açığı olan kütüphane yayına girdi. Açık, herkesin okuyabildiği bir listede duruyordu." },
    { damage: "unsafe", hint: "Açık, imajdaki sistem paketlerinde de olabilir: Bağımlılık taramasının (SCA) arkasına bir İmaj taraması gerek.", why: "İmajın içindeki sistem paketlerine kimse bakmadı. Eski bir paket imajla birlikte yayına girdi." },
    { damage: "unsafe", hint: "Kütüphane taraması kendi yazdığın koda bakmaz: Sır tarayıcının arkasına bir Statik kod analizi (SAST) gerek.", why: "Kendi kodundaki açığı okuyan olmadı. Biri arama kutusuna SQL yazdı, müşteri tablosu yanıt verdi." },
    { damage: "unsafe", hint: "Önceki kapılar yerinde kalmalı: Bağımlılık taraması (SCA) ve İmaj taraması bugün de çalışmalı.", why: "Önceki kapılardan biri çalışmıyordu. Dün durdurduğu sorun bugün geçti." },
    { damage: "unsafe", hint: "Bir yabancı derleme betiğini değiştiriyor: kod taramalarıyla İmaj taraması arasına bir Yalıtılmış derleme ortamı gerek.", why: "Yabancının betiği senin derleme makinende çalıştı. Kod temizdi, ama makinedeki anahtarlar artık onda." },
    { damage: "unsafe", hint: "Önceki kapılar yerinde kalmalı: Statik kod analizi (SAST), Bağımlılık taraması (SCA) ve İmaj taraması bugün de çalışmalı.", why: "Önceki kapılardan biri çalışmıyordu. Dün durdurduğu sorun bugün geçti." },
    { damage: "unsafe", hint: "Depodaki imaj değiştirildi ve girişte imzaya bakan yok: hattın sonuna bir Kabul politikası gerek.", why: "Kümeye senin derlemediğin bir imaj girdi. Girişte imzaya bakan yoktu." },
    { damage: "unsafe", hint: "Kabul politikası imzaya bakar, ama imza atan yok: ondan önce, İmaj taramasının arkasına bir İmzalayıcı gerek.", why: "Girişteki denetim bakacak bir imza bulamadı. Değiştirilmiş imaj ötekilerden ayırt edilemedi." },
    { damage: "unsafe", hint: "Önceki kapılar yerinde kalmalı: üç tarama ve Yalıtılmış derleme ortamı bugün de çalışmalı.", why: "Önceki kapılardan biri çalışmıyordu. Dün durdurduğu sorun bugün geçti." },
    { damage: "unsafe", hint: "Yoğun günde kapı atlanmaz: üç tarama, Yalıtılmış derleme ortamı, İmzalayıcı ve Kabul politikası çalışmalı.", why: "Acele yüzünden bir kapı atlandı. Saldırgan da tatil öncesini bekliyordu." },
  ],

  // Hattın sırası: önce kaynak kod, sonra derleme, sonra imaj, en sonda imza ve giriş. SCA derlemenin önünde ya da arkasında durabilir.
  worksWith: {
    "secret-scan": ["client"],
    sast: ["secret-scan", "sca"],
    sca: ["secret-scan", "sast", "isolated-runner"],
    "isolated-runner": ["secret-scan", "sast", "sca"],
    "image-scan": ["sast", "sca", "isolated-runner"],
    signer: ["sca", "isolated-runner", "image-scan"],
    admission: ["isolated-runner", "image-scan", "signer"],
    redis: ["sast", "sca", "image-scan"],
  },
  // Derlenen imaj yoluna devam etmeli; yoksa taranan imaj başka bir makineden gelmiştir.
  feeds: { "isolated-runner": ["sca", "image-scan"] },

  cards: [
    {
      id: "pinned-versions", category: "Kapasite", icon: "≡", needs: ["sca"],
      title: "Sabit sürümler",
      benefit: "Kütüphaneler yalnız incelenince değişir: Bağımlılık taramasının yükü %30 azalır.",
      tradeoff: "Öteki tarayıcıların işi azalmaz. Açığı kapatan yeni sürüm de kendiliğinden gelmez.",
      prerequisite: "Tahtada Bağımlılık taraması (SCA)",
    },
    {
      id: "trusted-base", category: "Kapasite", icon: "▤", needs: ["image-scan"],
      title: "Güvenilir temel imaj",
      benefit: "Bütün ekipler aynı küçük temel imajı kullanır: İmaj taramasının yükü yarıya iner.",
      tradeoff: "Kod ve kütüphane taramalarının işi azalmaz.",
      prerequisite: "Tahtada İmaj taraması",
    },
  ],

  stars: { spent: 265, third: { text: "Hiçbir dalgada bir değişiklik 400 ms'den uzun beklemesin", ok: (f) => f.history.every((h) => h.latencyMs <= 400) } },

  story: {
    intro: [
      { text: "Soru: son dalgada saniyede 50 istek gelecek. Her istek, kırk ekipten birinin kod değişikliği." },
      { text: "Bütçen $60. 6 dalga gelecek, sınır 490 ms. Buradaki 1 ms, gerçek hatta 1 saniye." },
      { text: "Hangi denetim başa gelir?", mood: "idea" },
    ],
    answers: [
      { text: "En uzun süren", reply: "O zaman her yazım hatası onu bekler." },
      { text: "Sızmış anahtarları bulan, hızlı olan", reply: "Evet. Çabuk biter, bulduğu da en acil sorundur.", good: true },
      { text: "Yayından sonra gelen", reply: "Ona denetim değil, “olay” denir." },
    ],
    checkpoints: [
      {
        after: 3,
        intro: [{ text: "Tanımadığın biri, derleme betiğini değiştiren bir öneri gönderdi. Bu öneri nerede çalışabilir?", mood: "idea" }],
        answers: [
          { text: "Hiçbir yerde, yabancıdan değişiklik almayız", reply: "Güvenli. Dışarıdan gelecek bütün düzeltmeleri de kaybedersin." },
          { text: "İçinde hiçbir sır olmayan, tek kullanımlık bir ortamda", reply: "Doğru. İstediğini yapabilir. Orada alacak bir şey yok.", good: true },
          { text: "Her zamanki makinede, testler yeşil olsun yeter", reply: "Testler yemyeşil olur, yayın anahtarın da yola çıkar." },
        ],
      },
      {
        after: 4,
        intro: [{ text: "Artık her imajı imzalayacaksın. Eksik olan ne?", mood: "idea" }],
        answers: [
          { text: "Girişte imzaya bakan biri", reply: "Evet. Geçerli imzası olmayanı küme içeri almaz.", good: true },
          { text: "İkinci bir imza", reply: "Aynı elden mi? Aynı şeyi iki kez kanıtlar." },
          { text: "İmajın üstüne daha güzel bir logo", reply: "Deponun en yakışıklı zararlı yazılımı olur." },
        ],
      },
    ],
    won: { text: "Yayına giren her şey, girmesi gerektiği için girdi. Yabancıya da kibarca “hayır, teşekkürler” dendi.", mood: "happy" },
    lost: { text: "Hat işini yapamadı. Sorunu hangi kapı durdurmalıydı?", mood: "worried" },
  },
});
