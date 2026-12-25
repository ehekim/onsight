import type { AspectRatioKey, Rect } from '../types';

export const PHI = (1 + Math.sqrt(5)) / 2; // 1.618033988749895

export const ASPECT_RATIO_ORDER: AspectRatioKey[] = [
  '4:3',
  '3:2',
  '16:9',
  '1:1',
  'phi',
];

export const ASPECT_RATIO_LABELS: Record<AspectRatioKey, string> = {
  '4:3': '4:3',
  '3:2': '3:2',
  '16:9': '16:9',
  '1:1': '1:1',
  phi: 'φ',
};

export function getLongToShortRatio(key: AspectRatioKey): number {
  switch (key) {
    case '4:3':
      return 4 / 3;
    case '3:2':
      return 3 / 2;
    case '16:9':
      return 16 / 9;
    case '1:1':
      return 1;
    case 'phi':
      return PHI;
  }
}

/**
 * Computes the centered crop rectangle inside a container (w x h)
 * while preserving the selected aspect ratio in either portrait or landscape.
 */
export function computeAspectRect(
  containerW: number,
  containerH: number,
  ratioKey: AspectRatioKey,
  preferLandscape?: boolean
): Rect {
  if (containerW <= 0 || containerH <= 0) {
    return { x: 0, y: 0, w: 0, h: 0 };
  }

  const longShort = getLongToShortRatio(ratioKey);
  const isLandscape =
    preferLandscape !== undefined ? preferLandscape : containerW >= containerH;

  const targetAspect =
    ratioKey === '1:1' ? 1 : isLandscape ? longShort : 1 / longShort;

  const containerAspect = containerW / containerH;

  let w: number;
  let h: number;

  if (containerAspect > targetAspect) {
    h = containerH;
    w = h * targetAspect;
  } else {
    w = containerW;
    h = w / targetAspect;
  }

  const x = (containerW - w) / 2;
  const y = (containerH - h) / 2;

  return { x, y, w, h };
}
