/* Yeni araçların metinleri. İngilizcesi: src/i18n/en/arena-tools.json. Kaynak: docs/arena/catalog.md */
import { mAll } from "@/i18n/core";
import type { ComponentSpec } from "../components";
import type { ToolKind } from "./numbers";

export type ToolText = Pick<ComponentSpec, "name" | "short" | "roleLabel" | "summary" | "stats">;

export const TOOL_TEXTS: Record<ToolKind, ToolText> = mAll<Record<ToolKind, ToolText>>({
  minio: {
    name: "MinIO nesne deposu", short: "MinIO", roleLabel: "Dosya saklama",
    summary: "Resim, video ve uzun metin gibi büyük dosyaları saklar; veritabanında yalnız dosyanın yolu kalır. Sorgu çalıştırmaz, veritabanının yerini tutmaz.",
    stats: "300 nesne/sn · +15 ms",
  },
  cleaner: {
    name: "Temizlik işi", short: "Temizlik", roleLabel: "Zamanlanmış iş",
    summary: "Süresi dolan kayıtları düzenli aralıklarla siler. Bu iş olmazsa eski kayıtlar birikir ve veritabanının yükü her dalga biraz daha artar.",
    stats: "süresi dolanı siler",
  },
  keepalived: {
    name: "keepalived", short: "keepalived", roleLabel: "Sanal IP",
    summary: "Girişteki iki kopyaya ortak bir adres verir; çalışan kopya çökerse adres diğerine geçer. İkinci bir kopya yoksa işe yaramaz.",
    stats: "adresi yedeğe taşır",
  },
  standby: {
    name: "Yedek veritabanı", short: "Yedek DB", roleLabel: "Arıza yedeği",
    summary: "Birincil veritabanını adım adım izler ve o çökünce yerine geçer. O ana kadar okuma almaz, kapasite de eklemez.",
    stats: "arızada devralır · okuma almaz",
  },
  ansible: {
    name: "Ansible", short: "Ansible", roleLabel: "Sunucu kurulumu",
    summary: "Bütün sunucuları aynı tarife göre kurar, elle yapılmış değişiklikleri geri alır. Yük taşımaz, sunucuları hızlandırmaz.",
    stats: "her sunucuda aynı kurulum",
  },
  kgs: {
    name: "Anahtar üretim servisi", short: "Anahtarlar", roleLabel: "Kısa kod üretici",
    summary: "Kısa kodları önceden üretip hazır tutar; yeni link kaydedilirken kodun boşta olup olmadığı veritabanına sorulmaz. Var olan bir link açılırken kullanılmaz.",
    stats: "200 anahtar/sn",
  },
  kong: {
    name: "Kong", short: "Kong", roleLabel: "API ağ geçidi",
    summary: "API'nin tek kapısı: kimliği denetler, isteği yönlendirir, her istemciye ayrı sınır koyar. Sınırın doğru işlemesi için sayaçlar ortak bir önbellekte durmalıdır.",
    stats: "220 istek/sn · +8 ms · istemci başına sınır",
  },
  etcd: {
    name: "etcd", short: "etcd", roleLabel: "Ayar deposu",
    summary: "Kuralları ve ayarları tutan küçük, tutarlı bir depo; bir kural değişince diğer parçalar bunu hemen görür. Kullanıcı verisi için uygun değildir.",
    stats: "kurallar çalışırken değişir",
  },
  rabbitmq: {
    name: "RabbitMQ", short: "RabbitMQ", roleLabel: "İş kuyruğu",
    summary: "İşleri sıraya koyar ve her mesajı tek bir işçiye verir. İşçi onaylayınca mesaj silinir, bir daha okunamaz.",
    stats: "200 mesaj/sn · mesaj başına tek işçi",
  },
  "worker-push": {
    name: "Push işçisi", short: "Push", roleLabel: "Arka plan işçisi",
    summary: "Kuyruktan iş alır ve telefon bildirimini APNs ya da FCM ile gönderir; kullanıcı onu beklemez. E-posta göndermez.",
    stats: "20 iş/sn",
  },
  "worker-mail": {
    name: "E-posta işçisi", short: "E-posta", roleLabel: "Arka plan işçisi",
    summary: "Kuyruktan iş alır ve e-postayı bir SMTP sağlayıcısına verir; sağlayıcı yavaşlarsa o da yavaşlar. Push bildirimi göndermez.",
    stats: "20 iş/sn",
  },
  dlq: {
    name: "Ölü mektup kuyruğu", short: "Ölü mektup", roleLabel: "Hatalı mesajlar",
    summary: "Üst üste hata veren mesajı kenara alır, işçiler sıradaki işe geçer. Mesajı düzeltmez; ona sonra birinin bakması gerekir.",
    stats: "hatalı mesajı kenara alır",
  },
  "idem-store": {
    name: "Idempotency deposu", short: "Idempotent", roleLabel: "Tekrar önleyici",
    summary: "Biten işlemlerin kimliğini hatırlar; aynı iş ikinci kez gelirse yeniden yapılmaz. Kaybolmuş bir işi geri getirmez.",
    stats: "500 anahtar/sn",
  },
  presigner: {
    name: "Yükleme izni servisi", short: "Yükleme", roleLabel: "Doğrudan yükleme",
    summary: "Kullanıcıya kısa süreli, yalnız yazmaya yarayan bir link verir; dosya sunuculara uğramadan depoya gider. Dosyanın içine bakmaz.",
    stats: "150 izin/sn",
  },
  thumbnailer: {
    name: "Küçük resim işçisi", short: "Küçültme", roleLabel: "Arka plan işçisi",
    summary: "Yüklenen resmin küçük kopyalarını arka planda hazırlar, kullanıcı beklemez. İşini kuyruktan alır; kuyruk yoksa boş durur.",
    stats: "12 resim/sn",
  },
  fanout: {
    name: "Yayma işçisi", short: "Yayma", roleLabel: "Arka plan işçisi",
    summary: "Yeni gönderinin kimliğini takipçilerin akışlarına tek tek kopyalar; akış açıldığında hazırdır. Takipçisi çok olan hesaplarda yetişemez.",
    stats: "60 teslim/sn",
  },
  neo4j: {
    name: "Neo4j", short: "Neo4j", roleLabel: "Graf veritabanı",
    summary: "Kimin kimi takip ettiğini tutar ve bu bağları hızla bulur. Gönderiler ve akışlar başka yerde durur.",
    stats: "80 sorgu/sn",
  },
  "waiting-room": {
    name: "Bekleme odası", short: "Bekleme", roleLabel: "Giriş sırası",
    summary: "Fazla gelen alıcıları hafif bir sayfada bekletir, satışın kaldırabileceği hızda içeri alır. Satışın kendisini hızlandırmaz.",
    stats: "alıcıları sabit hızda içeri alır",
  },
  "seat-hold": {
    name: "Koltuk kilidi (TTL)", short: "Koltuk", roleLabel: "Geçici rezervasyon",
    summary: "Seçilen koltuğu birkaç dakika ayırır; ödeme gelmezse koltuk kendiliğinden boşalır. Kesin satışı yine veritabanı yazar.",
    stats: "300 kilit/sn",
  },
  envoy: {
    name: "Envoy", short: "Envoy", roleLabel: "Yük dengeleyici",
    summary: "İstekleri sunuculara dağıtır ve uzun süre açık kalan bağlantıları da taşıyabilir. Botların yalnız yarısını keser.",
    stats: "300 istek/sn · +4 ms · bot −%50",
  },
  "ws-gateway": {
    name: "WebSocket ağ geçidi", short: "Ağ geçidi", roleLabel: "Bağlantı sunucusu",
    summary: "Her kullanıcıyla bir bağlantıyı açık tutar ve yeni mesajı oradan gönderir; telefon durmadan “yeni mesaj var mı?” diye sormaz. Başka bir geçide bağlı kullanıcıya ulaşamaz.",
    stats: "800 açık bağlantı",
  },
  nats: {
    name: "NATS", short: "NATS", roleLabel: "Pub/sub mesajlaşma",
    summary: "Bir mesajı o anda dinleyen herkese birden iletir. Mesajları saklamaz; bağlı olmayan kaçırır.",
    stats: "500 mesaj/sn",
  },
  snowflake: {
    name: "Kimlik üretici", short: "Kimlik", roleLabel: "Sıralı kimlikler",
    summary: "Zamana göre sıralanan kimlikler üretir ve bunun için ortak bir sayaca sormaz; mesajlar doğru sırada görünür. Mesajı kendisi taşımaz.",
    stats: "1000 kimlik/sn",
  },
  "geo-index": {
    name: "Konum indeksi (geohash / H3)", short: "Konumlar", roleLabel: "Bellek içi indeks",
    summary: "Haritayı hücrelere böler; “yakınımda” araması bütün tabloyu değil birkaç hücreyi okur. Kalıcı kayıtlar veritabanında durmaya devam eder.",
    stats: "250 işlem/sn",
  },
  collector: {
    name: "Metrik toplayıcı", short: "Toplayıcı", roleLabel: "Veri girişi",
    summary: "Gelen ölçüm ve olayları toplar, paketler hâlinde ileri gönderir; veri göndermeyi kesen kaynağı fark eder. Topladığı veriyi saklamaz.",
    stats: "100 kayıt/sn",
  },
  influxdb: {
    name: "InfluxDB", short: "InfluxDB", roleLabel: "Zaman serisi veritabanı",
    summary: "Zaman sırasıyla gelen ölçümleri çok hızlı yazar. Kayıt güncellemede ve silmede zayıftır.",
    stats: "30 okuma · 150 yazma /sn",
  },
  downsampler: {
    name: "Özetleme görevi", short: "Özetleme", roleLabel: "Zamanlanmış iş",
    summary: "Eski ölçümleri saatlik ortalamalara çevirir; grafikler haftaların ham verisini okumak zorunda kalmaz. Yeni ölçümlerin yazma yükünü azaltmaz.",
    stats: "sorguları küçük tutar",
  },
  alerting: {
    name: "Alarm motoru", short: "Alarm", roleLabel: "İzleme",
    summary: "Saklanan ölçümleri kurallara göre denetler; sorun görürse ya da veri kesilirse nöbetçiyi arar. Sorunu kendisi çözmez.",
    stats: "kuralları her dakika denetler",
  },
  zset: {
    name: "Redis sıralı küme", short: "Sıralama", roleLabel: "Bellek içi sıralama",
    summary: "Puanları bellekte hep sıralı tutar; bir oyuncunun sırası tablo taranmadan bulunur. Yalnız bellektedir: çökerse sıralama da gider.",
    stats: "150 işlem/sn",
  },
  "zset-replica": {
    name: "Sıralı küme yedeği", short: "Yedek küme", roleLabel: "Arıza yedeği",
    summary: "Sıralı kümenin güncel bir kopyasını tutar, küme çökünce yerine geçer. O ana kadar sorgu almaz, kapasite de eklemez.",
    stats: "arızada devralır",
  },
  "trie-cache": {
    name: "Öneri önbelleği (trie)", short: "Hazır öneri", roleLabel: "Önek ağacı",
    summary: "Yazılan her harf dizisi için en iyi önerileri hazır tutar; her tuş için tek bir sorgu yeter. Yeni kelimeleri kendiliğinden öğrenmez.",
    stats: "300 sorgu/sn",
  },
  "trie-builder": {
    name: "Öneri oluşturucu", short: "Oluşturucu", roleLabel: "Zamanlanmış iş",
    summary: "Yapılan aramaları arka planda sayar ve öneri listesini yeniler; yeni kelimeler böyle görünür. Kullanıcının isteğini yanıtlamaz.",
    stats: "öneri listesini yeniler",
  },
  mongodb: {
    name: "MongoDB", short: "MongoDB", roleLabel: "Belge veritabanı",
    summary: "Kayıtları JSON benzeri belgeler olarak saklar, önceden tablo tanımlamak gerekmez. İndeks belleğe sığmayınca yavaşlar.",
    stats: "45 okuma · 35 yazma /sn",
  },
  encoder: {
    name: "Video kodlayıcı", short: "Kodlayıcı", roleLabel: "Arka plan işçisi",
    summary: "Ham videoyu parçalara ayırır ve birkaç farklı çözünürlükte hazırlar. Yavaş bir iştir, bu yüzden işini kuyruktan alır.",
    stats: "3 video/sn",
  },
  "stream-origin": {
    name: "Yayın sunucusu", short: "Yayın", roleLabel: "Video kaynağı",
    summary: "Az izlenen videoları doğrudan depodan yayınlar, bunun için CDN ücreti ödenmez. Herkesin aynı anda izlediği bir videoya tek başına yetişemez.",
    stats: "80 yayın/sn",
  },
  "block-server": {
    name: "Blok sunucusu", short: "Bloklar", roleLabel: "Dosya bölme",
    summary: "Dosyayı bloklara böler, zaten kayıtlı olanları atlar, yalnız kalanları depoya yazar. Dosya adları ve sürümler veritabanında durur.",
    stats: "40 blok işlemi/sn",
  },
  "sync-notifier": {
    name: "Değişiklik bildirici", short: "Bildirici", roleLabel: "Uzun yoklama",
    summary: "Bir dosya değişince bekleyen cihazlara haber verir; cihazlar durmadan sormaz. Dosyanın kendisini göndermez.",
    stats: "1500 bekleyen cihaz",
  },
  frontier: {
    name: "URL sırası (frontier)", short: "URL sırası", roleLabel: "Tarama sırası",
    summary: "Taranacak adresleri önem sırasına koyar ve siteleri yormamak için her birine ayrı bir sıra tutar. Bir sayfanın daha önce okunup okunmadığını bilmez.",
    stats: "250 URL/sn",
  },
  fetcher: {
    name: "Sayfa indirici", short: "İndirici", roleLabel: "Arka plan işçisi",
    summary: "Sayfaları indirir ve sitelerin robots.txt kurallarına uyar. Yavaş siteleri ve DNS yanıtlarını beklerken vakit kaybeder.",
    stats: "15 sayfa/sn",
  },
  parser: {
    name: "Ayrıştırıcı", short: "Ayrıştırıcı", roleLabel: "Arka plan işçisi",
    summary: "İndirilen sayfadaki metni ve linkleri çıkarır; yeni linkler URL sırasına döner. Kendisi sayfa indirmez.",
    stats: "35 sayfa/sn",
  },
  "dns-cache": {
    name: "DNS önbelleği", short: "DNS", roleLabel: "Ad çözümleme",
    summary: "Bilinen sitelerin adreslerini hatırlar; indiriciler her sayfada DNS yanıtı beklemez. Sayfaların kendisini saklamaz.",
    stats: "DNS beklemesini kaldırır",
  },
  "seen-set": {
    name: "Görülenler kümesi", short: "Görülenler", roleLabel: "Bloom filtresi",
    summary: "“Bu adresi ya da içeriği daha önce gördük mü?” sorusunu çok az bellekle yanıtlar. Sayfanın kendisini saklamaz.",
    stats: "500 sorgu/sn",
  },
  elasticsearch: {
    name: "Elasticsearch", short: "Elastic", roleLabel: "Arama motoru",
    summary: "Metin içinde çok hızlı arar. Verisi başka bir depodan gelir; asıl kayıt yeri değildir, sık güncellemede zorlanır.",
    stats: "60 okuma · 90 yazma /sn",
  },
  "pod-router": {
    name: "Pod yönlendirici", short: "Yönlendirici", roleLabel: "Mağaza yönlendirme",
    summary: "İsteğin hangi mağazaya ait olduğuna bakar ve onu o mağazanın poduna gönderir; yoğun bir mağaza diğerlerini yavaşlatmaz. Botları süzmez.",
    stats: "250 istek/sn · +3 ms",
  },
  autoscaler: {
    name: "Otomatik ölçekleyici", short: "Ölçekleyici", roleLabel: "Kapasite ayarı",
    summary: "Yük artınca sunucu ekler, azalınca çıkarır; yeni sunucunun hazır olması biraz sürer. Veritabanını büyütmez.",
    stats: "sunucuları yüke göre ayarlar",
  },
  "stock-counter": {
    name: "Stok sayacı", short: "Stok", roleLabel: "Atomik sayaç",
    summary: "Her siparişte stoğu tek adımda bir azaltır ve sıfırın altına inmez; son ürün iki kez satılmaz. Siparişi kaydetmez.",
    stats: "400 azaltma/sn",
  },
  "order-worker": {
    name: "Sipariş işçisi", short: "Sipariş", roleLabel: "Arka plan işçisi",
    summary: "Kabul edilmiş siparişleri kuyruktan alır, veritabanına sabit bir hızda yazar. Kullanıcı onu beklemez; önünde bir kuyruk olmalı.",
    stats: "20 sipariş/sn",
  },
  rollouts: {
    name: "Argo Rollouts", short: "Rollouts", roleLabel: "Canary denetleyicisi",
    summary: "Yeni sürümü önce kullanıcıların küçük bir kısmına verir, payı adım adım artırır. Sürümün iyi olup olmadığını kendisi ölçmez.",
    stats: "trafiği yüzdeyle böler",
  },
  "canary-analysis": {
    name: "Canary analizi", short: "Analiz", roleLabel: "Sürüm karşılaştırma",
    summary: "Yeni sürümü eskisiyle aynı anda, aynı ölçümlerle karşılaştırır; sonuca göre yayar ya da geri alır. Trafiği kendisi bölmez.",
    stats: "yeni sürüm eskisiyle yan yana",
  },
  "feature-flags": {
    name: "Özellik bayrakları", short: "Bayraklar", roleLabel: "Aç/kapat anahtarı",
    summary: "Yeni kodu kapalı olarak yayına alır; özellik sonra açılır, sorun çıkarsa hemen kapatılır. Koddaki hatayı ya da açığı düzeltmez.",
    stats: "yeniden yayınlamadan kapatılır",
  },
  readiness: {
    name: "Hazırlık denetimi", short: "Hazırlık", roleLabel: "Sağlık kontrolü",
    summary: "Yeni açılan sunucuya, “hazırım” diyene kadar trafik göndermez. Sunucunun açılışını hızlandırmaz.",
    stats: "hazır olmayana trafik yok",
  },
  "green-env": {
    name: "Yeşil ortam (blue-green)", short: "Yeşil ortam", roleLabel: "İkinci tam ortam",
    summary: "Canlı ortamın tam bir kopyasıdır; trafik tek hamlede ona geçer, gerekirse aynı hızla döner. Yeni sürümü önce az kişiyle deneyemezsiniz.",
    stats: "canlı ortamın tam kopyası",
  },
  "secret-scan": {
    name: "Sır tarayıcı", short: "Sırlar", roleLabel: "Güvenlik kapısı",
    summary: "İçinde parola ya da anahtar olan değişikliği koda girmeden durdurur. Daha önce sızmış bir anahtarı geçersiz kılmaz.",
    stats: "60 değişiklik/sn · +20 ms",
  },
  sast: {
    name: "Statik kod analizi (SAST)", short: "SAST", roleLabel: "Güvenlik kapısı",
    summary: "Sizin yazdığınız kodu çalıştırmadan okur ve tehlikeli kalıpları arar. Kullandığınız kütüphanelere bakmaz.",
    stats: "25 değişiklik/sn · +90 ms",
  },
  sca: {
    name: "Bağımlılık taraması (SCA)", short: "SCA", roleLabel: "Güvenlik kapısı",
    summary: "Kullandığınız kütüphaneleri bilinen açıkların listesiyle karşılaştırır. Kendi kodunuzdaki hataları görmez.",
    stats: "40 değişiklik/sn · +40 ms",
  },
  "image-scan": {
    name: "İmaj taraması", short: "İmaj", roleLabel: "Güvenlik kapısı",
    summary: "Konteyner imajındaki sistem paketlerini ve ayarları denetler. İmaj sonradan değiştirilirse bunu fark etmez.",
    stats: "35 imaj/sn · +50 ms",
  },
  "isolated-runner": {
    name: "Yalıtılmış derleme ortamı", short: "Derleme", roleLabel: "Güvenlik kapısı",
    summary: "İncelenmemiş kodu, içinde hiçbir sır olmayan tek kullanımlık bir makinede derler. Kodun zararlı olup olmadığını söylemez.",
    stats: "40 derleme/sn · +60 ms",
  },
  signer: {
    name: "İmzalayıcı (cosign)", short: "İmzalayıcı", roleLabel: "Güvenlik kapısı",
    summary: "Derlenen paketi imzalar ve nerede derlendiğini kaydeder. İmza tek başına korumaz; dağıtımda onu denetleyen bir parça da gerekir.",
    stats: "100 paket/sn · +10 ms",
  },
  admission: {
    name: "Kabul politikası", short: "Kabul", roleLabel: "Güvenlik kapısı",
    summary: "Geçerli imzası olmayan hiçbir şeyi kümeye almaz. Kendisi imza atmaz; imzalayan bir parça da gerekir.",
    stats: "100 dağıtım/sn · +5 ms",
  },
  "psp-adapter": {
    name: "Ödeme bağlayıcısı", short: "Ödeme", roleLabel: "Sağlayıcı bağlantısı",
    summary: "Ödeme sağlayıcısıyla konuşan tek parçadır; sağlayıcı yanıt vermezse o da bekler. Defteri tutmak veritabanının işidir.",
    stats: "60 ödeme/sn",
  },
  breaker: {
    name: "Devre kesici", short: "Kesici", roleLabel: "Arıza koruması",
    summary: "Sürekli hata veren bir servise giden çağrıları keser, bir süre sonra birkaç denemeyle yoklar. Arızalı servisi onarmaz.",
    stats: "kapalı / açık / yarı açık",
  },
  recon: {
    name: "Mutabakat işi", short: "Mutabakat", roleLabel: "Zamanlanmış iş",
    summary: "Sağlayıcının raporunu kendi defterinizle karşılaştırır, farkları bulup düzeltir. Hatayı baştan önlemez, sonradan yakalar.",
    stats: "iki defteri karşılaştırır",
  },
  "outbox-relay": {
    name: "Outbox aktarıcı (CDC)", short: "Outbox", roleLabel: "Arka plan işçisi",
    summary: "Siparişle birlikte veritabanına yazılan olayları okuyup kuyruğa gönderir; kuyruk kapalıysa olay kaybolmaz. Veritabanının yazma yükünü artırır.",
    stats: "80 olay/sn",
  },
  saga: {
    name: "Saga orkestratörü", short: "Saga", roleLabel: "İş akışı takibi",
    summary: "Birkaç servisten geçen bir siparişi adım adım izler; bir adım başarısız olursa öncekileri geri aldırır. Adımların işini kendisi yapmaz.",
    stats: "100 akış/sn",
  },
  aggregator: {
    name: "Akış sayacı", short: "Sayaç", roleLabel: "Akış işleme",
    summary: "Olayları, gerçekleştikleri dakikaya göre sayar; veritabanına yalnız toplamlar yazılır. Ham olayları saklamaz.",
    stats: "120 olay/sn",
  },
  clickhouse: {
    name: "ClickHouse", short: "ClickHouse", roleLabel: "Sütun tabanlı veritabanı",
    summary: "Çok sayıda satırın toplamını hızla hesaplar ve yazmaları büyük paketler hâlinde almayı sever. Tek tek kayıt güncellemek için uygun değildir.",
    stats: "50 okuma · 200 yazma /sn",
  },
  recompute: {
    name: "Yeniden hesaplama işi", short: "Hesaplama", roleLabel: "Toplu iş",
    summary: "Ham olayları doğru formülle baştan sayar ve yanlış toplamların üzerine yazar. Ham olaylar saklanmadıysa yapabileceği bir şey yoktur.",
    stats: "ham veriden baştan sayar",
  },
  scylla: {
    name: "ScyllaDB düğümü", short: "ScyllaDB", roleLabel: "Dağıtık veritabanı",
    summary: "Bir halkanın tek düğümüdür: veri düğümlere dağıtılır ve kopyalanır, her yeni düğüm kapasite ekler. Üç kopya tutmak için en az üç düğüm gerekir.",
    stats: "35 okuma · 70 yazma /sn",
  },
  "data-service": {
    name: "Veri servisi", short: "Veri servisi##kısa", roleLabel: "İstek birleştirme",
    summary: "Aynı anda gelen aynı okumaları tek bir veritabanı sorgusunda birleştirir. Önbellek değildir: yanıtı saklamaz, farklı okumaları azaltmaz.",
    stats: "200 istek/sn",
  },
  facade: {
    name: "Strangler cephesi", short: "Cephe", roleLabel: "Yönlendirme katmanı",
    summary: "Eski ve yeni sistemin önünde durur, hangi özelliği hangisinin yanıtlayacağını seçer. Bütün trafik ondan geçer: çökerse iki sistem de ulaşılmaz olur.",
    stats: "250 istek/sn · +5 ms",
  },
  "module-svc": {
    name: "Ayrılmış servis", short: "Modül", roleLabel: "Uygulama sunucusu",
    summary: "Monolitten ayrılmış tek bir özelliği çalıştırır, örneğin ürün kataloğunu. Eski sistemin veri modelini anlamaz.",
    stats: "45 istek/sn · 35 ms taban",
  },
  "cdc-sync": {
    name: "Veri eşitleme (CDC)", short: "Eşitleme", roleLabel: "Arka plan işçisi",
    summary: "Eski veritabanındaki her değişikliği yenisine kopyalar; geçiş gününe kadar ikisi aynı kalır. Trafiği yeni sisteme taşımaz.",
    stats: "iki veritabanını eşit tutar",
  },
  acl: {
    name: "Çeviri katmanı", short: "Çeviri", roleLabel: "Model çevirisi",
    summary: "Eski ve yeni veri modeli arasında çeviri yapar; eski sistemde bir alan değişince yeni servis bozulmaz. Veriyi kopyalamaz.",
    stats: "eski ↔ yeni model",
  },
  "geo-dns": {
    name: "Coğrafi DNS", short: "Coğrafi DNS", roleLabel: "Bölge seçimi",
    summary: "Kullanıcıyı en yakın sağlam bölgeye gönderir, çöken bölgeyi atlar. Seçebileceği ikinci bir bölge yoksa işe yaramaz.",
    stats: "en yakın sağlam bölge",
  },
  "region-b": {
    name: "İkinci bölge", short: "B bölgesi", roleLabel: "Başka kıtada kopya",
    summary: "Sunucuların ve önbelleğin bir eşini başka bir kıtada çalıştırır; kullanıcıları oraya bir coğrafi DNS gönderir. Veritabanını kendiliğinden kopyalamaz.",
    stats: "yükü iki bölgeye böler",
  },
  "x-repl": {
    name: "Bölgeler arası replikasyon", short: "Replikasyon", roleLabel: "Bölgeler arası kopya",
    summary: "Veriyi sürekli diğer bölgeye kopyalar; okumalar paylaşılır ve bir bölge kapanınca veri diğerinde durur. Kopya biraz geriden gelir.",
    stats: "yazmaları diğer bölgeye taşır",
  },
});
