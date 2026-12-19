# Cihazda deneme adımları (bilgisayar gerekmez)

Bu adımlar Redmi Pad'de (Chrome ve EFnotes APK) ve iPhone'da (Safari) yapılabilir. Masaüstü testleri
gerçek cihaz yerine geçmez; aşağıdaki maddeler cihazda ayrıca denenmelidir.

## 0. Önce yedek
Uygulamada **Ayarlar → Yedekleme** ile tam yedek alın ve dosyayı bir yere kaydedin (ör. Google Drive).

## 1. Hangi sürüm nerede?
- **Web sürümü** (GitHub Pages): main'e gönderildikten birkaç dakika sonra güncellenir. Sayfayı kapatıp yeniden açın.
  Güncel olup olmadığını anlamak için: adres çubuğuna `view-source:` yazamıyorsanız sorun değil; aşağıdaki 3. adımdaki
  silme denemesi yeni davranışı gösterir.
- **Yüklü APK**: sürüm numarası artırılmadığı için mevcut APK kendini **güncellemez**. Yeni APK'yı denemek için
  GitHub → Actions → en son "Android APK" çalışması (main) → **Artifacts → Efnotes-apk** indirin (zip içinden
  Efnotes.apk çıkar). Kurmadan önce yedek aldığınızdan emin olun.

## 2. Temel kontrol (5 dk)
1. Yoğun bir sayfa açın (en çok yazının olduğu sayfa).
2. Kalemle birkaç satır yazın → çizgiler kalemin ucunda, basınç doğru mu?
3. Silgi ile birkaç yer silin → **PDF arka planı silinmemeli**, yalnızca yazı.
4. Geri al (undo) ×3, yinele (redo) ×3 → her adım doğru görünüyor mu?
5. Kement ile bir grup çizgi seçin, taşıyın, bırakın; sonra geri alın.
6. Sayfa çevirin, geri gelin → son yazdıklarınız duruyor mu?

## 3. Ani kapanma (en önemli)
1. Yoğun sayfada bir yeri silin.
2. Kalemi kaldırır kaldırmaz uygulamayı **son uygulamalar listesinden kaydırarak kapatın**.
3. Yeniden açın → silme duruyor mu? (Önceki sürümde yoğun sayfada bu durumda son silme kaybolabiliyordu.)
4. Aynısını yazma, undo ve kement taşıma için tekrarlayın.
5. Arka plana alıp (ana ekran tuşu) 1 dk bekleyip açın → her şey yerinde mi?

## 4. Yakınlaştırma (çökme şikâyeti)
1. Yoğun sayfada iki parmakla hızlıca %400–1000 yakınlaştırın.
2. Görüntü netleşmeden hemen kaydırın, yine yakınlaştırın, uzaklaştırın; 30 sn boyunca sürdürün.
3. Uygulama kapandı mı? Kapandıysa: kaçıncı saniyede, hangi sayfada, sayfada yaklaşık kaç yazı vardı — not edin.
   Not: bu çökmenin nedeni masaüstünde tekrar üretilemedi; cihaz sonucu çok önemli.

## 5. Deneysel karo motoru (isteğe bağlı, yalnızca web sürümü)
- Açmak: web adresinin sonuna `?karo=1` ekleyip açın. Kapatmak: `?karo=0`.
- 4. adımı tekrarlayın; netleşme hızı ve kapanma olup olmadığını karşılaştırın.
- Karo açıkken ölçüm kitini çalıştırmayın (ikisi aynı katmanı kullanır).

## 6. Sorun olursa
- Yazı yaması kaynaklı görüntü hatası şüphesi: web sürümünde adres çubuğuna
  `javascript:localStorage.setItem('efnotes-inkpatch','0');location.reload()` yazın (yamayı kapatır).
  Geri açmak: aynı komutta `'0'` yerine `'1'`.
- Main'in önceki hali `yedek/main-2026-12-19` dalında saklıdır; geri dönüş gerekirse söylemeniz yeterli.

## 7. Ölçüm kiti
Ayrıntılar: [README.md](README.md). Yer işaretini Chrome'da ekleyip web sürümü açıkken çalıştırın; sonuç JSON'unu
paylaşın. Kit kayıtlara yazmaz.
