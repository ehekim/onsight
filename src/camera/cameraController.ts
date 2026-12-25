import type {
  AspectRatioKey,
  CaptureMode,
  GuideType,
  Rect,
  SpiralOrientation,
  TriangleFlip,
} from '../types';
import { computeAspectRect } from '../math/ratios';
import { renderCompositionGuide } from '../math/guides';

export interface CameraStartResult {
  ok: boolean;
  reason?: 'permission_denied' | 'no_device' | 'insecure_context' | 'unknown';
  message?: string;
}

export interface CaptureOptions {
  ratioKey: AspectRatioKey;
  mode: CaptureMode;
  guide: GuideType;
  spiralOrientation: SpiralOrientation;
  triangleFlip: TriangleFlip;
  stageW: number;
  stageH: number;
  visibleCropRect: Rect;
}

export interface CaptureResult {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  focusMode?: string[];
  exposureMode?: string[];
  pointsOfInterest?: boolean;
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  focusMode?: string;
  exposureMode?: string;
  pointsOfInterest?: Array<{ x: number; y: number }>;
}

declare class ImageCapture {
  constructor(track: MediaStreamTrack);
  takePhoto(): Promise<Blob>;
}

export class CameraController {
  private videoEl: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private videoTrack: MediaStreamTrack | null = null;

  constructor(videoEl: HTMLVideoElement) {
    this.videoEl = videoEl;
  }

  public isActive(): boolean {
    return (
      this.stream !== null &&
      this.videoTrack !== null &&
      this.videoTrack.readyState === 'live'
    );
  }

  public async start(): Promise<CameraStartResult> {
    this.stop();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      return {
        ok: false,
        reason: 'insecure_context',
        message: 'Kamera API bu ortamda kullanılamıyor.',
      };
    }

    const constraintsList: MediaStreamConstraints[] = [
      {
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 3840 },
          height: { ideal: 2160 },
        },
      },
      {
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      },
      {
        audio: false,
        video: true,
      },
    ];

    let lastError: unknown = null;

    for (const constraints of constraintsList) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        this.stream = stream;
        this.videoTrack = stream.getVideoTracks()[0] ?? null;
        this.videoEl.srcObject = stream;
        await this.videoEl.play();
        return { ok: true };
      } catch (err) {
        lastError = err;
        const name = (err as DOMException)?.name;
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          return {
            ok: false,
            reason: 'permission_denied',
            message: 'Kamera izni verilmedi.',
          };
        }
        if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          return {
            ok: false,
            reason: 'no_device',
            message: 'Bu cihazda kullanılabilir kamera bulunamadı.',
          };
        }
      }
    }

    return {
      ok: false,
      reason: 'unknown',
      message:
        lastError instanceof Error
          ? lastError.message
          : 'Kamera başlatılamadı.',
    };
  }

  public stop(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
    }
    this.stream = null;
    this.videoTrack = null;
    this.videoEl.srcObject = null;
  }

  /**
   * Requests focus & exposure metering at normalized viewfinder coordinates (0..1, 0..1).
   */
  public async focusAndExposeAt(normX: number, normY: number): Promise<void> {
    if (!this.videoTrack) return;

    const x = Math.min(1, Math.max(0, normX));
    const y = Math.min(1, Math.max(0, normY));

    try {
      const caps = (
        this.videoTrack.getCapabilities
          ? this.videoTrack.getCapabilities()
          : {}
      ) as ExtendedMediaTrackCapabilities;

      const advanced: ExtendedMediaTrackConstraintSet = {};

      if (caps.focusMode && caps.focusMode.length > 0) {
        if (caps.focusMode.includes('single-shot')) {
          advanced.focusMode = 'single-shot';
        } else if (caps.focusMode.includes('continuous')) {
          advanced.focusMode = 'continuous';
        }
      }

      if (caps.exposureMode && caps.exposureMode.length > 0) {
        if (caps.exposureMode.includes('single-shot')) {
          advanced.exposureMode = 'single-shot';
        } else if (caps.exposureMode.includes('continuous')) {
          advanced.exposureMode = 'continuous';
        }
      }

      if (caps.pointsOfInterest) {
        advanced.pointsOfInterest = [{ x, y }];
      }

      if (Object.keys(advanced).length > 0) {
        await this.videoTrack.applyConstraints({
          advanced: [advanced as MediaTrackConstraintSet],
        });
      }
    } catch {
      // Many browsers/devices silently reject partial focus constraints; keep smooth UX.
    }
  }

  /**
   * Captures the active frame at full available sensor resolution, cropped accurately
   * to the selected aspect ratio, and composites the active guide only when mode === 'lined'.
   */
  public async capture(options: CaptureOptions): Promise<CaptureResult> {
    if (!this.isActive() || !this.videoTrack) {
      throw new Error('Kamera aktif değil.');
    }

    let sourceBitmap: ImageBitmap | HTMLVideoElement = this.videoEl;
    let srcW = this.videoEl.videoWidth;
    let srcH = this.videoEl.videoHeight;

    // Prefer native full-resolution still capture when ImageCapture is supported
    if (typeof ImageCapture !== 'undefined') {
      try {
        const ic = new ImageCapture(this.videoTrack);
        const photoBlob = await ic.takePhoto();
        const bitmap = await createImageBitmap(photoBlob);
        sourceBitmap = bitmap;
        srcW = bitmap.width;
        srcH = bitmap.height;
      } catch {
        // Fallback smoothly to live video frame
        sourceBitmap = this.videoEl;
        srcW = this.videoEl.videoWidth;
        srcH = this.videoEl.videoHeight;
      }
    }

    if (srcW <= 0 || srcH <= 0) {
      throw new Error('Geçerli kamera karesi alınamadı.');
    }

    // Match the exact orientation of the viewfinder stage so portrait/landscape framing is preserved
    const preferLandscape = options.stageW >= options.stageH;
    const crop = computeAspectRect(srcW, srcH, options.ratioKey, preferLandscape);

    const outW = Math.max(1, Math.round(crop.w));
    const outH = Math.max(1, Math.round(crop.h));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas oluşturulamadı.');
    }

    ctx.drawImage(
      sourceBitmap,
      crop.x,
      crop.y,
      crop.w,
      crop.h,
      0,
      0,
      outW,
      outH
    );

    if (sourceBitmap instanceof ImageBitmap) {
      sourceBitmap.close();
    }

    if (options.mode === 'lined' && options.guide !== 'off') {
      const refMinSide = Math.max(
        180,
        Math.min(options.visibleCropRect.w, options.visibleCropRect.h)
      );
      const lineScale = Math.min(outW, outH) / refMinSide;

      renderCompositionGuide(
        ctx,
        { x: 0, y: 0, w: outW, h: outH },
        {
          guide: options.guide,
          spiralOrientation: options.spiralOrientation,
          triangleFlip: options.triangleFlip,
          lineScale,
        }
      );
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('JPEG oluşturulamadı.'));
        },
        'image/jpeg',
        0.95
      );
    });

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

    return {
      dataUrl,
      blob,
      width: outW,
      height: outH,
    };
  }
}
