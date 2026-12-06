import { DoodleKey } from './loginDoodleSpecs';

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Area {
  width: number;
  height: number;
}

export function getRotatedBox(left: number, top: number, w: number, h: number, rotDeg: number): Rect {
  const cx = left + w / 2;
  const cy = top + h / 2;
  const rad = (Math.abs(rotDeg) * Math.PI) / 180;
  const rw = w * Math.cos(rad) + h * Math.sin(rad);
  const rh = w * Math.sin(rad) + h * Math.cos(rad);
  return { left: cx - rw / 2, top: cy - rh / 2, right: cx + rw / 2, bottom: cy + rh / 2 };
}

export function getExtremeBox(
  left: number, top: number, w: number, h: number, rotDeg: number, floatDist: number, key: DoodleKey
): Rect {
  let maxRot = Math.abs(rotDeg) + 2;
  let scale = 1;
  let hoverUp = 0;
  let hoverX = 0;
  if (key === 'star') { scale = 1.15; maxRot = 45; }
  else if (key === 'cap') { hoverUp = 18; maxRot = Math.abs(rotDeg) + 15; }
  else if (key === 'block') { hoverUp = 12; scale = 1.07; }
  else if (key === 'books') { maxRot = Math.abs(rotDeg) + 6; hoverX = 4; }
  else if (key === 'calendar') { maxRot = Math.abs(rotDeg) + 7; }
  else if (key === 'pencil') { maxRot = Math.abs(rotDeg) + 6; hoverX = 3; }

  const box = getRotatedBox(left, top, w * scale, h * scale, Math.min(45, maxRot));
  const dw = (w * (scale - 1)) / 2;
  const dh = (h * (scale - 1)) / 2;
  return {
    left: box.left - dw - hoverX,
    top: box.top - dh - floatDist - hoverUp,
    right: box.right + dw + hoverX,
    bottom: box.bottom + dh + hoverX,
  };
}

export function boxDistance(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.left - a.right, a.left - b.right);
  const dy = Math.max(0, b.top - a.bottom, a.top - b.bottom);
  return Math.hypot(dx, dy);
}
