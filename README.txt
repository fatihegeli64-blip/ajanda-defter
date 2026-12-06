Ajanda Studio — Notein araçları kurulum paketi

Bu paket GitHub depoya otomatik yazılamadığı için iki dosyada uygulanacak kontrollü düzenlemeleri içerir.
Önce GitHub'da app.js ve index.html dosyalarının yedeğini al.

1) app.js.patch.txt içindeki değişiklikleri sırayla uygula.
2) index.html.patch.txt içindeki araç düğmelerini ekle.
3) Commit et ve uygulamayı yenile.

El yazısı kayıt anahtarı ajanda-ink-v1 olarak kalır; localStorage temizlenmez.

Sınırlamalar:
- İleri al, aynı oturumda geri alınan çizgileri yeniden uygular. Yenileme sonrası undo/redo geçmişi sıfırlanır; kayıtlı çizimler kalır.
- Seçim düğmesi şimdilik kalem çizimini devre dışı bırakır. Gerçek lasso/nesne seçimi sonraki geliştirmedir.
- El aracı stylus ile sayfayı sürükler; mevcut parmak pinch zoom davranışı korunur.
