import type {
  GuideOption,
  GuideType,
  Rect,
  SpiralOrientation,
  TriangleFlip,
} from '../types';
import { PHI } from './ratios';

export const GUIDE_OPTIONS: GuideOption[] = [
  { id: 'thirds', label: '3:3', ariaLabel: 'Üçler Kuralı' },
  { id: 'phi', label: 'φ', ariaLabel: 'Altın Oran Grid' },
  { id: 'spiral', label: 'Spiral', ariaLabel: 'Fibonacci Sarmalı (4 yön)' },
  { id: 'triangles', label: 'Triangles', ariaLabel: 'Altın Üçgen' },
  { id: 'cross', label: 'Cross', ariaLabel: 'Merkez Çarpı' },
  { id: 'safe', label: 'Safe', ariaLabel: 'Güvenli Kenar' },
  { id: 'off', label: 'Off', ariaLabel: 'Çizgisiz' },
];

export const SPIRAL_DIRECTION_GLYPHS: Record<SpiralOrientation, string> = {
  0: '↘',
  1: '↙',
  2: '↖',
  3: '↗',
};

export interface GuideRenderOptions {
  guide: GuideType;
  spiralOrientation: SpiralOrientation;
  triangleFlip: TriangleFlip;
  /** Scale multiplier for line thickness (1 for screen CSS px, higher for full-res export) */
  lineScale?: number;
}

/**
 * Dual-layer contrast stroke:
 * 1) Subtle warm-charcoal contour underlay (legible over bright highlights / #EAE5D9)
 * 2) Crisp warm off-white core hairline (legible over deep shadows)
 */
function strokeDualLayer(
  ctx: CanvasRenderingContext2D,
  drawPath: (c: CanvasRenderingContext2D) => void,
  lineScale: number,
  coreWidth = 1.05
): void {
  const s = Math.max(0.75, lineScale);

  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  // Layer 1: Dark graphite contour / shadow
  ctx.beginPath();
  drawPath(ctx);
  ctx.strokeStyle = 'rgba(22, 20, 17, 0.46)';
  ctx.lineWidth = (coreWidth + 1.55) * s;
  ctx.stroke();

  // Layer 2: Crisp semi-transparent off-white core
  ctx.beginPath();
  drawPath(ctx);
  ctx.strokeStyle = 'rgba(252, 250, 245, 0.88)';
  ctx.lineWidth = coreWidth * s;
  ctx.stroke();

  ctx.restore();
}

/**
 * Renders the active composition guide cleanly inside `rect`.
 * Used identically for both the live viewfinder overlay and burned-in photo export.
 */
export function renderCompositionGuide(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  options: GuideRenderOptions
): void {
  const { guide, spiralOrientation, triangleFlip, lineScale = 1 } = options;

  if (guide === 'off' || rect.w <= 2 || rect.h <= 2) {
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  switch (guide) {
    case 'thirds':
      drawThirds(ctx, rect, lineScale);
      break;
    case 'phi':
      drawPhiGrid(ctx, rect, lineScale);
      break;
    case 'spiral':
      drawGoldenSpiral(ctx, rect, spiralOrientation, lineScale);
      break;
    case 'triangles':
      drawGoldenTriangles(ctx, rect, triangleFlip, lineScale);
      break;
    case 'cross':
      drawCenterCross(ctx, rect, lineScale);
      break;
    case 'safe':
      drawSafeMargins(ctx, rect, lineScale);
      break;
  }

  ctx.restore();
}

function drawThirds(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  lineScale: number
): void {
  strokeDualLayer(
    ctx,
    (c) => {
      const x1 = r.x + r.w / 3;
      const x2 = r.x + (2 * r.w) / 3;
      const y1 = r.y + r.h / 3;
      const y2 = r.y + (2 * r.h) / 3;

      c.moveTo(x1, r.y);
      c.lineTo(x1, r.y + r.h);

      c.moveTo(x2, r.y);
      c.lineTo(x2, r.y + r.h);

      c.moveTo(r.x, y1);
      c.lineTo(r.x + r.w, y1);

      c.moveTo(r.x, y2);
      c.lineTo(r.x + r.w, y2);
    },
    lineScale
  );
}

/**
 * Golden Ratio Grid (Phi Grid): 1 : 0.618 : 1
 * Division ratios: 1 / (1 + φ) ≈ 0.381966 and φ / (1 + φ) ≈ 0.618034
 */
function drawPhiGrid(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  lineScale: number
): void {
  const minor = 1 / (1 + PHI); // 0.38196601125
  const major = PHI / (1 + PHI); // 0.61803398875

  strokeDualLayer(
    ctx,
    (c) => {
      const x1 = r.x + r.w * minor;
      const x2 = r.x + r.w * major;
      const y1 = r.y + r.h * minor;
      const y2 = r.y + r.h * major;

      c.moveTo(x1, r.y);
      c.lineTo(x1, r.y + r.h);

      c.moveTo(x2, r.y);
      c.lineTo(x2, r.y + r.h);

      c.moveTo(r.x, y1);
      c.lineTo(r.x + r.w, y1);

      c.moveTo(r.x, y2);
      c.lineTo(r.x + r.w, y2);
    },
    lineScale
  );
}

/**
 * Exact C1-continuous Fibonacci / Golden Spiral using proportional 1/φ
 * subdivision. Becomes exact circular quarter-arcs at φ aspect ratio
 * (both landscape and portrait) and fits any ratio seamlessly.
 *
 * Orientations:
 * 0: Eye in Bottom-Right (↘)
 * 1: Eye in Bottom-Left  (↙)
 * 2: Eye in Top-Left     (↖)
 * 3: Eye in Top-Right    (↗)
 */
function drawGoldenSpiral(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  orientation: SpiralOrientation,
  lineScale: number
): void {
  const isPortrait = r.h > r.w;
  const flipX = orientation === 1 || orientation === 2;
  const flipY = orientation === 2 || orientation === 3;

  // Map canonical [0..1]x[0..1] (where canonical eye sits at bottom-right ~0.7236, 0.7236)
  // into rect coordinates. In portrait, transpose u/v so the major sweep aligns with the long edge.
  const mapPoint = (u: number, v: number): [number, number] => {
    const nx = isPortrait ? v : u;
    const ny = isPortrait ? u : v;
    const fx = flipX ? 1 - nx : nx;
    const fy = flipY ? 1 - ny : ny;
    return [r.x + fx * r.w, r.y + fy * r.h];
  };

  // Precompute 10 golden-ratio quarter-ellipse arcs in canonical [0..1]x[0..1]
  const points: Array<[number, number]> = [];
  let bx = 0;
  let by = 0;
  let bw = 1;
  let bh = 1;

  const invPhi = 1 / PHI; // 0.61803398875
  const arcs = 10;
  const stepsPerArc = 36;

  for (let i = 0; i < arcs; i++) {
    const dir = i % 4;
    let cx = 0;
    let cy = 0;
    let rx = 0;
    let ry = 0;
    let startA = 0;
    let endA = 0;

    if (dir === 0) {
      // Cut left piece of width bw / φ
      const cutW = bw * invPhi;
      cx = bx + cutW;
      cy = by + bh;
      rx = cutW;
      ry = bh;
      startA = Math.PI;
      endA = 1.5 * Math.PI;
      bx += cutW;
      bw -= cutW;
    } else if (dir === 1) {
      // Cut top piece of height bh / φ
      const cutH = bh * invPhi;
      cx = bx;
      cy = by + cutH;
      rx = bw;
      ry = cutH;
      startA = 1.5 * Math.PI;
      endA = 2 * Math.PI;
      by += cutH;
      bh -= cutH;
    } else if (dir === 2) {
      // Cut right piece of width bw / φ
      const cutW = bw * invPhi;
      cx = bx + bw - cutW;
      cy = by;
      rx = cutW;
      ry = bh;
      startA = 0;
      endA = 0.5 * Math.PI;
      bw -= cutW;
    } else {
      // Cut bottom piece of height bh / φ
      const cutH = bh * invPhi;
      cx = bx + bw;
      cy = by + bh - cutH;
      rx = bw;
      ry = cutH;
      startA = 0.5 * Math.PI;
      endA = Math.PI;
      bh -= cutH;
    }

    const startStep = i === 0 ? 0 : 1;
    for (let s = startStep; s <= stepsPerArc; s++) {
      const t = s / stepsPerArc;
      const a = startA + t * (endA - startA);
      const u = cx + rx * Math.cos(a);
      const v = cy + ry * Math.sin(a);
      points.push(mapPoint(u, v));
    }
  }

  strokeDualLayer(
    ctx,
    (c) => {
      if (points.length === 0) return;
      c.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) {
        c.lineTo(points[i][0], points[i][1]);
      }
    },
    lineScale,
    1.1
  );
}

/**
 * Golden Triangles: main diagonal + two perpendicular altitudes
 * dropped from the opposite corners.
 */
function drawGoldenTriangles(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  flip: TriangleFlip,
  lineScale: number
): void {
  const denom = r.w * r.w + r.h * r.h;
  if (denom === 0) return;

  strokeDualLayer(
    ctx,
    (c) => {
      if (flip === 0) {
        // Main diagonal: bottom-left -> top-right
        c.moveTo(r.x, r.y + r.h);
        c.lineTo(r.x + r.w, r.y);

        // Altitude from top-left (0, 0) to diagonal
        const t1 = (r.h * r.h) / denom;
        const fx1 = r.x + t1 * r.w;
        const fy1 = r.y + r.h - t1 * r.h;
        c.moveTo(r.x, r.y);
        c.lineTo(fx1, fy1);

        // Altitude from bottom-right (w, h) to diagonal
        const t2 = (r.w * r.w) / denom;
        const fx2 = r.x + t2 * r.w;
        const fy2 = r.y + r.h - t2 * r.h;
        c.moveTo(r.x + r.w, r.y + r.h);
        c.lineTo(fx2, fy2);
      } else {
        // Main diagonal: top-left -> bottom-right
        c.moveTo(r.x, r.y);
        c.lineTo(r.x + r.w, r.y + r.h);

        // Altitude from bottom-left (0, h) to diagonal
        const t1 = (r.h * r.h) / denom;
        const fx1 = r.x + t1 * r.w;
        const fy1 = r.y + t1 * r.h;
        c.moveTo(r.x, r.y + r.h);
        c.lineTo(fx1, fy1);

        // Altitude from top-right (w, 0) to diagonal
        const t2 = (r.w * r.w) / denom;
        const fx2 = r.x + t2 * r.w;
        const fy2 = r.y + t2 * r.h;
        c.moveTo(r.x + r.w, r.y);
        c.lineTo(fx2, fy2);
      }
    },
    lineScale
  );
}

/**
 * Precision optical center crosshair with open center gap and subtle edge midpoint ticks.
 */
function drawCenterCross(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  lineScale: number
): void {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const minSide = Math.min(r.w, r.h);
  const arm = minSide * 0.085;
  const gap = minSide * 0.016;
  const tick = minSide * 0.025;

  strokeDualLayer(
    ctx,
    (c) => {
      // Center reticle arms with open center
      c.moveTo(cx - arm, cy);
      c.lineTo(cx - gap, cy);
      c.moveTo(cx + gap, cy);
      c.lineTo(cx + arm, cy);

      c.moveTo(cx, cy - arm);
      c.lineTo(cx, cy - gap);
      c.moveTo(cx, cy + gap);
      c.lineTo(cx, cy + arm);

      // Subtle edge midpoint ticks
      c.moveTo(cx, r.y);
      c.lineTo(cx, r.y + tick);
      c.moveTo(cx, r.y + r.h - tick);
      c.lineTo(cx, r.y + r.h);

      c.moveTo(r.x, cy);
      c.lineTo(r.x + tick, cy);
      c.moveTo(r.x + r.w - tick, cy);
      c.lineTo(r.x + r.w, cy);
    },
    lineScale
  );
}

/**
 * Safe margins: 90% action-safe hairline + 80% title-safe corner brackets.
 */
function drawSafeMargins(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  lineScale: number
): void {
  const insetOuterX = r.w * 0.05;
  const insetOuterY = r.h * 0.05;
  const insetInnerX = r.w * 0.1;
  const insetInnerY = r.h * 0.1;
  const bracket = Math.min(r.w, r.h) * 0.045;

  strokeDualLayer(
    ctx,
    (c) => {
      // Outer 90% action-safe rectangle
      c.rect(
        r.x + insetOuterX,
        r.y + insetOuterY,
        r.w - insetOuterX * 2,
        r.h - insetOuterY * 2
      );

      // Inner 80% title-safe corner brackets
      const ix1 = r.x + insetInnerX;
      const iy1 = r.y + insetInnerY;
      const ix2 = r.x + r.w - insetInnerX;
      const iy2 = r.y + r.h - insetInnerY;

      // Top-left
      c.moveTo(ix1, iy1 + bracket);
      c.lineTo(ix1, iy1);
      c.lineTo(ix1 + bracket, iy1);

      // Top-right
      c.moveTo(ix2 - bracket, iy1);
      c.lineTo(ix2, iy1);
      c.lineTo(ix2, iy1 + bracket);

      // Bottom-right
      c.moveTo(ix2, iy2 - bracket);
      c.lineTo(ix2, iy2);
      c.lineTo(ix2 - bracket, iy2);

      // Bottom-left
      c.moveTo(ix1 + bracket, iy2);
      c.lineTo(ix1, iy2);
      c.lineTo(ix1, iy2 - bracket);
    },
    lineScale
  );
}

/**
 * Renders the soft semi-transparent #F4F1EA aspect ratio mask outside the active crop rectangle,
 * plus a razor-thin frame boundary hairline.
 */
export function renderAspectMask(
  ctx: CanvasRenderingContext2D,
  stageW: number,
  stageH: number,
  cropRect: Rect
): void {
  const eps = 0.5;
  const hasTopBottom = cropRect.y > eps;
  const hasLeftRight = cropRect.x > eps;

  if (!hasTopBottom && !hasLeftRight) {
    return;
  }

  ctx.save();
  ctx.fillStyle = 'rgba(244, 241, 234, 0.86)';

  if (hasTopBottom) {
    ctx.fillRect(0, 0, stageW, cropRect.y);
    ctx.fillRect(
      0,
      cropRect.y + cropRect.h,
      stageW,
      stageH - (cropRect.y + cropRect.h)
    );
  }

  if (hasLeftRight) {
    ctx.fillRect(0, cropRect.y, cropRect.x, cropRect.h);
    ctx.fillRect(
      cropRect.x + cropRect.w,
      cropRect.y,
      stageW - (cropRect.x + cropRect.w),
      cropRect.h
    );
  }

  // Crisp 1px graphite frame hairline around the active crop window
  ctx.strokeStyle = 'rgba(31, 29, 26, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    Math.round(cropRect.x) + 0.5,
    Math.round(cropRect.y) + 0.5,
    Math.round(cropRect.w) - 1,
    Math.round(cropRect.h) - 1
  );

  ctx.restore();
}
