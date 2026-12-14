package com.efnotes.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Efnotes: defterlerin tabletteki bir klasöre dosya olarak yazılması.
 * Klasörü kullanıcı Android'in kendi klasör seçicisiyle seçer; izin kalıcı tutulur.
 * Uygulama silinip yeniden kurulursa aynı klasör yeniden seçilince dosyalar okunabilir.
 * Yalnızca seçilen klasörün içindeki dosyalarla (alt klasörsüz) çalışır.
 */
@CapacitorPlugin(name = "Klasor")
public class KlasorPlugin extends Plugin {
    private static final String PREF = "efnotes_klasor", KEY = "uri";
    private static final int RW = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private final Map<String, String> ids = new HashMap<>();

    private ContentResolver cr() { return getContext().getContentResolver(); }
    private SharedPreferences prefs() { return getContext().getSharedPreferences(PREF, 0); }

    private Uri tree() {
        String s = prefs().getString(KEY, null);
        return s == null ? null : Uri.parse(s);
    }

    private boolean izinVar(Uri t) {
        if (t == null) return false;
        for (UriPermission p : cr().getPersistedUriPermissions()) {
            if (p.getUri().equals(t) && p.isReadPermission() && p.isWritePermission()) return true;
        }
        return false;
    }

    private Uri kok(Uri t) {
        return DocumentsContract.buildDocumentUriUsingTree(t, DocumentsContract.getTreeDocumentId(t));
    }

    private String ad(Uri t) {
        try (Cursor c = cr().query(kok(t), new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) {}
        return "Klasör";
    }

    private JSArray listeYukle(Uri t) {
        ids.clear();
        JSArray a = new JSArray();
        Uri ch = DocumentsContract.buildChildDocumentsUriUsingTree(t, DocumentsContract.getTreeDocumentId(t));
        String[] cols = {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_SIZE, DocumentsContract.Document.COLUMN_LAST_MODIFIED,
            DocumentsContract.Document.COLUMN_MIME_TYPE
        };
        try (Cursor c = cr().query(ch, cols, null, null, null)) {
            while (c != null && c.moveToNext()) {
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(4))) continue;
                String id = c.getString(0), n = c.getString(1);
                ids.put(n, id);
                JSObject o = new JSObject();
                o.put("ad", n);
                o.put("boyut", c.isNull(2) ? 0 : c.getLong(2));
                o.put("tarih", c.isNull(3) ? 0 : c.getLong(3));
                a.put(o);
            }
        }
        return a;
    }

    private Uri izinliKok() throws Exception {
        Uri t = tree();
        if (!izinVar(t)) throw new Exception("Klasör izni yok");
        return t;
    }

    private Uri cocuk(String name, boolean olustur) throws Exception {
        Uri t = izinliKok();
        String id = ids.get(name);
        if (id == null) { listeYukle(t); id = ids.get(name); }
        if (id != null) return DocumentsContract.buildDocumentUriUsingTree(t, id);
        if (!olustur) return null;
        Uri u = DocumentsContract.createDocument(cr(), kok(t), "application/octet-stream", name);
        if (u == null) throw new Exception("Dosya oluşturulamadı");
        ids.put(name, DocumentsContract.getDocumentId(u));
        return u;
    }

    private static String hata(Exception e, String yedek) {
        return e.getMessage() == null ? yedek : e.getMessage();
    }

    @PluginMethod
    public void sec(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(RW | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        // Seçici doğrudan Belgeler/Efnotes/Defterler klasöründe açılır (kullanıcı yalnızca "Bu klasörü kullan" der)
        String bas = call.getString("baslangic");
        if (bas != null && !bas.isEmpty()) {
            try { i.putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse(bas)); } catch (Exception ignored) {}
        }
        startActivityForResult(call, i, "secildi");
    }

    @ActivityCallback
    private void secildi(PluginCall call, ActivityResult r) {
        if (call == null) return;
        if (r.getResultCode() != Activity.RESULT_OK || r.getData() == null || r.getData().getData() == null) {
            call.reject("Vazgeçildi", "CANCELED");
            return;
        }
        Uri u = r.getData().getData();
        try {
            cr().takePersistableUriPermission(u, RW);
        } catch (Exception e) {
            call.reject("Klasöre izin alınamadı");
            return;
        }
        Uri old = tree();
        if (old != null && !old.equals(u)) {
            try { cr().releasePersistableUriPermission(old, RW); } catch (Exception ignored) {}
        }
        prefs().edit().putString(KEY, u.toString()).apply();
        ids.clear();
        JSObject o = new JSObject();
        o.put("ad", ad(u));
        call.resolve(o);
    }

    @PluginMethod
    public void durum(PluginCall call) {
        Uri t = tree();
        boolean v = izinVar(t);
        JSObject o = new JSObject();
        o.put("var", v);
        if (v) o.put("ad", ad(t));
        call.resolve(o);
    }

    @PluginMethod
    public void birak(PluginCall call) {
        Uri t = tree();
        if (t != null) { try { cr().releasePersistableUriPermission(t, RW); } catch (Exception ignored) {} }
        prefs().edit().remove(KEY).apply();
        ids.clear();
        call.resolve();
    }

    @PluginMethod
    public void liste(PluginCall call) {
        try {
            JSObject o = new JSObject();
            o.put("dosyalar", listeYukle(izinliKok()));
            call.resolve(o);
        } catch (Exception e) {
            call.reject(hata(e, "Klasör okunamadı"));
        }
    }

    /** ad, veri (metin ya da base64), b64, ekle (sona ekle; yoksa dosyanın içeriği değiştirilir) */
    @PluginMethod
    public void yaz(PluginCall call) {
        String n = call.getString("ad");
        String v = call.getString("veri", "");
        boolean b64 = Boolean.TRUE.equals(call.getBoolean("b64", false));
        boolean ekle = Boolean.TRUE.equals(call.getBoolean("ekle", false));
        if (n == null || n.isEmpty()) { call.reject("Dosya adı yok"); return; }
        byte[] data = b64 ? Base64.decode(v, Base64.DEFAULT) : v.getBytes(StandardCharsets.UTF_8);
        Exception son = null;
        for (int deneme = 0; deneme < 2; deneme++) {
            try {
                Uri u = cocuk(n, true);
                try (OutputStream os = cr().openOutputStream(u, ekle ? "wa" : "wt")) {
                    if (os == null) throw new Exception("Dosyaya yazılamadı");
                    os.write(data);
                    os.flush();
                }
                call.resolve();
                return;
            } catch (Exception e) {
                son = e;
                ids.clear();   // dosya dışarıdan silinmiş olabilir: liste yenilenip bir kez daha denenir
            }
        }
        call.reject(hata(son, "Dosyaya yazılamadı"));
    }

    /** kaynak dosyanın adını hedef yapar; hedef varsa önce silinir (yarım kalan yazma eski dosyayı bozmasın) */
    @PluginMethod
    public void tasi(PluginCall call) {
        String k = call.getString("kaynak"), h = call.getString("hedef");
        try {
            Uri s = cocuk(k, false);
            if (s == null) { call.reject("Dosya bulunamadı", "YOK"); return; }
            Uri d = cocuk(h, false);
            Uri yedek = null;
            String yedekAd = null;
            if (d != null) {
                yedekAd = h + ".yedek-" + System.currentTimeMillis();
                yedek = DocumentsContract.renameDocument(cr(), d, yedekAd);
                if (yedek == null) {
                    call.reject("Hedef dosya güvenli biçimde taşınamadı", "TASI");
                    return;
                }
                ids.remove(h);
                ids.put(yedekAd, DocumentsContract.getDocumentId(yedek));
            }
            Uri r = DocumentsContract.renameDocument(cr(), s, h);
            if (r == null) {
                if (yedek != null) {
                    Uri geri = DocumentsContract.renameDocument(cr(), yedek, h);
                    if (geri != null) { ids.remove(h); ids.put(h, DocumentsContract.getDocumentId(geri)); }
                }
                ids.remove(k);
                ids.clear();
                call.reject("Dosya taşınamadı", "TASI");
                return;
            }
            ids.remove(k);
            ids.put(h, DocumentsContract.getDocumentId(r));
            if (yedek != null) {
                try { DocumentsContract.deleteDocument(cr(), yedek); } catch (Exception ignored) {}
                ids.remove(yedekAd);
            }
            call.resolve();
        } catch (Exception e) {
            ids.clear();
            call.reject(hata(e, "Dosya taşınamadı"));
        }
    }

    /** ad, konum, uzunluk: dosyanın bir parçasını base64 olarak döndürür */
    @PluginMethod
    public void oku(PluginCall call) {
        String n = call.getString("ad");
        long konum = call.getLong("konum", 0L);
        int uz = Math.max(1, Math.min(call.getInt("uzunluk", 524288), 2 * 1024 * 1024));
        try {
            Uri u = cocuk(n, false);
            if (u == null) { call.reject("Dosya bulunamadı", "YOK"); return; }
            try (InputStream is = cr().openInputStream(u)) {
                if (is == null) throw new Exception("Dosya açılamadı");
                long kalan = konum;
                while (kalan > 0) { long k = is.skip(kalan); if (k <= 0) break; kalan -= k; }
                byte[] buf = new byte[uz];
                int t = 0;
                while (t < uz) { int r = is.read(buf, t, uz - t); if (r < 0) break; t += r; }
                JSObject o = new JSObject();
                o.put("veri", Base64.encodeToString(buf, 0, t, Base64.NO_WRAP));
                o.put("n", t);
                call.resolve(o);
            }
        } catch (Exception e) {
            call.reject(hata(e, "Dosya okunamadı"));
        }
    }

    @PluginMethod
    public void sil(PluginCall call) {
        String n = call.getString("ad");
        try {
            Uri u = cocuk(n, false);
            if (u != null) DocumentsContract.deleteDocument(cr(), u);
            ids.remove(n);
            call.resolve();
        } catch (Exception e) {
            ids.clear();
            call.reject(hata(e, "Dosya silinemedi"));
        }
    }
}
