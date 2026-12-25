export type GuideType =
  | 'thirds'
  | 'phi'
  | 'spiral'
  | 'triangles'
  | 'cross'
  | 'safe'
  | 'off';

export type AspectRatioKey = '4:3' | '3:2' | '16:9' | '1:1' | 'phi';

export type CaptureMode = 'clean' | 'lined';

/**
 * 0: Bottom-Right eye (↘)
 * 1: Bottom-Left eye  (↙)
 * 2: Top-Left eye     (↖)
 * 3: Top-Right eye    (↗)
 */
export type SpiralOrientation = 0 | 1 | 2 | 3;

export type TriangleFlip = 0 | 1;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GuideOption {
  id: GuideType;
  label: string;
  ariaLabel: string;
}

export interface CapturedPhoto {
  id: string;
  dataUrl: string;
  width: number;
  height: number;
  ratio: AspectRatioKey;
  mode: CaptureMode;
  guide: GuideType;
  timestamp: number;
  savedPath?: string;
}
