# Kayıt araştırması (uygulamaya yüklenmez)

Bu klasördeki dosyalar **uygulamanın parçası değildir**. `index.html` bunları yüklemez ve APK'da çalışmazlar. Gelecekteki karar için saklanan prototip ve testlerdir.

- `savefix.js`: parçalı (boşta, dilimli) kayıt prototipi.
  - Kayıt biçimi değişmez.
  - Güvenli yol: kurtarma günlüğü değişiklikleri tutmuyorsa (taşmış, kapalı, hazır değil) eski eşzamanlı kayıt hemen yazılır.
  - Arka plana alma, kapanma ve `ajandaFlushSave` her zaman eşzamanlı kaydı çağırır.
  - **Varsayılan değildir.**
- `crashtest.js`: tarayıcıyı `SIGKILL` ile öldürüp aynı profili yeniden açan tam takım (25 senaryo).
  - Kullanım: `PDFJS_DIR=... VAR=mevcut|parcali node tools/kayit-arastirma/crashtest.js`
  - Kısa alt kümesi her test çalıştırmasında `tests/crash-recovery.test.js` olarak çalışır.

Durum (2026-12-19, masaüstü Chromium; gerçek Android değil):

| Durum | Sonuç |
|---|---|
| Kurtarma günlüğü fark işlemi (`'d'`) olmadan | Yoğun sayfada silme günlüğü taşırıyordu. Kalem kalkar kalkmaz öldürünce son silme 6 denemede 2 kez kayboldu. |
| Fark işlemiyle (app.js) | Aynı senaryo 7/7 tam; tam takım 24/25 tam. Tek sapma "taşma anında öldür" senaryosu: günlük artık taşmadığı için tetiklenmiyor. |
| Parçalı kayıt | Mevcut güvenlik testlerinde 23/23. Varsayılan yapılmadı. |
