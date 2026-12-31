# Kesim matı: ArchOptima'nın görünümü

Sayfa, bir mimarın maket masasıdır. Zemin petrol yeşili bir kesim matıdır; üstünde duran her şey beyaz maket
kartonundan kesilmiştir ve kalınlığı görünür. Sarı, maket bıçağının ve cetvel çizgilerinin rengidir. Mimar bu
masada çalışır, oyuncu da parçaları buraya dizer. Bütün sayfalar aynı masada durur.

## Renkler

| Ad | Değer | Kullanım |
| --- | --- | --- |
| Mat | `#1D5A5E` | Sayfa ve tahta zemini |
| Koyu mat | `#154649` | Mat üstünde ikinci yüzey: Mimar'ın konuşma balonu, 3D zeminin yanı |
| Mat çizgisi | `#3F7D80` | Izgara. Yalnız süs; anlam taşımaz |
| Mat yazısı | `#F3F8F7`, soluk `#CFE1DE` | Doğrudan mat üstündeki yazı |
| Karton | `#FDFDFB` | Kart, panel, parça, üst çubuk |
| Karton içi | `#EDF2F0` | Karton üstünde ikinci yüzey, seçili satır |
| Karton kenarı | `#AEB9B7` | Alttaki kalınlık, ince ayırıcılar |
| Mürekkep | `#12302F`, soluk `#4C6462` | Karton üstündeki yazı |
| Petrol | `#17666B` | Karton üstünde bağlantı, odak ve seçim |
| Sarı | `#F4C430`, kenarı `#B98F12` | Ekrandaki tek ana düğme, tahtanın cetveli, mat üstünde seçim |

Durum renkleri (yeşil, sarı, turuncu, kırmızı) oyunda anlam taşır ve hep biçimli bir işaretle birlikte kullanılır.

## Kurallar

1. **Durum rengi mat üstüne konmaz.** Yeşil ve kırmızının petrol üstündeki karşıtlığı 2 bile değildir. Durum,
   kartonun üstünde ya da kartonla mat arasında beyaz bir halkayla gösterilir.
2. **Sarı tek iştir.** Bir ekranda dolu sarı düğme bir tanedir: sıradaki adım. Sarı zeminde yazı mürekkep rengidir.
   "Uyarı" sarısı yalnız işaretiyle birlikte ve karton üstünde görünür, düğme sarısıyla karışmaz.
3. **Kalınlık gölgenin yerini tutar.** Karton parçanın altında 4 px düz kenar vardır; düğmeye basınca parça o kadar
   iner. Yumuşak gölge, renk geçişi, cam ve parıltı yoktur.
4. **Köşeler kesiktir.** Köşe yarıçapı 3 px; yalnız büyük panellerde 4 px. Hap biçimi ve yuvarlak kart yoktur.
5. **Izgara tahtanındır.** Izgara ve sayılı sarı cetvel çalışma yüzeyinde durur (oyun tahtası, tasarım masası).
   Okunacak sayfaların zemini düz mattır; uzun metin hep karton üstündedir.
6. **Yazı tipi Barlow'dur.** Başlık, düğme, etiket ve sayılar Barlow Semi Condensed (500, 600); metin Barlow (400,
   500). İtalik vurgu ve başlıkta tek kelimeyi renklendirme yoktur. Etiketler cümle düzenindedir, büyük harfle
   yazılmaz. Eş aralıklı yazı tipi yalnız kod ve dosya adında kullanılır.
7. **Hareket yalnız oyuncunun yaptığını anlatır.** `prefers-reduced-motion` açıkken hiçbir şey kendiliğinden oynamaz.
8. **Karşıtlık:** yazı en az 4,5; anlam taşıyan çizgi ve simge en az 3.

Renkler `src/lib/theme.ts` ve `src/app/globals.css` dosyalarında durur. Yalnız oyunda olanlar (durum, rol, kademe, kart)
`src/components/game/colors.ts` içindedir; ortak bir rengi oraya kopyalamayın, `theme.ts` dosyasından alın.
