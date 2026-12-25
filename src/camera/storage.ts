import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { CapturedPhoto } from '../types';

interface VizorMediaPlugin {
  saveToGallery(options: {
    base64: string;
    fileName: string;
    album: string;
  }): Promise<{ uri: string; path: string }>;
}

const VizorMedia = registerPlugin<VizorMediaPlugin>('VizorMedia');

function buildFileName(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const h = pad(d.getHours());
  const min = pad(d.getMinutes());
  const s = pad(d.getSeconds());
  return `ONSIGHT_${y}${m}${day}_${h}${min}${s}.jpg`;
}

function stripDataUrlPrefix(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

export interface SavePhotoResult {
  savedPath: string;
  locationLabel: string;
}

/**
 * Saves the photo to DCIM/OnSight on Android (via native MediaStore plugin or Filesystem fallback),
 * or caches it cleanly on Web so the user can view/share/download immediately.
 */
export async function saveCapturedPhoto(
  photo: CapturedPhoto
): Promise<SavePhotoResult> {
  const fileName = buildFileName(photo.timestamp);
  const base64 = stripDataUrlPrefix(photo.dataUrl);

  if (Capacitor.isNativePlatform()) {
    // Primary path: native Android MediaStore (DCIM/OnSight, instant gallery indexing, Android 10-15 safe)
    try {
      const res = await VizorMedia.saveToGallery({
        base64,
        fileName,
        album: 'OnSight',
      });
      return {
        savedPath: res.uri || res.path,
        locationLabel: 'DCIM/OnSight',
      };
    } catch {
      // Fallback: Capacitor Filesystem directly to DCIM/OnSight
      const path = `DCIM/OnSight/${fileName}`;
      const written = await Filesystem.writeFile({
        path,
        data: base64,
        directory: Directory.ExternalStorage,
        recursive: true,
      });
      return {
        savedPath: written.uri,
        locationLabel: 'DCIM/OnSight',
      };
    }
  }

  // Web / Desktop mode: keep in memory & download on demand
  return {
    savedPath: fileName,
    locationLabel: 'Tarayıcı',
  };
}

export async function shareCapturedPhoto(photo: CapturedPhoto): Promise<void> {
  const fileName = buildFileName(photo.timestamp);

  if (Capacitor.isNativePlatform()) {
    try {
      let fileUri = photo.savedPath;
      if (!fileUri || !fileUri.startsWith('file://')) {
        const temp = await Filesystem.writeFile({
          path: fileName,
          data: stripDataUrlPrefix(photo.dataUrl),
          directory: Directory.Cache,
        });
        fileUri = temp.uri;
      }
      await Share.share({
        title: 'OnSight',
        url: fileUri,
      });
      return;
    } catch {
      // Fall through
    }
  }

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      const res = await fetch(photo.dataUrl);
      const blob = await res.blob();
      const file = new File([blob], fileName, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'OnSight' });
        return;
      }
    } catch {
      // User cancelled or unsupported
      return;
    }
  }

  downloadCapturedPhoto(photo);
}

export function downloadCapturedPhoto(photo: CapturedPhoto): void {
  const fileName = buildFileName(photo.timestamp);
  const a = document.createElement('a');
  a.href = photo.dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
