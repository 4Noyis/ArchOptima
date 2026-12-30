/* Bölümlere özel olayların metinleri. İngilizcesi: src/i18n/en/arena-tools.json. Kaynak: docs/arena/catalog.md#events */
import { mAll } from "@/i18n/core";
import type { GameEvent } from "../events";

export type LevelEventId =
  | "aggregatorCrash"
  | "alertStorm"
  | "badBuild"
  | "badFormula"
  | "bigFile"
  | "bigNewsletter"
  | "bigUploads"
  | "brokerDown"
  | "calm"
  | "cardinality"
  | "celebrity"
  | "configDrift"
  | "conflictEdit"
  | "counterOutage"
  | "crawlTrap"
  | "dataDrift"
  | "dbFailover"
  | "dnsSlow"
  | "doubleClick"
  | "driverSwarm"
  | "duplicateEvents"
  | "duplicatePages"
  | "encoderCrash"
  | "evilPR"
  | "facadeCrash"
  | "fetcherCrash"
  | "hotCell"
  | "hotPartition"
  | "lateEvents"
  | "lbCrash"
  | "leakedSecret"
  | "legacyOff"
  | "legacyPatch"
  | "longTail"
  | "lostWebhook"
  | "memoryLeak"
  | "mondayNoise"
  | "netSplit"
  | "nodeDown"
  | "noisyShop"
  | "oceanLag"
  | "offlineDevice"
  | "onSale"
  | "oversell"
  | "paymentRefused"
  | "poison"
  | "providerSlow"
  | "pspOutage"
  | "pspTimeout"
  | "reconnectStorm"
  | "regionDown"
  | "releaseRush"
  | "replay"
  | "retryStorm"
  | "ruleChange"
  | "runawayScript"
  | "schemaChange"
  | "serviceDown"
  | "silentTarget"
  | "slowSite"
  | "slowStart"
  | "splitRoom"
  | "sqlInjection"
  | "storeCrash"
  | "storeSlow"
  | "tamperedArtifact"
  | "tieBreak"
  | "tombstones"
  | "trending"
  | "vulnDependency"
  | "workerCrash";

export const LEVEL_EVENTS: Record<LevelEventId, GameEvent> = mAll<Record<LevelEventId, GameEvent>>({
  aggregatorCrash: {
    id: "aggregatorCrash", icon: "⊠", title: "Akış sayacı çöktü", topic: "Dayanıklılık",
    effect: "Akış sayaçlarından biri dalga boyunca çalışmaz.",
    counter: "İkinci bir akış sayacı. Olaylar Kafka'da durduğu için sayım kaldığı yerden sürer.",
  },
  alertStorm: {
    id: "alertStorm", icon: "‼", title: "Alarm fırtınası", topic: "İzleme",
    effect: "Alarm kuralları çok daha sık çalışıyor: veritabanına %40 fazla sorgu gider.",
    counter: "Eski ölçümleri özetleyin; kurallar ham veriyi taramak zorunda kalmasın.",
  },
  badBuild: {
    id: "badBuild", icon: "✗", title: "Hatalı sürüm", topic: "Sürüm geçişi",
    effect: "Yeni sürüm, onu kullananların %20'sinde hata veriyor.",
    counter: "Sürümü önce az sayıda kişiye verin (canary) ya da tek hamlede dönebileceğiniz ikinci bir ortam tutun.",
  },
  badFormula: {
    id: "badFormula", icon: "∑", title: "Yanlış formül", topic: "Doğruluk",
    effect: "Bir haftalık toplam yanlış ve baştan hesaplanacak: veritabanına yazma üç katına, okuma bir buçuk katına çıkar.",
    counter: "Ham tıklamaları nesne deposunda saklayın ve onları yeniden sayacak bir iş bulundurun.",
  },
  bigFile: {
    id: "bigFile", icon: "■", title: "Çok büyük dosya", topic: "Dosya yükü",
    effect: "İsteklerin %25'i dosya kaydediyor; dosyalardan biri çok büyük.",
    counter: "Dosyanın tamamı yerine yalnız değişen blokları gönderin.",
  },
  bigNewsletter: {
    id: "bigNewsletter", icon: "✉", title: "Büyük bülten", topic: "Kuyruk",
    effect: "İşlerin %60'ı e-posta; önceki dalgalarda bu pay %35'ti.",
    counter: "Bir e-posta işçisi daha ekleyin. Yetişmeyen işler kuyrukta bekler, dalgadan sonra biter.",
  },
  bigUploads: {
    id: "bigUploads", icon: "⇧", title: "Yükleme yoğunluğu", topic: "Dosya yükü",
    effect: "Yüklemelerin payı bu dalga iki katına çıkar.",
    counter: "Kullanıcıya yükleme izni verin, dosya doğrudan depoya gitsin. Kuyruğun arkasına işçi ekleyin.",
  },
  brokerDown: {
    id: "brokerDown", icon: "‖", title: "Olay kuyruğu kapandı", topic: "Kuyruk",
    effect: "Olay kuyruğu yeniden başlıyor; o sırada olay gönderilemez.",
    counter: "Olayı siparişle aynı işlemde veritabanına yazın (outbox). Kuyruk dönünce bir aktarıcı gönderir.",
  },
  calm: {
    id: "calm", icon: "☼", title: "Sakin başlangıç", topic: "Isınma",
    effect: "Bu dalgada özel bir olay yok.",
    counter: "Gerekmez. Yeni parçaları tanımak için iyi bir zaman.",
  },
  cardinality: {
    id: "cardinality", icon: "≣", title: "Etiket patlaması", topic: "Yazma yükü",
    effect: "Ölçümlere yeni bir etiket eklendi: her birini yazmak %60 daha fazla iş.",
    counter: "Ölçümleri Kafka üzerinden toplu yazın. Gereksiz etiketi kaldırmak da yükü düşürür.",
  },
  celebrity: {
    id: "celebrity", icon: "★", title: "Ünlü biri katıldı", topic: "Dağıtım yükü",
    effect: "Tek bir gönderinin çok fazla alıcısı var; hepsinin akışına ayrı ayrı kopyalanması gerekir.",
    counter: "Ünlülerin gönderilerini kopyalamayın; akış açılırken araya ekleyin.",
  },
  configDrift: {
    id: "configDrift", icon: "≠", title: "Elle yapılan ayar", topic: "Operasyon",
    effect: "Biri sunucu ayarını elle değiştirmiş: her istek %60 daha fazla iş çıkarır.",
    counter: "Ansible bütün sunucuları aynı ayara geri getirir.",
  },
  conflictEdit: {
    id: "conflictEdit", icon: "⚔", title: "Aynı anda iki kayıt", topic: "Doğruluk",
    effect: "İki kişi aynı dosyayı aynı anda kaydediyor.",
    counter: "İki sürümü de saklayın. Bunun için işlem (transaction) destekleyen bir veritabanı gerekir.",
  },
  counterOutage: {
    id: "counterOutage", icon: "#", title: "Sayaç deposu kapandı", topic: "İstek sınırlama",
    effect: "Sayaçların durduğu depo yeniden başlıyor: ağ geçidi bu dalga istekleri sayamaz.",
    counter: "Sayamadığınız istekleri geri çevirmeyin (fail open) ve sunucularda biraz boş yer bırakın.",
  },
  crawlTrap: {
    id: "crawlTrap", icon: "▦", title: "Tarayıcı tuzağı", topic: "Tekrarlar",
    effect: "Bir sitede sonu gelmeyen bir takvim var: indiriciler gerçek sayfa sayısının dört katını okur.",
    counter: "Okunan sayfaları görülenler kümesinde tutun, linkleri izleme derinliğini sınırlayın.",
  },
  dataDrift: {
    id: "dataDrift", icon: "∆", title: "Veriler uyuşmuyor", topic: "Doğruluk",
    effect: "Eski ve yeni veritabanında aynı kayıt farklı görünüyor.",
    counter: "Eski veritabanındaki her değişikliği yenisine aktarın (CDC) ve ikisini sürekli karşılaştırın.",
  },
  dbFailover: {
    id: "dbFailover", icon: "⇄", title: "Ana veritabanı çöktü", topic: "Dayanıklılık",
    effect: "Birincil veritabanı dalga boyunca çalışmaz.",
    counter: "Onun yerine geçecek bir yedek veritabanı.",
  },
  dnsSlow: {
    id: "dnsSlow", icon: "?", title: "Yavaş DNS", topic: "Ağ",
    effect: "Site adları geç çözülüyor: adresi hazır olmayan bir sayfayı indirmek %120 daha uzun sürer.",
    counter: "Adresleri kendi DNS önbelleğinizde tutun.",
  },
  doubleClick: {
    id: "doubleClick", icon: "☟", title: "Çift tıklama", topic: "Tekrarlar",
    effect: "Her beş alıcıdan biri aynı satın almayı iki kez gönderir.",
    counter: "İkinci isteği tanıyan bir idempotency deposu.",
  },
  driverSwarm: {
    id: "driverSwarm", icon: "⁂", title: "Sürücü akını", topic: "Yazma yükü",
    effect: "İsteklerin %75'i sürücülerin konum güncellemesi.",
    counter: "Konumları Kafka ile alın ve konum indeksinde tutun; veritabanına yazmayın.",
  },
  duplicateEvents: {
    id: "duplicateEvents", icon: "②", title: "Tekrarlanan olaylar", topic: "Tekrarlar",
    effect: "Her yirmi tıklamadan biri iki kez gelir.",
    counter: "Tıklama kimliklerini hatırlayan bir idempotency deposu.",
  },
  duplicatePages: {
    id: "duplicatePages", icon: "⧉", title: "Kopya sayfalar", topic: "Tekrarlar",
    effect: "İçeriği zaten bilinen sayfalar da geliyor: %60 fazladan sayfa.",
    counter: "Sayfayı içeriğinden tanıyan bir görülenler kümesi.",
  },
  encoderCrash: {
    id: "encoderCrash", icon: "▷", title: "Video kodlayıcı çöktü", topic: "Dayanıklılık",
    effect: "Video kodlayıcılardan biri dalga boyunca çalışmaz.",
    counter: "İkinci bir video kodlayıcı. Yarım kalan iş kuyruğa döner, onu diğeri alır.",
  },
  evilPR: {
    id: "evilPR", icon: "☣", title: "Zararlı değişiklik önerisi", topic: "Güvenlik",
    effect: "Tanımadığınız biri, gönderdiği değişiklikle derleme betiğini de değiştiriyor.",
    counter: "İncelenmemiş kodu yalıtılmış, içinde sır olmayan bir ortamda derleyin.",
  },
  facadeCrash: {
    id: "facadeCrash", icon: "∏", title: "Cephe çöktü", topic: "Dayanıklılık",
    effect: "İki sistemin önündeki strangler cephelerinden biri dalga boyunca çalışmaz.",
    counter: "İkinci bir cephe ve adresi ona geçiren keepalived.",
  },
  fetcherCrash: {
    id: "fetcherCrash", icon: "⤓", title: "Sayfa indirici çöktü", topic: "Dayanıklılık",
    effect: "Sayfa indiricilerden biri dalga boyunca çalışmaz.",
    counter: "Yükün gerektirdiğinden bir fazla sayfa indirici. Yarım kalan adresler URL sırasına döner.",
  },
  hotCell: {
    id: "hotCell", icon: "⬢", title: "Kalabalık hücre", topic: "Veri erişimi",
    effect: "Herkes haritanın aynı hücresinde: konum indeksi iki kat iş yapar.",
    counter: "Konum indeksinde boş kapasite bırakın ya da kalabalık hücreyi daha küçük hücrelere bölün.",
  },
  hotPartition: {
    id: "hotPartition", icon: "◉", title: "Sıcak bölüm", topic: "Veri erişimi",
    effect: "Binlerce kişi aynı kanalı okuyor: veritabanına giden okumalar olağan dalgalardakinin iki katına çıkar.",
    counter: "Aynı anda gelen aynı okumaları birleştiren bir veri servisi.",
  },
  lateEvents: {
    id: "lateEvents", icon: "↝", title: "Geç gelen tıklamalar", topic: "Doğruluk",
    effect: "Tıklamaların %4'ü geç ulaşır.",
    counter: "Tıklamayı ulaştığı değil, yapıldığı dakikaya sayın ve pencereyi kapatmadan önce biraz bekleyin.",
  },
  lbCrash: {
    id: "lbCrash", icon: "⋔", title: "Yük dengeleyici çöktü", topic: "Dayanıklılık",
    effect: "O anda çalışan yük dengeleyici dalga boyunca kapalı.",
    counter: "İkinci bir yük dengeleyici ve adresi ona geçiren keepalived.",
  },
  leakedSecret: {
    id: "leakedSecret", icon: "⚷", title: "Kodda unutulan anahtar", topic: "Güvenlik",
    effect: "Kodun içinde gerçek bir anahtar kalmış.",
    counter: "Kod birleştirilmeden önce çalışan bir sır tarayıcı.",
  },
  legacyOff: {
    id: "legacyOff", icon: "○", title: "Eski sistem kapanıyor", topic: "Sistem geçişi",
    effect: "Monolit, kendi veritabanıyla birlikte kapatılır; bütün yük yeni servislere ve yeni veritabanına kalır.",
    counter: "Yeni servisler bütün yükü kendi başına taşıyabilmeli; yetmiyorsa bir tane daha ekleyin.",
  },
  legacyPatch: {
    id: "legacyPatch", icon: "⚙", title: "Eski sistemde yama", topic: "Sistem geçişi",
    effect: "Eski sistemdeki bir alanın adı değişti; yeni servis onu bu adla tanımıyor.",
    counter: "Eski ve yeni model arasında bir çeviri katmanı.",
  },
  longTail: {
    id: "longTail", icon: "◣", title: "Herkes başka video izliyor", topic: "Veri erişimi",
    effect: "İzlemelerin yalnız %35'i popüler videolara gidiyor.",
    counter: "Az izlenen videolar CDN'den değil yayın sunucusundan gelir; orada yeterli kapasite bulundurun.",
  },
  lostWebhook: {
    id: "lostWebhook", icon: "↛", title: "Kaybolan onay", topic: "Doğruluk",
    effect: "Ödemelerden birini yalnız bir taraf biliyor; onay mesajı yolda kaybolmuş.",
    counter: "Sağlayıcının raporunu defterle karşılaştıran bir mutabakat işi.",
  },
  memoryLeak: {
    id: "memoryLeak", icon: "◢", title: "Bellek sızıntısı", topic: "Sürüm geçişi",
    effect: "Yeni sürüm çalıştıkça yavaşlıyor; başta her şey normal görünür.",
    counter: "Yeni sürümü eskisiyle bir süre yan yana ölçen bir canary analizi.",
  },
  mondayNoise: {
    id: "mondayNoise", icon: "≈", title: "Yoğun pazartesi", topic: "Sürüm geçişi",
    effect: "Hatalar hem yeni hem eski sürümde artıyor.",
    counter: "Sürümü suçlamadan önce ikisini aynı anda karşılaştırın (canary analizi).",
  },
  netSplit: {
    id: "netSplit", icon: "✂", title: "Ağ bölündü", topic: "Ağ",
    effect: "Veritabanı düğümlerinden biri diğerlerine ulaşamaz ve yeni yazılanları görmez.",
    counter: "Her yazmada ve her okumada, üç kopyanın ikisinden yanıt bekleyin.",
  },
  nodeDown: {
    id: "nodeDown", icon: "▽", title: "Düğüm çöktü", topic: "Dayanıklılık",
    effect: "Veritabanı düğümlerinden biri dalga boyunca çalışmaz.",
    counter: "Verinin üç kopyası olsun ve ikisinin yanıtı yetsin; kalan düğümler yükü taşıyabilmeli.",
  },
  noisyShop: {
    id: "noisyShop", icon: "♫", title: "Yoğun mağaza", topic: "Yalıtım",
    effect: "Tek bir mağaza ortak sunuculara %60 ek yük bindirir.",
    counter: "Her mağazayı kendi poduna gönderen bir pod yönlendirici.",
  },
  oceanLag: {
    id: "oceanLag", icon: "⇔", title: "Öteki kıta uyandı", topic: "Ağ",
    effect: "Uzaktaki kullanıcılar için her istek 90 ms daha uzun sürer.",
    counter: "İkinci bir bölge ve kullanıcıyı en yakınına gönderen bir coğrafi DNS.",
  },
  offlineDevice: {
    id: "offlineDevice", icon: "↶", title: "Çevrimdışı kalan cihaz", topic: "Eşitleme",
    effect: "Bir cihaz bir hafta sonra yeniden bağlanıyor; kaçırdığı değişiklikleri bekliyor.",
    counter: "Değişiklikleri onun için saklayan bir kuyruk ve ona haber veren bir değişiklik bildirici.",
  },
  onSale: {
    id: "onSale", icon: "⇛", title: "Kapılar açıldı", topic: "Ani yük",
    effect: "Bütün isteklerin yarısı satın almak istiyor.",
    counter: "Alıcıları satışın kaldırabileceği hızda içeri alan bir bekleme odası.",
  },
  oversell: {
    id: "oversell", icon: "⊖", title: "Son ürün", topic: "Doğruluk",
    effect: "İki alıcı aynı anda son ürünü istiyor.",
    counter: "Stoğu tek adımda azaltan, ortak bir stok sayacı.",
  },
  paymentRefused: {
    id: "paymentRefused", icon: "¤", title: "Ödeme reddedildi", topic: "İş akışı",
    effect: "Siparişin dört adımından üçüncüsü başarısız oluyor; ilk ikisi çoktan yapılmıştı.",
    counter: "Yapılmış adımları geri aldıran bir saga orkestratörü.",
  },
  poison: {
    id: "poison", icon: "☠", title: "Bozuk mesaj", topic: "Kuyruk",
    effect: "Bozuk bir iş üst üste hata verip kuyruğa dönüyor: yapılacak iş %80 artar.",
    counter: "Birkaç denemeden sonra onu ölü mektup kuyruğuna ayırın.",
  },
  providerSlow: {
    id: "providerSlow", icon: "◔", title: "Yavaş e-posta sağlayıcısı", topic: "Dış servis",
    effect: "Her e-posta işi iki kat uzun sürer.",
    counter: "E-postaların kendi kuyruğu olsun; diğer bildirimler arkasında beklemesin.",
  },
  pspOutage: {
    id: "pspOutage", icon: "✘", title: "Ödeme sağlayıcısı çöktü", topic: "Dış servis",
    effect: "A sağlayıcısı bütün çağrılara hata dönüyor.",
    counter: "Boşa giden çağrıları kesen bir devre kesici ve ikinci bir sağlayıcıya bağlantı.",
  },
  pspTimeout: {
    id: "pspTimeout", icon: "◷", title: "Sağlayıcı yanıt vermiyor", topic: "Dış servis",
    effect: "Yanıt gelmediği için ödemelerin %40'ı yeniden gönderilir.",
    counter: "Her denemede aynı idempotency anahtarını gönderin; ikinci ödeme oluşmaz.",
  },
  reconnectStorm: {
    id: "reconnectStorm", icon: "↯", title: "Yeniden bağlanma fırtınası", topic: "Dayanıklılık",
    effect: "WebSocket ağ geçitlerinden biri çöker; kullanıcıları diğerlerine bağlanır.",
    counter: "Diğer ağ geçitlerinde boş bağlantı yeri bırakın.",
  },
  regionDown: {
    id: "regionDown", icon: "●", title: "Bölge çöktü", topic: "Dayanıklılık",
    effect: "Bölgelerden biri dalga boyunca kapalı.",
    counter: "Her bölge tek başına herkesi taşıyabilmeli; verinin bir kopyası da orada olmalı.",
  },
  releaseRush: {
    id: "releaseRush", icon: "»", title: "Tatil öncesi yoğunluk", topic: "Ani yük",
    effect: "Herkes tatilden önce yayına çıkmak istiyor: en çok değişiklik bu dalgada gelir.",
    counter: "Tarama sonuçlarını önbellekte tutun, değişmeyen kod yeniden taranmasın. Yavaş tarayıcıların sayısını artırın.",
  },
  replay: {
    id: "replay", icon: "↺", title: "Olaylar baştan okunuyor", topic: "Tekrarlar",
    effect: "Bütün olaylar yeniden okunuyor: işçilere %60 fazla iş düşer.",
    counter: "İşlenmiş olayları tanıyan bir idempotency deposu; ikinci okuma hiçbir şeyi değiştirmez.",
  },
  retryStorm: {
    id: "retryStorm", icon: "↻", title: "Yeniden deneme fırtınası", topic: "İstek sınırlama",
    effect: "Geri çevrilen istemciler hemen yeniden deniyor: normal trafiğin iki katı kadar ek istek gelir.",
    counter: "Ağ geçidi 429 ile birlikte Retry-After göndersin; istemci ne zaman döneceğini bilsin.",
  },
  ruleChange: {
    id: "ruleChange", icon: "§", title: "Acil sınır değişikliği", topic: "İstek sınırlama",
    effect: "Bir iş ortağının istek sınırı dalga sürerken yükseltilmeli.",
    counter: "Kuralları bir dosyada değil etcd'de tutun; değişiklik hemen geçerli olur.",
  },
  runawayScript: {
    id: "runawayScript", icon: "∞", title: "Durmayan betik", topic: "İstek sınırlama",
    effect: "Tek bir istemci, diğerlerinin toplamı kadar istek gönderiyor.",
    counter: "Her istemciye ayrı bir istek sınırı koyun.",
  },
  schemaChange: {
    id: "schemaChange", icon: "⊞", title: "Şema değişikliği", topic: "Sürüm geçişi",
    effect: "Eski ve yeni sürüm tabloda farklı sütunlar arıyor.",
    counter: "Önce yeni sütunu ekleyin, özellik bayrağıyla ona geçin, eskisini en son silin.",
  },
  serviceDown: {
    id: "serviceDown", icon: "☾", title: "Kargo servisi kapalı", topic: "Dayanıklılık",
    effect: "Kargo servisi dalga boyunca yanıt vermez.",
    counter: "Olaylar Kafka'da beklesin. Siparişin son durumunu da Redis'te tutun; kargo kapalıyken alıcı onu oradan görür.",
  },
  silentTarget: {
    id: "silentTarget", icon: "∅", title: "Susan kaynak", topic: "İzleme",
    effect: "Bir fabrika veri göndermeyi kesti; hata mesajı da yok.",
    counter: "Veri gelmeyince de haber veren bir alarm motoru.",
  },
  slowSite: {
    id: "slowSite", icon: "…", title: "Yavaş site", topic: "Ağ",
    effect: "Bir sayfayı indirmek %20 daha uzun sürer.",
    counter: "Aynı anda birden çok siteyi tarayın; her sitenin kendi sırası olsun.",
  },
  slowStart: {
    id: "slowStart", icon: "◐", title: "Yavaş açılan sunucular", topic: "Sürüm geçişi",
    effect: "Yeni sunucular ilk 3 saniye yanıt veremez: sunuculara %50 fazla yük biner.",
    counter: "Hazır olmayan sunucuya trafik göndermeyen bir hazırlık denetimi.",
  },
  splitRoom: {
    id: "splitRoom", icon: "◫", title: "Bölünen sohbet odası", topic: "Mesajlaşma",
    effect: "Aynı odadaki kişiler farklı ağ geçitlerine bağlı; birbirlerinin mesajlarını görmüyorlar.",
    counter: "Mesajı bütün ağ geçitlerine ileten bir pub/sub sistemi.",
  },
  sqlInjection: {
    id: "sqlInjection", icon: "❝", title: "SQL enjeksiyonu", topic: "Güvenlik",
    effect: "Kullanıcının yazdığı metin olduğu gibi sorguya giriyor.",
    counter: "Kodu yayına almadan önce statik kod analizinden (SAST) geçirin.",
  },
  storeCrash: {
    id: "storeCrash", icon: "⊘", title: "Sıralı küme çöktü", topic: "Dayanıklılık",
    effect: "Ana sıralı küme dalga boyunca çalışmaz.",
    counter: "Yerine geçecek bir sıralı küme yedeği ve sıralamayı yeniden kurmak için Kafka'daki puan kayıtları.",
  },
  storeSlow: {
    id: "storeSlow", icon: "◕", title: "Yavaşlayan veritabanı", topic: "Veri erişimi",
    effect: "Zaman serisi veritabanı bakım yapıyor: kapasitesi %25 düşer.",
    counter: "Önüne Kafka koyun; ölçümler orada bekler, hiçbiri kaybolmaz.",
  },
  tamperedArtifact: {
    id: "tamperedArtifact", icon: "≢", title: "Değiştirilmiş imaj", topic: "Güvenlik",
    effect: "İmaj deposundaki imaj sizin derlediğiniz imaj değil; biri değiştirmiş.",
    counter: "İmajı imzalayın, imzası tutmayanı kabul politikası kümeye almasın.",
  },
  tieBreak: {
    id: "tieBreak", icon: "=", title: "İki lider", topic: "Doğruluk",
    effect: "İki oyuncunun puanı eşit; hangisinin önde olacağı belli değil.",
    counter: "Puanları saatleriyle birlikte Kafka'ya yazın; o puana önce ulaşan öne geçer.",
  },
  tombstones: {
    id: "tombstones", icon: "†", title: "Silinmiş satırlar", topic: "Veri erişimi",
    effect: "Sorgular silinmiş satırların izlerini de tarıyor: okuma %50 artar.",
    counter: "Veriyi kısa zaman dilimlerine bölün; sorgu yalnız ihtiyacı olan dilimi okur.",
  },
  trending: {
    id: "trending", icon: "⇗", title: "Yeni gündem", topic: "Güncellik",
    effect: "Dün kimsenin aramadığı bir kelime bugün en çok aranan kelime oldu.",
    counter: "Aramaları Kafka'ya kaydedin ve öneri listesini bunlardan düzenli olarak yenileyin.",
  },
  vulnDependency: {
    id: "vulnDependency", icon: "◘", title: "Açığı olan kütüphane", topic: "Güvenlik",
    effect: "Kullandığınız kütüphanelerden birinde bilinen bir güvenlik açığı var.",
    counter: "Kütüphaneler için bağımlılık taraması (SCA), imajdaki paketler için imaj taraması.",
  },
  workerCrash: {
    id: "workerCrash", icon: "⚒", title: "İşçi çöktü", topic: "Dayanıklılık",
    effect: "Bir işçi işi bitirip onaylamadan çöküyor; kuyruk aynı işi bir başkasına verir.",
    counter: "Biten işleri tanıyan bir idempotency deposu; bildirim ikinci kez gönderilmez.",
  },
});
