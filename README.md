# Efnotes

Kalemle yazılan dijital ajanda ve not defteri. PDF ajandanı aç, sayfaları gerçek bir defter gibi çevir, kalemle yaz, sticker ve fotoğraf ekle. Her şey cihazında kalır ve internetsiz çalışır.

**Web sürümü:** https://fatihegeli64-blip.github.io/ajanda-defter/

**Android APK:** [Efnotes.apk indir](https://github.com/fatihegeli64-blip/ajanda-defter/releases/latest/download/Efnotes.apk)

## Yazma
- Dolma kalem, tükenmez, kurşun kalem, ince uç, keçeli, fosforlu kalem ve silgi
- Kalem basıncı, farklı uçlar, düz ve kesikli çizgi
- Yazıp bekleyince şekli düzeltme
- Kement ile seçip taşıma
- Yazı ve stickerlar doğrudan sayfanın üzerine işlenir

## Defter
- Gerçekçi 3B sayfa çevirme
- Akıcı iki parmak zoom, çift dokunuşla yakınlaştırma
- Klasörlerle defter kütüphanesi
- Sayfa ekleme, taşıma, kâğıt türleri ve kapaklar
- "Bugün" düğmesiyle günün sayfasına gitme
- Sayfaya ses kaydı ekleme

## Sticker ve fotoğraf
- Hazır sticker paketleri: bant, etiket, simge, planlayıcı parçaları
- Fotoğraftan sticker yapma
- Yapay zekâ ile arka planı otomatik silme
- Sticker sayfasını tek tek stickerlara ayırma
- Resim düzenleyici: kırp, döndür, filtre, çerçeve
- Farklı yazı tipleriyle metin ve şekiller

## Diğer
- Temalar ve renkler
- Şifreli kilit ekranı
- Notlarla birlikte PDF olarak dışa aktarma
- Yedekleme ve geri yükleme
- iPhone, iPad ve Android tablette çalışır

Tüm veriler cihazda saklanır, hiçbir sunucuya gönderilmez.

## Geliştirici notları
- `npm test` tüm uçtan uca testleri masaüstü Chromium'da çalıştırır (gerçek Android cihaz testi değildir).
- `inkpatch.js`: silme / geri alma / kement sonrası sayfanın yazı görüntüsünü baştan çizmek yerine yalnızca değişen bölgeyi yeniden çizer. Sorun olursa kapatmak için tarayıcı konsolunda `localStorage.setItem('efnotes-inkpatch','0')`.
- `karo.js`: hibrit karo motoru, **varsayılan açık** (HD keskin katman yedek olarak durur). Web sürümünde adrese `?karo=0` eklenerek kapanır,
  `?karo=1` ile yeniden açılır; güvenli kipte karo açılmaz. Testler, kendileri seçmedikçe HD yolunu sınar (`EFNOTES_KARO=1` ile hepsi karo açık).
  PDF.js görevleri iptal edilebilir, geçici bölge tuvali en çok 4 M piksel, aynı anda tek PDF çizimi, ortak bellek bütçesine bağlıdır.
  Konum başına tek tuval (PDF + yazı birleşik, `split:false`); silgi içeren bölgede yazı ayrı geçici tuvalde çizilip bindirilir
  (silgi PDF'i silmez). Zoomda eski seviye, yeni görünen karolar tamamlanana kadar tek bir anlık görüntü tuvalinde korunur
  (`keepOld:'snap'`; kritik bellekte hemen bırakılır). Ayarlar: `TE.config({...})`, ölçüm: `TE.metrics()`, `TE.snap()`.
  Yazı işçileri (karo yazısı arka plan iş parçacıklarında, varsayılan kapalı): `?karoisci=1` (3 işçi) ya da `?karoisci=N` (N işçi,
  en çok çekirdek − 1), `?karoisci=0` kapatır; durum `TE.wk()`. Hata olursa oturum boyunca ana iş parçacığı yoluna dönülür.
- Sayfa işçisi (varsayılan kapalı): `?sayfaisci=1` ile komşu sayfaların yazı görüntüsü (çevirme hazırlığı) arka planda çizilir;
  `?sayfaisci=0` kapatır, durum `TE.pw()`. Hata olursa dilimli ana iş parçacığı hazırlığına dönülür. Test: `tests/sayfa-isci.test.js`.
- Güvenli kip: yakınlaşmışken uygulama beklenmedik biçimde kapanırsa bir sonraki açılış düşük bellek kipinde olur (keskin katman
  cihaz oranı 1, görüntü bütçesi %60, karo kapalı). Elle denemek için adrese `?guvenli=1`. Android'de WebView çizim süreci kaybında
  ekran yeniden kurulur (2 dakikada 3 kayba kadar).
- Bellek/çökme testleri: `tests/zoom-hardening.test.js`, `tests/safe-mode.test.js`; uzun test (npm test dışı):
  `DAKIKA=10 NS=20000 MODE=hd|karo node tests/zoom-long.stress.js`.
- Kurtarma günlüğü artık yoğun sayfalarda silme/geri alma işlemlerini küçük fark kayıtları (`'d'`) olarak tutar; eski kayıt biçimi (`'p'`) okunmaya devam eder.
- `tools/kayit-arastirma/`: parçalı kayıt prototipi ve ani kapanma test takımı (uygulamaya bağlı değil).
- `tools/olcum/`: bilgisayarsız cihaz ölçüm kiti.
