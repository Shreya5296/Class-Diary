import React, { useLayoutEffect, useRef, useState } from 'react';
import styles from './glowOrbs.module.css';

interface OrbPos {
  left: number;
  top: number;
  visible: boolean;
}

const ORB_SIZES = [190, 175, 165] as const;
const CARD_SEL = '[data-doodle-avoid], [class*="Card"], [class*="card"], [class*="tableCard"], [class*="tableWrapper"]';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function computeOrbPositions(layer: HTMLElement): OrbPos[] {
  const main = layer.closest('main');
  if (!main) return ORB_SIZES.map(() => ({ left: 0, top: 0, visible: false }));
  const lr = layer.getBoundingClientRect();
  const mr = main.getBoundingClientRect();
  const cards = Array.from(main.querySelectorAll<HTMLElement>(CARD_SEL))
    .filter((el) => el !== layer && !el.contains(layer) && !el.closest('[aria-hidden="true"]') && !el.closest('[role="dialog"]'))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left - lr.left, top: r.top - lr.top, right: r.right - lr.left, bottom: r.bottom - lr.top, width: r.width, height: r.height };
    })
    .filter((r) => r.width > 120 && r.height > 60)
    .sort((a, b) => a.top - b.top || a.left - b.left);

  if (cards.length === 0) return ORB_SIZES.map(() => ({ left: 0, top: 0, visible: false }));

  const lastCardBottom = Math.max(...cards.map((c) => c.bottom));
  const twoThirdsH = mr.height * 0.66;
  const maxCenterY = (radius: number) => Math.min(640 - radius, twoThirdsH - radius * 0.4, lastCardBottom - radius * 0.35);

  const c0 = cards[0];
  const c1 = cards.find((c, i) => i > 0 && Math.abs(c.left - c0.left) > 80) ?? cards[1];
  const c2 = cards.find((c, i) => i > 0 && c.top > c0.top + 60 && c.top < twoThirdsH);

  const centers: Array<[number, number] | null> = [
    c1
      ? [c0.right - 4, clamp(c0.bottom - 12, ORB_SIZES[0] * 0.4, maxCenterY(ORB_SIZES[0] / 2))]
      : [c0.left + c0.width * 0.62, clamp(c0.top + 14, 24, maxCenterY(ORB_SIZES[0] / 2))],
    c1
      ? [c1.right - 36, clamp(c1.bottom - 10, ORB_SIZES[1] * 0.4, maxCenterY(ORB_SIZES[1] / 2))]
      : [c0.right - 22, clamp(c0.top + Math.min(130, c0.height * 0.45), 32, maxCenterY(ORB_SIZES[1] / 2))],
    c2
      ? [c2.left + 16, clamp(c2.bottom - 16, 48, maxCenterY(ORB_SIZES[2] / 2))]
      : [c0.left + 18, clamp(c0.top + Math.min(120, c0.height * 0.5), 40, maxCenterY(ORB_SIZES[2] / 2))],
  ];

  return centers.map((pt, idx) => {
    const r = ORB_SIZES[idx] / 2;
    if (!pt || pt[1] > maxCenterY(r) + 1 || pt[1] < -r) {
      return { left: 0, top: 0, visible: false };
    }
    return { left: Math.round(pt[0] - r), top: Math.round(pt[1] - r), visible: true };
  });
}

export interface GlowOrbsProps {
  activeKey?: string;
}

export const GlowOrbs: React.FC<GlowOrbsProps> = ({ activeKey }) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [positions, setPositions] = useState<OrbPos[] | null>(null);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer || typeof window === 'undefined') return;
    const update = () => {
      const next = computeOrbPositions(layer);
      setPositions((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    let raf = 0;
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('resize', schedule);
    const main = layer.closest('main');
    const ro = typeof ResizeObserver !== 'undefined' && main ? new ResizeObserver(schedule) : null;
    if (ro && main) ro.observe(main);
    const mo = typeof MutationObserver !== 'undefined' && main ? new MutationObserver(schedule) : null;
    if (mo && main) mo.observe(main, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [activeKey]);

  const orbClasses = [styles.orb1, styles.orb2, styles.orb3] as const;

  return (
    <div ref={layerRef} className={styles.orbsLayer} aria-hidden="true" data-testid="glow-orbs">
      {orbClasses.map((cls, idx) => {
        const pos = positions?.[idx];
        const posStyle = pos
          ? pos.visible
            ? { left: `${pos.left}px`, top: `${pos.top}px` }
            : { display: 'none' }
          : undefined;
        return <span key={idx} className={`${styles.orb} ${cls}`} data-orb={idx + 1} style={posStyle} />;
      })}
    </div>
  );
};
