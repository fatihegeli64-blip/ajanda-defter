package com.efnotes.app;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/*
 * Android'den gelen dosyalar ve kısayollar:
 *  - "Şununla aç → Efnotes" (PDF) ve "Paylaş → Efnotes" (PDF / fotoğraf): dosya uygulamanın geçici klasörüne kopyalanır,
 *    yolu uygulamaya "incoming" olayıyla bildirilir (büyük PDF'ler köprüden geçmez, uygulama dosyayı doğrudan okur).
 *  - Simgeye uzun basma kısayolları: efnotes://kisayol/<ad>
 */
@CapacitorPlugin(name = "Incoming")
public class IncomingPlugin extends Plugin {
    private static final String HANDLED = "efnotes_handled";

    @Override
    public void load() {
        handle(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        handle(intent);
    }

    private File dir() {
        File d = new File(getContext().getCacheDir(), "incoming");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    @SuppressWarnings("deprecation")
    private void handle(Intent intent) {
        if (intent == null || intent.getBooleanExtra(HANDLED, false)) return;
        String action = intent.getAction();
        if (action == null) return;
        final List<Uri> uris = new ArrayList<>();
        final String type = intent.getType();
        if (Intent.ACTION_VIEW.equals(action)) {
            Uri d = intent.getData();
            if (d == null) return;
            if ("efnotes".equals(d.getScheme())) {
                intent.putExtra(HANDLED, true);
                JSObject o = new JSObject();
                o.put("kind", "shortcut");
                o.put("name", d.getLastPathSegment());
                notifyListeners("incoming", o, true);
                return;
            }
            uris.add(d);
        } else if (Intent.ACTION_SEND.equals(action)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> l = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) uris.addAll(l);
        } else {
            return;
        }
        if (uris.isEmpty()) return;
        intent.putExtra(HANDLED, true);
        final ContentResolver cr = getContext().getContentResolver();
        final File dir = dir();
        new Thread(() -> {
            int i = 0;
            for (Uri u : uris) {
                i++;
                try {
                    String name = displayName(cr, u);
                    String mime = cr.getType(u);
                    if (mime == null || mime.isEmpty() || "application/octet-stream".equals(mime)) mime = guess(name, type);
                    File out = new File(dir, System.currentTimeMillis() + "-" + i + "-" + safe(name));
                    InputStream in = cr.openInputStream(u);
                    if (in == null) throw new Exception("Dosya okunamadı");
                    try {
                        OutputStream os = new FileOutputStream(out);
                        try {
                            byte[] b = new byte[65536];
                            int n;
                            while ((n = in.read(b)) > 0) os.write(b, 0, n);
                        } finally {
                            os.close();
                        }
                    } finally {
                        in.close();
                    }
                    JSObject o = new JSObject();
                    o.put("kind", "file");
                    o.put("path", out.getAbsolutePath());
                    o.put("name", name);
                    o.put("mime", mime);
                    o.put("count", uris.size());
                    notifyListeners("incoming", o, true);
                } catch (Exception e) {
                    JSObject o = new JSObject();
                    o.put("kind", "error");
                    o.put("message", String.valueOf(e.getMessage()));
                    notifyListeners("incoming", o, true);
                }
            }
        }).start();
    }

    // Uygulama dosyayı aldıktan sonra geçici kopya silinir (yalnızca kendi klasöründeki dosyalar)
    @PluginMethod
    public void remove(PluginCall call) {
        String p = call.getString("path");
        try {
            if (p != null) {
                File f = new File(p);
                if (f.getCanonicalPath().startsWith(dir().getCanonicalPath() + File.separator)) f.delete();
            }
        } catch (Exception e) {
            // önemsiz: geçici dosya Android tarafından da temizlenir
        }
        call.resolve();
    }

    private static String displayName(ContentResolver cr, Uri u) {
        String name = null;
        if ("content".equals(u.getScheme())) {
            Cursor c = null;
            try {
                c = cr.query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null);
                if (c != null && c.moveToFirst()) name = c.getString(0);
            } catch (Exception e) {
                name = null;
            } finally {
                if (c != null) c.close();
            }
        }
        if (name == null || name.isEmpty()) name = u.getLastPathSegment();
        if (name == null || name.isEmpty()) name = "dosya";
        return name;
    }

    private static String guess(String name, String type) {
        String n = name == null ? "" : name.toLowerCase();
        if (n.endsWith(".pdf")) return "application/pdf";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".heic")) return "image/heic";
        return type != null ? type : "application/octet-stream";
    }

    private static String safe(String name) {
        String s = name.replaceAll("[^A-Za-z0-9._ \\-çğıöşüÇĞİÖŞÜ]", "_");
        return s.length() > 80 ? s.substring(s.length() - 80) : s;
    }
}
