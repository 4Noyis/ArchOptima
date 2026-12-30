/** Anlatıcının metinleri: karşılama turu ve senaryo hikâyeleri. */
import { mAll } from "@/i18n/core";
import { LEVELS } from "./levels";

/** Ekrandaki alanlar; Game.tsx ve ScenarioSelect.tsx içinde data-tour olarak işaretli. */
export type TourTarget = "budget" | "waves" | "event" | "catalog" | "board" | "inspector" | "wavePanel" | "start";
/** Anlatıcının tavrı: çizimin hareketini ve yanındaki karalama işaretini belirler. */
export type Mood = "neutral" | "happy" | "worried" | "idea";
/** Mimar'ın duruşu: elleri ve yüzü. Çizimler components/game/poses.ts içinde. */
export type Pose = "present" | "wave" | "point" | "think" | "idea" | "stop" | "worried" | "shrug" | "cheer" | "coffee";
export type Line = { text: string; mood?: Mood; /** Yazılmazsa `poseOf` tavırdan ve hedeften seçer. */ pose?: Pose; target?: TourTarget };
/** Satırın duruşu: açıkça yazılan, yoksa tavra ve gösterilen alana uyan. */
export const poseOf = ({ pose, mood = "neutral", target }: Line): Pose =>
  pose ?? (mood === "worried" ? "worried" : mood === "idea" ? "idea" : target ? "point" : mood === "happy" ? "cheer" : "present");
/** Mülakat sorusunun cevap seçeneği ve Mimar'ın karşılığı. */
export type Answer = { text: string; reply: string; good?: boolean };
/** Üç cevaplı soru; son satır sorunun kendisidir. */
export type Quiz = { intro: readonly Line[]; answers: readonly Answer[] };
/** Dalga arası soru: `after` numaralı dalga geçilince, kart seçiminden önce sorulur. */
export type Checkpoint = Quiz & { after: number };
export type Story = /** Göreve girerken sorulan mülakat sorusu. */ Quiz & { checkpoints?: readonly Checkpoint[]; /** Senaryo kazanılınca. */ won: Line; /** Koşu bitince. */ lost: Line };
/** Dalga arası soruya ilk seferde doğru cevap verince kazanılan bütçe. */
export const CHECKPOINT_REWARD = 10;

export const NARRATOR_NAME: string = mAll("Mimar");

/** İlk girişte, öğretici tahtası arkada açıkken. */
export const WELCOME: readonly Line[] = mAll<readonly Line[]>([
  { text: "Selam, ben Mimar. Yıllardır sistem çizerim, elimdeki şu çizimi de hâlâ bitiremedim.", mood: "happy", pose: "wave" },
  { text: "Oyun basit: bütçene sığan bir sistem kur, üstüne gelen trafik dalgalarından sağ çık." },
  { text: "Burası katalog. Üstünde durunca ne işe yaradığı görünür; almak için sürükle ya da tıkla.", target: "catalog" },
  { text: "Parçalar tahtaya gelir. Bağlamak için sağ kenardaki ● noktasını tutup hedefe sürükle.", mood: "idea", target: "board" },
  { text: "Tahtadaki bir parçaya tıklarsan yükü, bağlantıları ve satma düğmesi yanda açılır." },
  { text: "Bu da cüzdanın. Her dalgayı geçtikçe biraz dolar, ama cömert olduğunu kimse söylemedi.", pose: "shrug", target: "budget" },
  { text: "Her dalganın bir konusu var: bot, arıza, soğuk önbellek… Önceden haber veriyoruz, sonra şaşırma.", mood: "worried", pose: "stop", target: "event" },
  { text: "Bu çubuk gelen isteği, gecikmeyi ve düşenleri tahmin eder. Yeşilse hazırsın.", mood: "idea", target: "wavePanel" },
  { text: "Hazır olunca dalgayı buradan başlatırsın. Tur bu kadar, gerisi yaparak öğrenilir.", mood: "happy", target: "start" },
]);

const FALLBACK: Story = mAll<Story>({ intro: [{ text: "Yeni bir görev var." }], answers: [], won: { text: "Güzel iş!", mood: "happy" }, lost: { text: "Olur böyle şeyler.", mood: "worried" } });
export const STORIES: Record<string, Story> = mAll<Record<string, Story>>({
  tutorial: {
    intro: [
      { text: "Mülakat sorusu, ısınma turu: küçük bir siteye saniyede 34 istek gelecek." },
      { text: "Elinde $100 var, 2 dalga gelecek ve cevap 600 ms'nin altında dönmeli." },
      { text: "Bir Python sunucu saniyede 20 istek taşıyor. Ne yaparsın?", mood: "idea" },
    ],
    answers: [
      { text: "Tek Python sunucu yeter", reply: "Yetmez: 34 gelir, 20 işlenir, kalanı düşer." },
      { text: "İki sunucu, önüne yük dengeleyici", reply: "Doğru. Yük ikiye bölünür, ikisi birlikte 40 taşır. Hadi kuralım.", good: true },
      { text: "Daha büyük veritabanı", reply: "Veritabanı büyür ama istekler hâlâ kapıdaki tek sunucuda bekler." },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Diyelim sıradaki dalganın tahmini kırmızı. Önce nereye bakarsın?", mood: "idea" }],
        answers: [
          { text: "En dolu parçaya", reply: "Evet. Kaç isteğin geçeceğine en dolu parça karar verir.", good: true },
          { text: "En son aldığım parçaya", reply: "Onun bir derdi olmayabilir. Hafızana değil, sayılara güven." },
          { text: "En ucuz parçaya", reply: "Fiyat, yükü göstermez. Doluluk çubuklarına bak." },
        ],
      },
    ],
    won: { text: "İlk sistemin ayakta. Çizimi müşteriye geri gönderiyorum, üstüne bir tik attım.", mood: "happy" },
    lost: { text: "İlk denemede devrilmek serbest. Kırmızı yazıları oku, bağlantıları uçtan uca izle.", mood: "worried" },
  },
  blog: {
    intro: [
      { text: "Soru: bir blog keşfedildi, saniyede 41 istek gelecek. Onda dokuzu okuma." },
      { text: "Bütçe $100, 4 dalga, hedef 600 ms'nin altı." },
      { text: "Herkes aynı birkaç yazıyı açıyor. Veritabanını nasıl rahatlatırsın?", mood: "idea" },
    ],
    answers: [
      { text: "Yalnızca sunucu eklerim", reply: "Sunucular çoğalır ama hepsi aynı veritabanına sorar. Kuyruk yer değiştirir." },
      { text: "Araya Kafka koyarım", reply: "Kafka yazmaları sıraya alır. Buradaki yük okuma, ona dokunmaz." },
      { text: "Sık okunanı önbelleğe alırım", reply: "Evet. Okumaların çoğu veritabanına hiç inmez. Az para, çok rahatlık.", good: true },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Yazar bir yazım hatasını düzeltti ama okurlar hâlâ eski yazıyı görüyor. Kaydederken ne ters gitti?", mood: "idea" }],
        answers: [
          { text: "Sunucu sayısı azdı", reply: "On sunucu da aynı eski kopyayı gösterirdi." },
          { text: "Veritabanı yavaştı", reply: "Hızlıydı. Eski yazı önbellekten geldi." },
          { text: "Önbellekteki kopya silinmedi", reply: "Doğru. Önce veritabanına kaydet, sonra önbellekteki kopyayı sil.", good: true },
        ],
      },
    ],
    won: { text: "Yazar mutlu, yorumlar açık. Yorumları okumamasını ben ayrıca tavsiye ettim.", mood: "happy" },
    lost: { text: "Blog sustu, ama yazılar duruyor. Darboğaz hangi parçada, ona bak ve tekrar dene.", mood: "worried" },
  },
  pastebin: {
    intro: [
      { text: "Soru: metin paylaşım sitesi, saniyede 65 istek. Üçte biri yeni kayıt." },
      { text: "Bütçe $110, 5 dalga, 500 ms'nin altında kalacaksın." },
      { text: "SQLite saniyede 36 okuma, 24 yazma kaldırıyor. Planın ne?", mood: "idea" },
    ],
    answers: [
      { text: "Redis eklerim, biter", reply: "Okumaları azaltır, yazmalar yine veritabanına gider. Yarım çözüm." },
      { text: "SQLite ile devam ederim", reply: "İlk dalgalarda idare eder. Sonra okuma ve yazma birlikte onu boğar." },
      { text: "Yazmada güçlü veritabanına geçerim", reply: "Güzel. Önce yazmaya yer aç, okumayı sonra önbellekle hafifletirsin.", good: true },
    ],
    won: { text: "Yapıştırmalar yerli yerinde. Sızan log dosyasını kimin paylaştığını sormuyorum.", mood: "happy" },
    lost: { text: "Bir yerde sıra uzadı. Tahmin panelinde veritabanının okuma ve yazma yükünü karşılaştır.", mood: "worried" },
  },
  "weather-api": {
    intro: [
      { text: "Soru: fırtına günü hava durumu servisine saniyede 100 istek geliyor. Neredeyse hepsi okuma." },
      { text: "Bütçe $150, 5 dalga, sınır 400 ms." },
      { text: "Binlerce kişi aynı şehri soruyor. Cevabı nereden verirsin?", mood: "idea" },
    ],
    answers: [
      { text: "Her seferinde veritabanından", reply: "Aynı cevabı bin kez hesaplarsın. Veritabanı da fırtınaya yakalanır." },
      { text: "CDN ve önbellekten", reply: "Tam isabet. CDN okumaları kapıda karşılar, kalanın çoğunu önbellek alır.", good: true },
      { text: "Dört Python sunucudan", reply: "Dördü birlikte 80 taşır, 100'e yetmez. Veritabanı da hâlâ tek başına." },
    ],
    won: { text: "Kasırga bile geçti, servis ayakta. Ben yine de şemsiye almayacağım.", mood: "happy" },
    lost: { text: "Servis fırtınaya yakalandı. Kaç okumanın veritabanına kadar indiğine bak; çoğu inmemeli.", mood: "worried" },
  },
  "url-shortener": {
    intro: [
      { text: "Soru: kısa link servisi viral oldu, saniyede 110 istek gelecek. Bir sunucu da yolda çökecek." },
      { text: "Bütçe $100, 5 dalga, 500 ms'nin altı." },
      { text: "Bir Node.js sunucu 30 taşıyor. Nasıl büyürsün?", mood: "idea" },
    ],
    answers: [
      { text: "En büyük tek sunucuyu alırım", reply: "Java bile 65 taşır. O da çökünce geriye hiçbir şey kalmaz." },
      { text: "Yük dengeleyici arkasında birkaç sunucu", reply: "Evet. Biri düşünce diğerleri devam eder; yetmeyince bir tane daha eklersin.", good: true },
      { text: "Veritabanını iki katına çıkarırım", reply: "İstekler oraya varmadan sunucuda takılır. Önce girişi genişlet." },
    ],
    won: { text: "Link viral oldu, sistem gözünü kırpmadı. Pazarlamacı bunu kendi başarısı sayacak.", mood: "happy" },
    lost: { text: "Linkler bir süre boşluğa gitti. Hangi dalgada, hangi konuda düştüğüne bak; cevap orada.", mood: "worried" },
  },
  chat: {
    intro: [
      { text: "Soru: sohbet uygulaması, saniyede 80 istek. On isteğin dördü yeni mesaj." },
      { text: "Bütçe $130, 5 dalga ve sıkı bir sınır: 280 ms.", mood: "worried" },
      { text: "Mesajlar gecikmesin istiyoruz. İlk kararın ne olur?", mood: "idea" },
    ],
    answers: [
      { text: "Sunucuları tam dolduracak kadar alırım", reply: "Tam dolu sunucuda kuyruk uzar. İstek düşmese de süre aşılır." },
      { text: "Redis her şeyi hızlandırır", reply: "Okumaları evet, ama mesajların kendisi yazma. Onlara faydası yok." },
      { text: "Sunucularda boş pay, yazmalar kuyruğa", reply: "İyi düşündün. Boş pay süreyi, kuyruk da veritabanını korur.", good: true },
    ],
    won: { text: "Bayram mesajları yerine ulaştı. Sabah gelen güllü görseller için kimse seni suçlayamaz.", mood: "happy" },
    lost: { text: "Mesajlar yolda kaldı. Gecikme mi aştı, istek mi düştü? Önce onu ayır, çare ona göre.", mood: "worried" },
  },
  ticketing: {
    intro: [
      { text: "Soru: konser biletleri açılıyor, zirvede saniyede 120 istek. Karaborsa botları da sırada." },
      { text: "Bütçe $120, 5 dalga, 450 ms'nin altı." },
      { text: "Ortalama trafik zirvenin çok altında. Neye göre kurarsın?", mood: "idea" },
    ],
    answers: [
      { text: "Ortalamaya göre", reply: "Ortalama güzel görünür, site satışın ilk saniyesinde çöker." },
      { text: "Zirveye göre, botları girişte süzerek", reply: "Aynen. HAProxy botların çoğunu keser, kalan yer gerçek alıcıya kalır.", good: true },
      { text: "Satış başlayınca bakarız", reply: "Dalga başlayınca tahtaya dokunamazsın. Önceden kurman gerek." },
    ],
    won: { text: "Biletler tükendi, site tükenmedi. Organizatörün sesi ilk kez düz geliyor.", mood: "happy" },
    lost: { text: "Sıra kapıda patladı. Tepe yükü ve darboğazı yan yana oku; bir dahaki satışa hazırlan.", mood: "worried" },
  },
  "photo-meta": {
    intro: [
      { text: "Soru: fotoğraf uygulaması; beğeni ve etiketler için saniyede 120 istek gelecek." },
      { text: "Bütçe $120, 5 dalga, 400 ms'nin altı." },
      { text: "Bir sürüm hatası sunuculardan birini kapatacak. Kaç sunucu kurarsın?", mood: "idea" },
    ],
    answers: [
      { text: "Tam yetecek kadar", reply: "Biri düşünce kalanlar yetmez. Hesap kâğıtta doğru, sahada eksik." },
      { text: "Yetecek kadar, artı bir yedek", reply: "Doğru cevap. Biri gidince kalanlar yükü taşımaya devam eder.", good: true },
      { text: "Tek ama güçlü bir Java", reply: "65 taşır, 120 gelir. Üstelik düşecek olan da o." },
    ],
    won: { text: "Albümler yerinde, kalpler sayılıyor. Kulüp başkanı beni beğendi; geri beğenmedim.", mood: "happy" },
    lost: { text: "Beğeniler havada kaldı. Arıza ya da duraklama vurduğunda yedek kapasiten var mıydı, ona bak.", mood: "worried" },
  },
  "news-feed": {
    intro: [
      { text: "Soru: son dakika haberi düştü, saniyede 130 istek. Tam o sırada önbellek de boşalabiliyor." },
      { text: "Bütçe $110, 5 dalga, 400 ms'nin altı." },
      { text: "Önbellek soğukken okumalar nereye gider, buna nasıl hazırlanırsın?", mood: "idea" },
    ],
    answers: [
      { text: "Önbellek var, veritabanı küçük kalsın", reply: "Önbellek boşalınca bütün okumalar o küçük veritabanına iner." },
      { text: "Önbelleği boş ver, sunucu eklerim", reply: "Sunucular dayanır, veritabanı dayanmaz. Darboğaz bir adım geriye kayar." },
      { text: "Önbellek, ama soğuk anı taşıyan veritabanıyla", reply: "İşte bu. Önbellek hız verir, veritabanındaki pay kötü anı atlatır.", good: true },
    ],
    won: { text: "Manşet patladı, sayfa patlamadı. Editör ünlem işaretlerini başka yere saklıyor.", mood: "happy" },
    lost: { text: "Haber eskidi, sayfa hâlâ dönüyordu. Olayın konusuna bak; bot mu, önbellek mi, yedek mi?", mood: "worried" },
  },
  leaderboard: {
    intro: [
      { text: "Soru: maç bitti, skor tablosuna saniyede 80 istek. Üçte biri yeni skor." },
      { text: "Bütçe $130, 6 dalga, sınır 250 ms.", mood: "worried" },
      { text: "Hem yazma hem hız istiyoruz. Parayı nereye koyarsın?", mood: "idea" },
    ],
    answers: [
      { text: "En ucuz sunuculardan çok sayıda", reply: "Python'ın taban gecikmesi yüksek. Sürenin bir kısmını baştan harcarsın." },
      { text: "Yazan veritabanı, dolmayan sunucular", reply: "Doğru denge. Doluluk düşük kaldıkça kuyruk oluşmaz, skor anında düşer.", good: true },
      { text: "Hepsini önbelleğe", reply: "Yeni skorlar yazmadır, önbellekten geçmez. Veritabanı yine beklemede." },
    ],
    won: { text: "Final maçı bitti, sıralama anında düştü. Kaybeden takım yine de sisteme laf edecek.", mood: "happy" },
    lost: { text: "Skor tablosu geride kaldı. Gecikmeyi en çok hangi parça büyütüyor, doluluk oranlarından bul.", mood: "worried" },
  },
  "flash-sale": {
    intro: [
      { text: "Soru: flaş indirimde saniyede 190 istek bekleniyor. İlk dalga ise bunun onda birinden az." },
      { text: "Bütçe $120, 6 dalga, 400 ms'nin altı." },
      { text: "Paran hepsine birden yetmiyor. Nasıl harcarsın?", mood: "idea" },
    ],
    answers: [
      { text: "Hepsini ilk dalgada", reply: "İlk dalga rahat geçer, beşincide elinde ne para kalır ne plan." },
      { text: "Önce küçük, darboğaz çıktıkça büyüyerek", reply: "Doğru. Her dalga bütçe kazandırır; onu sıradaki darboğaza yatır.", good: true },
      { text: "Yalnızca CDN'e", reply: "CDN okumaların bir kısmını alır. Sepet ve sipariş yine içeri girer." },
    ],
    won: { text: "Raflar boşaldı, sunucular yerinde. Mağaza sahibi şimdiden gelecek ayı soruyor, cevap vermiyorum.", mood: "happy" },
    lost: { text: "Sepet yarıda kaldı. Hangi dalgada tıkandığına bak; belki bütçeyi erken ya da yanlış yere harcadın.", mood: "worried" },
  },
  autocomplete: {
    intro: [
      { text: "Soru: arama kutusu her tuşta istek atıyor, zirvede saniyede 190 istek." },
      { text: "Bütçe $130, 6 dalga ve oyundaki en sıkı sınır: 200 ms.", mood: "worried" },
      { text: "Kullanıcı yazmayı bitirmeden cevap gelmeli. Nasıl kurarsın?", mood: "idea" },
    ],
    answers: [
      { text: "Go sunucular, önlerinde önbellek katmanı", reply: "Evet. Go'nun tabanı düşük; CDN ve önbellek de yükü azaltıp kuyruğu kısaltır.", good: true },
      { text: "Çok sayıda Python sunucu", reply: "Her biri 20 taşır ve tabanı 60 milisaniye. Bu yarış için ağır kalır." },
      { text: "Sunucuları dolu çalıştırırım, ucuza gelir", reply: "Dolulukla birlikte kuyruk da büyür. Süreyi bekleyen istekler yer." },
    ],
    won: { text: "Öneriler parmaktan hızlı geliyor. Ben hâlâ “mi” yazınca “mimar maaşı” çıkmasına bakıyorum.", mood: "happy" },
    lost: { text: "Öneri geç kaldı, kullanıcı yazıp geçti. Toplam gecikmede taban mı ağır, kuyruk mu? Ona bak.", mood: "worried" },
  },
  ledger: {
    intro: [
      { text: "Soru: ödeme defterine saniyede 85 istek geliyor. Neredeyse yarısı para hareketi, yani yazma." },
      { text: "Bütçe $110, 6 dalga, 300 ms'nin altı.", mood: "worried" },
      { text: "Bakiyeler önbelleğe zor giriyor. Yazma yükünü ne taşır?", mood: "idea" },
    ],
    answers: [
      { text: "Okuma replikaları", reply: "Replika yalnız okur. Bütün yazmalar yine tek ana veritabanına gider." },
      { text: "Redis", reply: "Burada okumaların yalnız %40'ı isabet eder, yazmaların hiçbiri." },
      { text: "Yazmada güçlü veritabanı, üstüne kartlar", reply: "Doğru yer. Veritabanı kartları bu senaryoda sunucudan değerli olabilir.", good: true },
    ],
    won: { text: "Hesap kuruşu kuruşuna tuttu. Muhasebeci gülümsedi sanırım; yandan bakınca öyleydi.", mood: "happy" },
    lost: { text: "Defter yetişemedi. Veritabanı doluluğuna bak: yazmalar mı boğdu, yedek anı mı?", mood: "worried" },
  },
  telemetry: {
    intro: [
      { text: "Soru: cihazlar saniyede 60 istek yolluyor, onda sekizi yazma." },
      { text: "Bütçe $120, 6 dalga, 500 ms'nin altı." },
      { text: "Veritabanı tek tek yazmaktan yoruluyor. Ne eklersin?", mood: "idea" },
    ],
    answers: [
      { text: "Redis", reply: "Redis okumaya yarar, burada okuma çok az. Para boşa gider." },
      { text: "Araya bir yazma kuyruğu", reply: "Evet. Kafka olayları biriktirip toplu yazar, yazma yükü yarıya iner.", good: true },
      { text: "Bir okuma replikası", reply: "Panolar rahatlar, asıl yük olan yazmalar aynı kalır." },
    ],
    won: { text: "Her olay kayda geçti. Panolar yeşil; kimse bakmayacak ama yeşil olduklarını bileceğiz.", mood: "happy" },
    lost: { text: "Olaylar yolda kayboldu. Veritabanına saniyede kaç yazma vardığına bak; asıl yük orada.", mood: "worried" },
  },
  "global-launch": {
    intro: [
      { text: "Final sorusu: aynı gün her kıtada lansman, zirvede saniyede 240 istek." },
      { text: "Bütçe $150, 7 dalga, sınır 280 ms. Bu kez ben bile doğrulup oturdum.", mood: "worried" },
      { text: "Bot, arıza, soğuk önbellek; hepsi gelecek. Stratejin ne?", mood: "idea" },
    ],
    answers: [
      { text: "En zayıf katmanı bulup yalnız onu büyütürüm", reply: "Bir dalga idare eder. Sonraki olay başka bir katmana vurur." },
      { text: "Her şeyi ilk gün alırım", reply: "Bütçe yetmez. Hangi olay ne zaman geliyor, ona göre sırala." },
      { text: "CDN, önbellek ve yedekli sunucular, sırayla", reply: "Tamam, hazırsın. Her dalganın konusuna bak ve önlemi bir dalga önce kur.", good: true },
    ],
    won: { text: "Lansman bitti, sistem ayakta. Sana öğretecek pek bir şeyim kalmadı; biraz uyuyacağım.", mood: "happy" },
    lost: { text: "Dünya biraz bekleyecek. Seni düşüren dalganın konusuna bak ve o önlemi daha erken kur.", mood: "worried" },
  },
});
export const storyOf = (scenarioId: string): Story => LEVELS[scenarioId]?.story ?? STORIES[scenarioId] ?? FALLBACK;
/** Bu dalga (0 tabanlı) geçilince sorulacak soru. */
export const checkpointAfter = (scenarioId: string, waveIndex: number): Checkpoint | undefined => storyOf(scenarioId).checkpoints?.find((c) => c.after === waveIndex + 1);

/* Ortak sahneleme: giriş, dalga arası ve kapanış soruları aynı kurala uyar. Satırda yazan duruş önce gelir. */
/** Sorunun satırları: sıkı sınırda uyarır, soruyu sorarken düşünür. */
export const askLines = ({ intro, answers }: Quiz): readonly Line[] =>
  intro.map((l, i) => ({ ...l, pose: l.pose ?? (answers.length && i === intro.length - 1 ? "think" : l.mood === "worried" ? "stop" : undefined) }));
/** Cevabın karşılığı. */
export const replyLine = ({ reply, good }: Answer): Line => (good ? { text: reply, mood: "happy", pose: "cheer" } : { text: reply, mood: "worried", pose: "shrug" });
/** Koşu bitince: kaybeden bölümde omuz silker. */
export const endLine = (scenarioId: string, won: boolean): Line => {
  const story = storyOf(scenarioId);
  return won ? story.won : { ...story.lost, pose: story.lost.pose ?? "shrug" };
};
