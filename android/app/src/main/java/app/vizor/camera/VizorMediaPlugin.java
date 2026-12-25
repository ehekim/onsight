package app.vizor.camera;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

@CapacitorPlugin(name = "VizorMedia")
public class VizorMediaPlugin extends Plugin {

    @PluginMethod
    public void saveToGallery(PluginCall call) {
        String base64 = call.getString("base64");
        String fileName = call.getString("fileName", "ONSIGHT_" + System.currentTimeMillis() + ".jpg");
        String album = call.getString("album", "OnSight");

        if (base64 == null || base64.isEmpty()) {
            call.reject("Missing base64 image payload");
            return;
        }

        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                values.put(
                    MediaStore.Images.Media.RELATIVE_PATH,
                    Environment.DIRECTORY_DCIM + File.separator + album
                );
                values.put(MediaStore.Images.Media.IS_PENDING, 1);

                Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("MediaStore insert returned null");
                    return;
                }

                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) {
                        call.reject("Unable to open output stream");
                        return;
                    }
                    out.write(bytes);
                    out.flush();
                }

                values.clear();
                values.put(MediaStore.Images.Media.IS_PENDING, 0);
                resolver.update(uri, values, null, null);

                JSObject result = new JSObject();
                result.put("uri", uri.toString());
                result.put("path", "DCIM/" + album + "/" + fileName);
                call.resolve(result);
            } else {
                File dcim = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DCIM);
                File albumDir = new File(dcim, album);
                if (!albumDir.exists() && !albumDir.mkdirs()) {
                    call.reject("Unable to create DCIM/" + album);
                    return;
                }
                File outFile = new File(albumDir, fileName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }
                JSObject result = new JSObject();
                result.put("uri", Uri.fromFile(outFile).toString());
                result.put("path", outFile.getAbsolutePath());
                call.resolve(result);
            }
        } catch (Exception ex) {
            call.reject("Failed to save image to DCIM/" + album + ": " + ex.getMessage(), ex);
        }
    }
}
