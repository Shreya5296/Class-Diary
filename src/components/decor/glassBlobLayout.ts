export type BlobTint = 'blue' | 'gold' | 'sky';

export interface BlobSpec {
  left: number;
  top: number;
  width: number;
  height: number;
  tint: BlobTint;
}

export interface ClipBoxSpec {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  blobs: BlobSpec[];
}

export interface MeasuredCard {
  left: number;
  top: number;
  width: number;
  height: number;
  tint?: BlobTint;
  isTableOnly?: boolean;
}

const INSET = 24;
const MAX_CARDS = 6;
const TINTS: readonly BlobTint[] = ['blue', 'gold', 'sky'];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function makeBlob(cardW: number, cardH: number, align: 'right' | 'left' | 'mid', vertical: 'mid' | 'top' | 'bottom', tint: BlobTint): BlobSpec {
  const maxW = Math.max(0, cardW - INSET * 2);
  const maxH = Math.max(0, cardH - INSET * 2);
  const targetW = clamp(Math.round(cardW * 0.36), 120, 180);
  const width = Math.min(targetW, maxW);
  const targetH = cardH >= 188 ? clamp(Math.round(cardH * 0.45), 120, 180) : maxH;
  const height = Math.min(targetH, maxH);

  let left = INSET;
  if (align === 'right') left = Math.max(INSET, cardW - INSET - width - Math.round((maxW - width) * 0.08));
  else if (align === 'mid') left = INSET + Math.round((maxW - width) / 2);
  else left = INSET + Math.round((maxW - width) * 0.08);

  let top = INSET;
  if (vertical === 'mid') top = INSET + Math.round((maxH - height) / 2);
  else if (vertical === 'bottom') top = Math.max(INSET, cardH - INSET - height - Math.round((maxH - height) * 0.06));
  else top = INSET + Math.round((maxH - height) * 0.06);

  return { left, top, width, height, tint };
}

export function buildCardClipBoxes(cards: MeasuredCard[], viewportWidth: number): ClipBoxSpec[] {
  if (viewportWidth < 640) return [];
  const eligible = cards
    .filter((c) => !c.isTableOnly && c.width >= 168 && c.height >= 88)
    .slice(0, MAX_CARDS);

  return eligible.map((c, idx) => {
    const primary = c.tint ?? TINTS[idx % TINTS.length];
    const secondary: BlobTint = primary === 'gold' ? 'sky' : primary === 'blue' ? 'sky' : 'gold';
    const blobs: BlobSpec[] = c.height < 210
      ? [makeBlob(c.width, c.height, idx % 2 === 0 ? 'right' : 'mid', 'mid', primary)]
      : [
          makeBlob(c.width, c.height, idx % 2 === 0 ? 'right' : 'left', 'top', primary),
          makeBlob(c.width, c.height, idx % 2 === 0 ? 'left' : 'right', 'bottom', secondary),
        ];
    return {
      id: `card-${idx}`,
      left: Math.round(c.left),
      top: Math.round(c.top),
      width: Math.round(c.width),
      height: Math.round(c.height),
      blobs: blobs.filter((b) => b.width > 0 && b.height > 0),
    };
  });
}
