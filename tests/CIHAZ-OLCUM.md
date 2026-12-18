# Gerçek cihazda ölçüm (Android tablet)

`tests/` altındaki otomatik testler masaüstü Chromium'da çalışır. Tablet sonuçlarını göstermezler.
Bu belge aynı senaryoların tablette nasıl ölçüleceğini anlatır. Sonuçlar en alttaki tabloya yazılır.

## Hazırlık

1. Tablette **Geliştirici seçenekleri → USB hata ayıklama** açılır.
2. Bilgisayara `adb` kurulur (Android SDK Platform-Tools) ve tablet USB ile bağlanır.
3. Bağlantı denetlenir: `adb devices`. Tablet listede görünmelidir.
4. Uygulama paketinin adı: `com.efnotes.app`.

Her ölçümden önce:

- Uygulama tamamen kapatılır: `adb shell am force-stop com.efnotes.app`.
- Uygulama tabletten açılır ve test defteri açılır.
- Test defteri: dışarıdan aktarılmış 17 sayfalık PDF. Sayfalar el yazısıyla dolu, bol sticker var. Her ölçümde aynı defter kullanılır.

## 1. Bellek

```sh
adb shell dumpsys meminfo com.efnotes.app | head -40      # uygulama süreci (Java + yerel)
adb shell "ps -A | grep -i -E 'sandboxed|webview'"         # WebView çizim süreci (asıl yük burada)
adb shell dumpsys meminfo <yukarıdaki sandboxed PID>       # çizim sürecinin belleği
```

- Değer olarak **TOTAL PSS** okunur.
- Ölçüm üç anda alınır: senaryo başında, senaryo sırasındaki en yüksek anda ve senaryo bittikten 30 sn sonra.
- Uygulamanın kendi ölçümü: **Ayarlar → Bellek durumu**. Şu satırlar not edilir:
  - "Bellek bütçesi"
  - "Boş bellek (Android)"
  - "Toplam önbellek"
  - "Son sistem bellek uyarısı"

## 2. Akıcılık (kare süreleri)

```sh
adb shell dumpsys gfxinfo com.efnotes.app reset   # sayaçlar sıfırlanır
# ... senaryo tablette elle yapılır ...
adb shell dumpsys gfxinfo com.efnotes.app | head -30
```

Okunacak değerler:

- `Janky frames` (yüzde)
- `50th / 90th / 99th percentile`
- `Number Frozen Frames`

## 3. Donma (ANR) ve çökme kayıtları

```sh
adb logcat -c                                             # eski kayıtlar silinir
# ... senaryo ...
adb logcat -d | grep -i -E "ANR|not responding|RenderProcessGone|lowmemorykiller|onTrimMemory|Kurtarma günlüğü" > kayit.txt
```

## Senaryolar

| No | Senaryo | Nasıl |
|----|---------|-------|
| S1 | Sayfa çevirme | Defterin başından sonuna ve geri 2 tur çevrilir (~34 çevirme). |
| S2 | Yakınlaşma | Dolu bir sayfada 3×–6× arası 20 kez yakınlaşıp uzaklaşılır. Her yakınlaşmada biraz kaydırılır. |
| S3 | Yakında yazma | 4× yakınlaşmışken 30 sn yazılır, iki kez geri alınır, silgi kullanılır. Sonra uzaklaşılır: yazılar aynı yerde olmalıdır. |
| S4 | Uzun kullanım | S1 + S2 art arda 3 kez yapılır. Bellek her turda tekrar inmelidir, sürekli artmamalıdır. |
| S5 | Kapanırken yazı kaybı | Bir çizgi yazılır, **1 sn içinde** `adb shell am force-stop com.efnotes.app` çalıştırılır. Uygulama yeniden açılır ve defter açılır: çizgi yerinde olmalıdır. 5 kez tekrarlanır. |
| S6 | Bellek darlığı | Başka ağır uygulamalar (oyun, kamera) açılıp Efnotes'a dönülür. "Bellek durumu" ekranında bütçenin küçüldüğü ve uygulamanın kapanmadığı görülür. |

## Sonuç tablosu

Cihaz: ______  Android sürümü: ______  Uygulama sürümü: ______  Tarih: ______

| Senaryo | Çizim süreci PSS (en yüksek / 30 sn sonra) | Janky % | 99. yüzdelik (ms) | Donma / ANR | Not |
|---------|--------------------------------------------|---------|-------------------|-------------|-----|
| S1 | | | | | |
| S2 | | | | | |
| S3 | | | | | |
| S4 | | | | | |
| S5 | — | — | — | — | 5 denemeden kaçında çizgi korundu: |
| S6 | | | | | |

Not: APK'da WebView hata ayıklaması kapalıdır (`webContentsDebuggingEnabled: false`), bu yüzden `chrome://inspect` ile bağlanılamaz.
Bellek ve kare ölçümleri yukarıdaki `adb` komutlarıyla ve uygulamanın "Bellek durumu" ekranıyla yapılır.
