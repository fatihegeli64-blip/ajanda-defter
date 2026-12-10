# Efnotes

Kalemle yazılan dijital ajanda ve not defteri. PDF ajandanı aç, sayfaları gerçek bir defter gibi çevir, kalemle yaz, sticker ve fotoğraf ekle. Her şey cihazında kalır ve internetsiz çalışır.

**Web sürümü:** https://fatihegeli64-blip.github.io/ajanda-defter/

---

## Özellikler

### Yazma
- Dolma kalem, tükenmez, kurşun kalem, ince uç, keçeli, fosforlu kalem ve silgi
- Kalem basıncı, yuvarlak / kesik / fırça uçları, düz çizgi ve kesikli çizgi
- Yazıp bekleyince şekli düzeltme (çizgi, daire, kare)
- Kement ile seçip taşıma
- Yazı ve stickerlar doğrudan sayfanın üzerine işlenir; zoom ve sayfa çevirmede kaymaz

### Sayfalar ve defterler
- Gerçekçi 3B sayfa çevirme (WebGL)
- Akıcı iki parmak zoom: kenarda yumuşak esneme, kaydırmada eylemsizlik, çift dokunuşla yakınlaştırma
- Klasörlerle defter kütüphanesi, farklı görünümler
- Sayfa ekleme, taşıma, kâğıt türleri ve kapaklar
- "Bugün" düğmesi: ajandada bugünün sayfasını bulur
- Sayfaya ses kaydı ekleme
- PDF içindeki bağlantılar çalışır

### Sticker, fotoğraf, metin
- Hazır sticker paketleri: bant, etiket, simge, planlayıcı parçaları
- Fotoğraftan sticker yapma: sihirli değnek, kement, fırça, beyaz kenar, gölge
- Yapay zekâ ile arka planı otomatik silme (cihazda çalışır)
- Sticker sayfasını tek tek stickerlara ayırma
- Resim düzenleyici: kırp, döndür, filtre, ışık/renk, çerçeve
- Farklı yazı tipleriyle metin, şekiller

### Diğer
- Temalar ve renkler
- Şifreli kilit ekranı
- Notlar ve stickerlar dahil PDF olarak dışa aktarma
- Elle yedekleme ve geri yükleme (`.ajanda` dosyası)
- Uygulama içinden güncelleme (APK'yı yeniden kurmadan)

---

## Kurulum

### iPhone / iPad
Safari veya Chrome'da web sürümünü aç → Paylaş → **Ana Ekrana Ekle**.

### Android (APK)
1. GitHub'da **Actions** sekmesine gir.
2. **Android APK** iş akışını seç → **Run workflow**.
3. Derleme bitince sayfanın altındaki **Efnotes-apk** dosyasını indir, içindeki `Efnotes.apk`'yı tablete kur.

APK; daha fazla bellek, ekranın en yüksek yenileme hızı (90/120 Hz) ve tam hızda çalışan yayın sürümüyle derlenir. PDF.js, yazı tipleri ve yapay zekâ modeli APK'nın içine gömülür; internet gerekmez.

#### Sabit imza (önerilir)
Yeni APK'nın eskisinin üstüne **güncelleme olarak** kurulabilmesi için her derlemede aynı imza kullanılmalı:

1. Deponun **Settings → Secrets and variables → Actions** bölümüne gir.
2. **New repository secret**: adı `ANDROID_KEYSTORE`, değeri imza anahtarının base64 hâli.

Bu ayar yoksa her derleme yeni bir imzayla yapılır ve yeni APK'yı kurmadan önce eskisini kaldırmak gerekir.

> İmza anahtarını (`.keystore`) depoya yükleme; güvenli bir yerde sakla.

---

## Güncelleme

- **Web:** Dosyaları depoya yüklemek yeterli, sayfa yenilenince yeni sürüm gelir.
- **Android:** Uygulama internete bağlanınca GitHub'daki `version.json`'u kontrol eder. Yeni sürüm varsa **"Güncelleme hazır"** bildirimi çıkar; **Güncelle**'ye basınca notlar silinmeden yeni sürüm yüklenir.
- Yeni APK yalnızca `android.yml` değiştiğinde gerekir.

Her yayında:
- `version.json` → `v` (sayı) ve `name` (sürüm adı) artırılır
- `sw.js` → `efnotes-shell-vN` önbellek adı artırılır
- `index.html` → değişen dosyaların `?v=` değeri artırılır

---

## Yedekleme

Otomatik yedek kapalıdır. **Ayarlar → Yedekle** ile `.ajanda` dosyası oluşturup uygulamanın dışına (Drive, bilgisayar) kaydet. Uygulamayı kaldırmadan önce mutlaka yedek al.

---

## Dosyalar

| Dosya | Görevi |
|---|---|
| `index.html` | Ana sayfa ve temel stiller |
| `app.js` | PDF görüntüleme, kalem, zoom, kayıt |
| `library.js` | Defter kütüphanesi, yedekleme |
| `studio.js` | Sticker, fotoğraf, metin ve şekiller |
| `pageturn.js` | 3B sayfa çevirme |
| `pages.js` | Sayfa modeli, kâğıtlar, kapaklar, ses kaydı |
| `extras.js` | Bağlantılar, kement, kalem uçları, pencereler |
| `modern.js` | Tema, ayarlar paneli |
| `topbar.js` | Üst araç çubuğu ve yan panel |
| `stickerpack.js` | Hazır sticker paketleri |
| `sticker.js` | Fotoğraftan sticker yapıcı |
| `aicut.js` | Yapay zekâ ile arka plan silme |
| `sheet.js` | Sticker sayfasını parçalara ayırma |
| `imgedit.js` | Resim düzenleyici |
| `export.js` | PDF dışa aktarma |
| `today.js` | "Bugün" sayfasını bulma |
| `ota.js` | Uygulama içi güncelleme |
| `sw.js` | İnternetsiz çalışma (service worker) |
| `version.json` | Sürüm bilgisi |
| `.github/workflows/android.yml` | APK derleme |

---

## Teknoloji

Saf JavaScript (çerçeve yok) · PDF.js · WebGL · Capacitor (Android) · Transformers.js (cihazda yapay zekâ)

Tüm veriler cihazda saklanır; hiçbir sunucuya gönderilmez.
