# Cihaz ölçüm kiti (yalnızca test)

`efnotes-cihaz-olcum.js` uygulamanın parçası değildir; uygulama bu dosyayı yüklemez.
Tabletteki Chrome'da, EFnotes web sürümü açıkken bir yer işaretiyle (bookmarklet) sayfaya eklenir ve
mevcut sistem / yamalı sistem / karo prototipini 6k–20k çizgide ölçer.

- Kit açılınca IndexedDB ve localStorage'a yazma kapatılır, uygulamanın `__ajFreeze` bayrağı açılır.
- Test çizgileri yalnızca bellekte, boş sayfalarda üretilir; bitince silinir ve sayfa yeniden yüklenir.
- Başta ve sonda kayıt özeti (salt okuma) karşılaştırılır; sonuç JSON'a yazılır.

Yer işareti URL'si (GitHub'dan yükler):

```
javascript:void(fetch('https://raw.githubusercontent.com/fatihegeli64-blip/ajanda-defter/refs/heads/claude/magical-shannon-mp8oqh/tools/olcum/efnotes-cihaz-olcum.js?'+Date.now()).then(r=>{if(!r.ok)throw r.status;return r.text()}).then(t=>(0,eval)(t)).catch(e=>alert('Kit yüklenemedi: '+e)))
```
