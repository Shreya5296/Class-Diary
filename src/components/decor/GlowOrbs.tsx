import React, { useLayoutEffect, useRef, useState } from 'react';
import styles from './glowOrbs.module.css';
import { BlobTint, ClipBoxSpec, MeasuredCard, buildCardClipBoxes } from './glassBlobLayout';

const CARD_SEL = '[data-glass-card], .glassCard';

const TINT_CLS: Record<BlobTint, string> = {
  blue: styles.tintBlue,
  gold: styles.tintGold,
  sky: styles.tintSky,
};

function measureCards(layer: HTMLElement): ClipBoxSpec[] {
  const main = layer.closest('main');
  if (!main) return [];
  const lr = layer.getBoundingClientRect();
  const cardEls = Array.from(main.querySelectorAll<HTMLElement>(CARD_SEL))
    .filter((el) => !el.closest('[role="dialog"]') && !el.closest('[aria-hidden="true"]') && !el.closest('aside'));

  const measured: MeasuredCard[] = cardEls
    .map((el) => {
      const r = el.getBoundingClientRect();
      const tintAttr = el.getAttribute('data-card-tint') as BlobTint | null;
      const isTableOnly = Boolean(el.closest('[class*="tableCard"], [class*="tableWrapper"]') || el.querySelector('table'));
      return {
        left: r.left - lr.left,
        top: r.top - lr.top,
        width: r.width,
        height: r.height,
        tint: tintAttr ?? undefined,
        isTableOnly,
      };
    })
    .filter((c) => c.width > 0 && c.height > 0);

  return buildCardClipBoxes(measured, window.innerWidth);
}

export interface GlowOrbsProps {
  activeKey?: string;
}

export const GlowOrbs: React.FC<GlowOrbsProps> = ({ activeKey }) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<ClipBoxSpec[]>([]);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer || typeof window === 'undefined') return;

    const update = () => {
      const next = measureCards(layer);
      setBoxes((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };

    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('resize', schedule);
    const main = layer.closest('main');
    const ro = typeof ResizeObserver !== 'undefined' && main ? new ResizeObserver(schedule) : null;
    if (ro && main) {
      ro.observe(main);
      main.querySelectorAll<HTMLElement>(CARD_SEL).forEach((el) => ro.observe(el));
    }
    const mo = typeof MutationObserver !== 'undefined' && main ? new MutationObserver(schedule) : null;
    if (mo && main) mo.observe(main, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [activeKey]);

  return (
    <div ref={layerRef} className={styles.cardsLayer} aria-hidden="true" data-testid="glow-orbs">
      {boxes.map((box) => (
        <div
          key={box.id}
          className={styles.clipBox}
          data-glass-clip={box.id}
          style={{ left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` }}
        >
          {box.blobs.map((b, i) => (
            <span
              key={i}
              className={`${styles.blob} ${TINT_CLS[b.tint]}`}
              data-glass-blob="true"
              style={{ left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
};
