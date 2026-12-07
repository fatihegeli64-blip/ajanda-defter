# Efnotes

**Kâğıt defterin hissi, dijitalin rahatlığı.**

Efnotes, tablette kalemle yazmak için tasarlanmış bir dijital defter ve ajanda uygulaması. Gerçek bir defter gibi açılır, sayfaları parmağınızla çevirirsiniz, kaleminizle doğal bir şekilde yazarsınız. Notlarınız yalnızca sizin cihazınızda kalır.

## İndir

- **Android (APK):** [En son sürümü indir](https://github.com/fatihegeli64-blip/ajanda-defter/releases/latest)
- **Web:** [Tarayıcıda hemen dene](https://fatihegeli64-blip.github.io/ajanda-defter/)

SHA-256: `43cf68116ea2dea32f40f917b2e41788aec37555c164680ae256cc00cc823be8`

## Özellikler

### Gerçek bir defter gibi
- Yan yana iki sayfa, açık defter görünümü
- Sayfayı parmağınızla tutup çevirin; sayfa WebGL ile gerçek zamanlı kıvrılarak parmağınızı takip eder
- Yatay ve dikey kullanımda, sayfa oranına göre ekrana tam oturan düzen

### Doğal yazma deneyimi
- Kalem girdisi Pointer Events ile işlenir; basınç ve hız bilgisiyle akıcı çizgiler
- Ayrı bir canlı mürekkep katmanı sayesinde yazarken gecikme hissedilmez
- Avuç içi reddi: kalem algılandığında parmak ve geniş temas noktaları yok sayılır
- Kalem, silgi, renk ve kalınlık seçenekleri

### Zoom ve küçültme
- İki parmakla yakınlaştırma ve kaydırma
- Yakınlaştırınca görünen alan yüksek çözünürlükte yeniden çizilir; küçük yazılar bile keskin kalır
- Ekranda anlık zoom oranı göstergesi
- Çift dokunuşla tek hamlede normale dönüş
- Küçültme ayarı sayfa çevirirken korunur

### Size özel defterler
- Kategorilere ayrılmış 30 kapak; tamamı kod ile çizilir, ek görsel dosyası gerektirmez
- Çizgili, kareli, noktalı ve daha fazla kâğıt türü
- Kendi PDF'lerinizi açın ve üzerine not alın (PDF.js ile, internet bağlantısı gerekmeden)

### Sticker'lar
- Sayfalarınızı emoji ve sticker'larla süsleyin
- Taşıyın, büyütün, sol ve sağ sayfa arasında sürükleyin

### Gizlilik ve yedekleme
- Tüm veriler cihazın yerel depolamasında saklanır, hiçbir sunucuya gönderilmez
- `.ajanda` yedek dosyasıyla defterlerinizi dışa ve içe aktarın
- Notlarınızı PDF olarak dışa aktarın
- Service Worker sayesinde web sürümü çevrimdışı da çalışır

## Teknik altyapı

| Bileşen | Kullanılan teknoloji |
|---|---|
| Arayüz | Saf JavaScript, HTML, CSS (çerçeve yok) |
| PDF görüntüleme | PDF.js 3.11 |
| Sayfa çevirme animasyonu | WebGL |
| Çizim | Canvas 2D, katmanlı render |
| Android uygulaması | Capacitor |
| Çevrimdışı çalışma | Service Worker |
| Veri saklama | Tarayıcı yerel depolaması |

## Uyumluluk

- Android tabletler (Xiaomi Smart Pen ve benzeri aktif kalemlerle test edilmiştir)
- Chrome, Edge ve diğer Chromium tabanlı tarayıcılar
- iPhone ve iPad'de Safari
