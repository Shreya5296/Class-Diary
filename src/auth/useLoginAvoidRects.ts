import { useLayoutEffect, useRef, useState } from 'react';
import { DOODLE_SPECS, DoodlePlacement, getFallbackLayout } from './loginDoodleSpecs';
import { Area, Rect, arePlacementsSafe, placeDoodles } from './loginDoodlePlacement';

const getTier = (w: number) => (w <= 480 ? 'phone' : w <= 900 ? 'tablet' : 'wide');

function sampleSafeLayout(random: () => number, area: Area, avoid: Rect[]): DoodlePlacement[] {
  try {
    const placed = placeDoodles(random, area, avoid, DOODLE_SPECS);
    if (area.width > 900 && placed.length < 2) return getFallbackLayout(area.width);
    return placed;
  } catch {
    return getFallbackLayout(area.width);
  }
}

export function useLoginAvoidRects(random: () => number = Math.random, isVisible: boolean = true) {
  const layerRef = useRef<HTMLDivElement>(null);
  const logoRowRef = useRef<HTMLDivElement>(null);
  const taglineRef = useRef<HTMLParagraphElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const isBrowser = typeof window !== 'undefined';
  const [placements, setPlacements] = useState<DoodlePlacement[]>(() => (isBrowser ? [] : getFallbackLayout(1280)));
  const [isMeasured, setIsMeasured] = useState(!isBrowser);
  const placementsRef = useRef<DoodlePlacement[]>(placements);
  const tierRef = useRef<string>('');

  useLayoutEffect(() => {
    if (!isVisible) return;
    const measure = (): { area: Area; avoid: Rect[] } | null => {
      const layer = layerRef.current;
      if (!layer) return null;
      const lr = layer.getBoundingClientRect();
      if (lr.width <= 0 || lr.height <= 0) return null;
      const avoid: Rect[] = [];
      for (const ref of [logoRowRef, taglineRef, cardRef]) {
        const el = ref.current;
        if (!el) continue;
        const r = el.getBoundingClientRect();
        avoid.push({ left: r.left - lr.left, top: r.top - lr.top, right: r.right - lr.left, bottom: r.bottom - lr.top });
      }
      return { area: { width: lr.width, height: lr.height }, avoid };
    };

    const initial = measure();
    if (initial) {
      const next = sampleSafeLayout(random, initial.area, initial.avoid);
      placementsRef.current = next;
      tierRef.current = getTier(initial.area.width);
      setPlacements(next);
      setIsMeasured(true);
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const m = measure();
        if (!m) return;
        const nextTier = getTier(m.area.width);
        if (nextTier === tierRef.current && arePlacementsSafe(placementsRef.current, m.area, m.avoid)) return;
        const next = sampleSafeLayout(random, m.area, m.avoid);
        placementsRef.current = next;
        tierRef.current = nextTier;
        setPlacements(next);
      }, 200);
    };

    window.addEventListener('resize', onResize);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [random, isVisible]);

  return { layerRef, logoRowRef, taglineRef, cardRef, placements, isMeasured };
}
