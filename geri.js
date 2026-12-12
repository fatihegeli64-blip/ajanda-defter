/* Efnotes: Android geri tuşu ve geri hareketi (yalnızca APK'da)
   Sıra: açık pencere/menü kapanır → kenar paneli, okuma ve odak modu kapanır → defterden kütüphaneye dönülür →
   kütüphanede seçim, arama ya da klasörden bir adım geri → en sonda uygulama arka plana alınır (kapanmaz, notlar yerinde kalır).
   Kütüphanenin en üstündeyken geri hareketi Android'in kendi "ana ekrana dönüş" animasyonuyla çalışır. */
(function () {
  'use strict';
  const C = window.Capacitor;
  const G = (C && C.isNativePlatform && C.isNativePlatform() && C.isPluginAvailable && C.isPluginAvailable('Geri') && C.registerPlugin) ? C.registerPlugin('Geri') : (window.__ajGeriMock || null);
  // köprü açılışta hazır değilse bir kez daha denenir
  if (!G) { if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && !window.__ajGeriRetry) { window.__ajGeriRetry = 1; setTimeout(() => { const s = document.createElement('script'); s.src = 'geri.js?r=' + Date.now(); document.head.appendChild(s); }, 1200); } return; }

  // Üstte açılabilen pencereler, menüler ve paneller
  const OVL = ['#ajCloudPop', '#ajKlasorPop', '#ajMenu', '#ajMoodPick', '.aj-ie', '.aj-sh', '.aj-sm', '.aj-back', '#ajCP', '#ajModal', '#ajSet', '#ajExp', '#ajPO', '#ajAP', '#ajPg', '#ajPlan', '#ajStk', 'body > .aj-pages', '#ajMore', '#ajInsMenu', '#penPopover'];
  const CLOSE_TXT = /^(kapat|vazgeç|iptal|geri|✕|×|x)$/i;
  const L = () => window.ajandaLib;
  const body = () => document.body;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const vis = el => {
    if (!el || !el.isConnected || el.hidden) return false;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05;
  };
  const zOf = el => { let z = 0; for (let e = el; e && e !== document.body; e = e.parentElement) { const v = parseInt(getComputedStyle(e).zIndex, 10); if (!isNaN(v)) z = Math.max(z, v); } return z; };

  function topOverlay() {
    const list = [];
    OVL.forEach(sel => document.querySelectorAll(sel).forEach(el => { if (vis(el) && !list.includes(el)) list.push(el); }));
    if (!list.length) return null;
    list.sort((a, b) => (zOf(b) - zOf(a)) || ((a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? 1 : -1));
    return list[0];
  }

  function closeButton(el) {
    const bs = [...el.querySelectorAll('[data-close],[data-x],button,[role=button]')].filter(vis);
    const named = b => b.hasAttribute('data-close') || b.hasAttribute('data-x') || CLOSE_TXT.test((b.getAttribute('aria-label') || '').trim()) || CLOSE_TXT.test((b.textContent || '').trim());
    return bs.find(b => b.hasAttribute('data-close') || b.hasAttribute('data-x') || /^kapat$/i.test((b.getAttribute('aria-label') || '').trim()))
      || bs.find(named) || null;
  }

  const fire = (t, type) => {
    const E = type.startsWith('pointer') && window.PointerEvent ? PointerEvent : MouseEvent;
    t.dispatchEvent(new E(type, { bubbles: true, cancelable: true, composed: true, pointerType: 'touch', isPrimary: true }));
  };

  // Pencereyi kapat: önce kapat/vazgeç düğmesi, sonra arka plana dokunma, sonra pencerenin dışına dokunma
  async function closeOverlay(el) {
    const gone = async () => { await sleep(80); return !vis(el); };
    const b = closeButton(el);
    if (b) { b.click(); if (await gone()) return true; }
    fire(el, 'pointerdown'); fire(el, 'mousedown'); fire(el, 'pointerup'); fire(el, 'click');
    if (await gone()) return true;
    fire(document.documentElement, 'pointerdown'); fire(document.documentElement, 'mousedown');
    if (await gone()) return true;
    if (el.classList.contains('open')) { el.classList.remove('open'); if (await gone()) return true; }
    if (el.id === 'penPopover') { el.hidden = true; return true; }
    return false;
  }

  // Ekrandaki modlar (kenar paneli, okuma, odak)
  function modeStep() {
    const b = body();
    if (b.classList.contains('side-open')) { const s = document.getElementById('ajSideBtn'); if (s) { s.click(); return true; } }
    if (b.classList.contains('reading')) { const r = document.getElementById('ajReadExit'); if (r) { r.click(); return true; } }
    if (b.classList.contains('focus')) { const f = document.getElementById('ajFocusExit'); if (f) { f.click(); return true; } }
    return false;
  }

  const libOpen = () => body().classList.contains('aj-lib-open');
  const atRoot = () => libOpen() && !topOverlay() && !(L() && L().canBack && L().canBack());

  let busy = false;
  async function onBack() {
    if (busy) return; busy = true;
    try {
      const el = topOverlay();
      if (el) { if (await closeOverlay(el)) return; }
      if (!libOpen() && modeStep()) return;
      if (!libOpen()) { const lb = document.getElementById('ajLibBtn'); if (lb) { lb.click(); return; } }
      if (L() && L().back && L().back()) return;
      G.arkaPlan().catch(() => {});
    } catch (e) { console.warn('geri', e); }
    finally { busy = false; sync(); }
  }

  // Kütüphanenin en üstündeyken geri işini Android'e bırak: sistemin geri animasyonu görünür
  let lastOn = null, queued = false;
  function sync() {
    if (queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false;
      let on = true; try { on = !atRoot(); } catch (_) {}
      if (on !== lastOn) { lastOn = on; G.ayarla({ aktif: on }).catch(() => {}); }
    });
  }

  G.addListener('geri', onBack);
  // 'style' izlenmez: yazarken ve kaydırırken her karede değişir, APK'da gereksiz yük oluyordu.
  // Pencereler çoğunlukla dokunuşla açıldığı için dokunuştan sonra da bir kez bakılır.
  new MutationObserver(sync).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  const later = () => { setTimeout(sync, 80); setTimeout(sync, 450); };
  document.addEventListener('click', later, true);
  document.addEventListener('pointerup', e => { if (e.pointerType !== 'pen') later(); }, true);
  document.addEventListener('visibilitychange', sync);
  sync();
  window.ajandaGeri = { back: onBack, atRoot, topOverlay, closeButton };
})();
