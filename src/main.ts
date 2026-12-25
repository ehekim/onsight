import './styles.css';
import type {
  AspectRatioKey,
  CapturedPhoto,
  CaptureMode,
  GuideType,
  Rect,
  SpiralOrientation,
  TriangleFlip,
} from './types';
import {
  ASPECT_RATIO_LABELS,
  ASPECT_RATIO_ORDER,
  computeAspectRect,
} from './math/ratios';
import {
  GUIDE_OPTIONS,
  renderAspectMask,
  renderCompositionGuide,
  SPIRAL_DIRECTION_GLYPHS,
} from './math/guides';
import { CameraController } from './camera/cameraController';
import {
  downloadCapturedPhoto,
  saveCapturedPhoto,
  shareCapturedPhoto,
} from './camera/storage';
import {
  playShutterClick,
  triggerShutterHaptic,
  triggerSubtleTapHaptic,
} from './audio/shutterFeedback';

interface AppState {
  guide: GuideType;
  spiralOrientation: SpiralOrientation;
  triangleFlip: TriangleFlip;
  ratio: AspectRatioKey;
  captureMode: CaptureMode;
  lastPhoto: CapturedPhoto | null;
  cameraReady: boolean;
  isCapturing: boolean;
}

const state: AppState = {
  guide: 'thirds',
  spiralOrientation: 0,
  triangleFlip: 0,
  ratio: '4:3',
  captureMode: 'clean',
  lastPhoto: null,
  cameraReady: false,
  isCapturing: false,
};

// DOM references
const guideStripEl = document.getElementById('guide-strip') as HTMLElement;
const stageEl = document.getElementById('viewfinder-stage') as HTMLElement;
const videoEl = document.getElementById('camera-video') as HTMLVideoElement;
const fallbackEl = document.getElementById('camera-fallback') as HTMLElement;
const fallbackTitleEl = document.getElementById('fallback-title') as HTMLElement;
const fallbackSubEl = document.getElementById('fallback-sub') as HTMLElement;
const btnRetryCamera = document.getElementById(
  'btn-retry-camera'
) as HTMLButtonElement;
const overlayCanvas = document.getElementById(
  'overlay-canvas'
) as HTMLCanvasElement;
const focusReticleEl = document.getElementById('focus-reticle') as HTMLElement;
const shutterFlashEl = document.getElementById('shutter-flash') as HTMLElement;

const modeCleanBtn = document.getElementById('mode-clean') as HTMLButtonElement;
const modeLinedBtn = document.getElementById('mode-lined') as HTMLButtonElement;

const btnThumb = document.getElementById('btn-thumb') as HTMLButtonElement;
const thumbImg = document.getElementById('thumb-img') as HTMLImageElement;
const thumbPlaceholder = document.getElementById(
  'thumb-placeholder'
) as HTMLElement;

const btnShutter = document.getElementById('btn-shutter') as HTMLButtonElement;
const btnRatio = document.getElementById('btn-ratio') as HTMLButtonElement;
const ratioValueEl = document.getElementById('ratio-value') as HTMLElement;
const ratioDotsEl = document.getElementById('ratio-dots') as HTMLElement;

const permissionSheetEl = document.getElementById(
  'permission-sheet'
) as HTMLElement;
const btnGrantPermission = document.getElementById(
  'btn-grant-permission'
) as HTMLButtonElement;

const lightboxEl = document.getElementById('lightbox') as HTMLElement;
const lightboxImg = document.getElementById('lightbox-img') as HTMLImageElement;
const lightboxMetaEl = document.getElementById('lightbox-meta') as HTMLElement;
const btnLightboxClose = document.getElementById(
  'btn-lightbox-close'
) as HTMLButtonElement;
const btnLightboxShare = document.getElementById(
  'btn-lightbox-share'
) as HTMLButtonElement;
const btnLightboxDownload = document.getElementById(
  'btn-lightbox-download'
) as HTMLButtonElement;

const toastEl = document.getElementById('toast') as HTMLElement;

const camera = new CameraController(videoEl);

let currentStageW = 0;
let currentStageH = 0;
let currentCropRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
let toastTimer: number | null = null;
let focusTimer: number | null = null;

function showToast(message: string): void {
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('is-visible');
    toastTimer = null;
  }, 1900);
}

/* =========================================================
   TOP BAR — Guide Selector
   ========================================================= */
function renderGuideStrip(): void {
  guideStripEl.innerHTML = '';

  for (const opt of GUIDE_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'guide-btn';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-label', opt.ariaLabel);
    btn.dataset.guide = opt.id;

    const isActive = state.guide === opt.id;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-selected', String(isActive));

    const labelSpan = document.createElement('span');
    labelSpan.textContent = opt.label;
    btn.appendChild(labelSpan);

    if (opt.id === 'spiral') {
      const glyph = document.createElement('span');
      glyph.className = 'guide-glyph';
      glyph.textContent = SPIRAL_DIRECTION_GLYPHS[state.spiralOrientation];
      btn.appendChild(glyph);
    }

    btn.addEventListener('click', () => {
      triggerSubtleTapHaptic();
      if (opt.id === 'spiral' && state.guide === 'spiral') {
        state.spiralOrientation = ((state.spiralOrientation + 1) %
          4) as SpiralOrientation;
      } else if (opt.id === 'triangles' && state.guide === 'triangles') {
        state.triangleFlip = ((state.triangleFlip + 1) % 2) as TriangleFlip;
      } else {
        state.guide = opt.id;
      }
      renderGuideStrip();
      drawOverlay();
    });

    guideStripEl.appendChild(btn);
  }
}

/* =========================================================
   BOTTOM BAR — Aspect Ratio & Capture Mode
   ========================================================= */
function renderRatioControl(): void {
  ratioValueEl.textContent = ASPECT_RATIO_LABELS[state.ratio];
  ratioDotsEl.innerHTML = '';
  for (const key of ASPECT_RATIO_ORDER) {
    const dot = document.createElement('span');
    dot.className = 'ratio-dot';
    if (key === state.ratio) {
      dot.classList.add('is-active');
    }
    ratioDotsEl.appendChild(dot);
  }
}

function renderCaptureMode(): void {
  const isClean = state.captureMode === 'clean';
  modeCleanBtn.classList.toggle('is-active', isClean);
  modeCleanBtn.setAttribute('aria-checked', String(isClean));
  modeLinedBtn.classList.toggle('is-active', !isClean);
  modeLinedBtn.setAttribute('aria-checked', String(!isClean));
}

function renderThumbnail(): void {
  if (!state.lastPhoto) {
    btnThumb.disabled = true;
    thumbImg.hidden = true;
    thumbPlaceholder.hidden = false;
    return;
  }
  btnThumb.disabled = false;
  thumbImg.src = state.lastPhoto.dataUrl;
  thumbImg.hidden = false;
  thumbPlaceholder.hidden = true;
}

/* =========================================================
   OVERLAY CANVAS — Soft Aspect Mask + Dual-Layer Guides
   ========================================================= */
function drawOverlay(): void {
  const rect = stageEl.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width));
  const h = Math.max(1, Math.floor(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 3);

  currentStageW = w;
  currentStageH = h;

  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (overlayCanvas.width !== targetW || overlayCanvas.height !== targetH) {
    overlayCanvas.width = targetW;
    overlayCanvas.height = targetH;
  }

  const ctx = overlayCanvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const crop = computeAspectRect(w, h, state.ratio);
  currentCropRect = crop;

  // 1. Soft semi-transparent #F4F1EA mask outside selected aspect ratio
  renderAspectMask(ctx, w, h, crop);

  // 2. Dual-layer contrast composition guide inside active crop frame
  renderCompositionGuide(ctx, crop, {
    guide: state.guide,
    spiralOrientation: state.spiralOrientation,
    triangleFlip: state.triangleFlip,
    lineScale: 1,
  });

  ctx.restore();
}

/* =========================================================
   CAMERA LIFECYCLE & TAP-TO-FOCUS
   ========================================================= */
function showFallback(title: string, subtitle: string): void {
  state.cameraReady = false;
  videoEl.classList.add('is-hidden');
  fallbackTitleEl.textContent = title;
  fallbackSubEl.textContent = subtitle;
  fallbackEl.hidden = false;
}

function hideFallback(): void {
  state.cameraReady = true;
  videoEl.classList.remove('is-hidden');
  fallbackEl.hidden = true;
}

async function initCamera(): Promise<void> {
  permissionSheetEl.hidden = true;
  const res = await camera.start();
  if (res.ok) {
    hideFallback();
    drawOverlay();
  } else {
    const sub =
      res.reason === 'permission_denied'
        ? 'Kamera izni reddedildi. Tarayıcı veya cihaz ayarlarından izin verebilirsiniz.'
        : 'Bu cihazda kamera erişimi bulunamadı veya başlatılamadı.';
    showFallback('Kamera bağlanamadı', sub);
    drawOverlay();
  }
}

async function checkPermissionAndStart(): Promise<void> {
  try {
    if (navigator.permissions && navigator.permissions.query) {
      const status = await navigator.permissions.query({
        name: 'camera' as PermissionName,
      });
      if (status.state === 'prompt') {
        permissionSheetEl.hidden = false;
        showFallback(
          'Kamera bağlanamadı',
          'Devam etmek için kamera izni gereklidir.'
        );
        return;
      }
    }
  } catch {
    // Permissions API not supported for 'camera' in all WebViews; start directly.
  }

  await initCamera();
}

function triggerFocusReticle(stageX: number, stageY: number): void {
  focusReticleEl.style.left = `${stageX}px`;
  focusReticleEl.style.top = `${stageY}px`;
  focusReticleEl.hidden = true;
  // Force animation restart
  void focusReticleEl.offsetWidth;
  focusReticleEl.hidden = false;

  if (focusTimer !== null) {
    window.clearTimeout(focusTimer);
  }
  focusTimer = window.setTimeout(() => {
    focusReticleEl.hidden = true;
    focusTimer = null;
  }, 640);
}

stageEl.addEventListener('pointerdown', (ev) => {
  if (!state.cameraReady) return;
  const bounds = stageEl.getBoundingClientRect();
  const x = ev.clientX - bounds.left;
  const y = ev.clientY - bounds.top;

  // Only focus inside active framed crop area
  const c = currentCropRect;
  if (x < c.x || x > c.x + c.w || y < c.y || y > c.y + c.h) {
    return;
  }

  triggerFocusReticle(x, y);
  const normX = x / Math.max(1, bounds.width);
  const normY = y / Math.max(1, bounds.height);
  camera.focusAndExposeAt(normX, normY);
});

/* =========================================================
   SHUTTER & CAPTURE
   ========================================================= */
function triggerFlashEffect(): void {
  shutterFlashEl.classList.remove('is-flashing');
  void shutterFlashEl.offsetWidth;
  shutterFlashEl.classList.add('is-flashing');
}

async function handleShutter(): Promise<void> {
  if (state.isCapturing) return;
  if (!state.cameraReady) {
    showToast('Kamera bağlı değil');
    return;
  }

  state.isCapturing = true;
  playShutterClick();
  triggerShutterHaptic();
  triggerFlashEffect();

  try {
    const captured = await camera.capture({
      ratioKey: state.ratio,
      mode: state.captureMode,
      guide: state.guide,
      spiralOrientation: state.spiralOrientation,
      triangleFlip: state.triangleFlip,
      stageW: currentStageW,
      stageH: currentStageH,
      visibleCropRect: currentCropRect,
    });

    const photo: CapturedPhoto = {
      id: `onsight-${Date.now()}`,
      dataUrl: captured.dataUrl,
      width: captured.width,
      height: captured.height,
      ratio: state.ratio,
      mode: state.captureMode,
      guide: state.guide,
      timestamp: Date.now(),
    };

    const saved = await saveCapturedPhoto(photo);
    photo.savedPath = saved.savedPath;

    state.lastPhoto = photo;
    renderThumbnail();

    const modeTag = state.captureMode === 'lined' ? 'Çizgili' : 'Temiz';
    showToast(`${saved.locationLabel} · ${modeTag} (${photo.width}×${photo.height})`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Fotoğraf kaydedilemedi';
    showToast(msg);
  } finally {
    state.isCapturing = false;
  }
}

/* =========================================================
   LIGHTBOX (Last Photo View / Share / Download)
   ========================================================= */
function openLightbox(): void {
  if (!state.lastPhoto) return;
  const p = state.lastPhoto;
  lightboxImg.src = p.dataUrl;
  const modeLabel = p.mode === 'lined' ? 'Çizgili' : 'Temiz';
  lightboxMetaEl.textContent = `${ASPECT_RATIO_LABELS[p.ratio]} · ${modeLabel} · ${p.width}×${p.height}`;
  lightboxEl.hidden = false;
}

function closeLightbox(): void {
  lightboxEl.hidden = true;
}

/* =========================================================
   EVENT WIRING
   ========================================================= */
modeCleanBtn.addEventListener('click', () => {
  triggerSubtleTapHaptic();
  state.captureMode = 'clean';
  renderCaptureMode();
});

modeLinedBtn.addEventListener('click', () => {
  triggerSubtleTapHaptic();
  state.captureMode = 'lined';
  renderCaptureMode();
});

btnRatio.addEventListener('click', () => {
  triggerSubtleTapHaptic();
  const idx = ASPECT_RATIO_ORDER.indexOf(state.ratio);
  state.ratio = ASPECT_RATIO_ORDER[(idx + 1) % ASPECT_RATIO_ORDER.length];
  renderRatioControl();
  drawOverlay();
});

btnShutter.addEventListener('click', () => {
  void handleShutter();
});

btnThumb.addEventListener('click', openLightbox);
btnLightboxClose.addEventListener('click', closeLightbox);
btnLightboxShare.addEventListener('click', () => {
  if (state.lastPhoto) {
    void shareCapturedPhoto(state.lastPhoto);
  }
});
btnLightboxDownload.addEventListener('click', () => {
  if (state.lastPhoto) {
    downloadCapturedPhoto(state.lastPhoto);
  }
});

btnRetryCamera.addEventListener('click', () => {
  void initCamera();
});

btnGrantPermission.addEventListener('click', () => {
  void initCamera();
});

// Keep overlay and aspect ratio exact on resize & device rotation
const resizeObserver = new ResizeObserver(() => {
  drawOverlay();
});
resizeObserver.observe(stageEl);

window.addEventListener('orientationchange', () => {
  window.setTimeout(drawOverlay, 80);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    camera.stop();
  } else if (permissionSheetEl.hidden) {
    void initCamera();
  }
});

// Initial render
renderGuideStrip();
renderRatioControl();
renderCaptureMode();
renderThumbnail();
drawOverlay();
void checkPermissionAndStart();
