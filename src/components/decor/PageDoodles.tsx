import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DOODLE_IDS,
  DoodleId,
  DOODLE_SCALE,
  SIZE_STEPS,
  pickDoodleTilts,
  shuffleDoodles,
} from '../../auth/loginDoodleShuffle';
import { useVisibleDoodles } from './useVisibleDoodles';
import { StarDoodle } from '../../auth/doodles/StarDoodle';
import { CapDoodle } from '../../auth/doodles/CapDoodle';
import { BooksDoodle } from '../../auth/doodles/BooksDoodle';
import { BulbDoodle } from '../../auth/doodles/BulbDoodle';
import { BlockDoodle } from '../../auth/doodles/BlockDoodle';
import { CalendarDoodle } from '../../auth/doodles/CalendarDoodle';
import { ClockDoodle } from '../../auth/doodles/ClockDoodle';
import { PencilDoodle } from '../../auth/doodles/PencilDoodle';
import loginStyles from '../../auth/loginDoodles.module.css';
import styles from './pageDoodles.module.css';

const DOODLE_SVG: Record<DoodleId, React.ComponentType> = {
  star: StarDoodle,
  cap: CapDoodle,
  books: BooksDoodle,
  bulb: BulbDoodle,
  block: BlockDoodle,
  calendar: CalendarDoodle,
  clock: ClockDoodle,
  pencil: PencilDoodle,
};

const SLOT_CLASSES = [
  loginStyles.slot1,
  loginStyles.slot2,
  loginStyles.slot3,
  loginStyles.slot4,
  loginStyles.slot5,
  loginStyles.slot6,
  loginStyles.slot7,
  loginStyles.slot8,
] as const;

function defaultRandom(): number {
  const custom = (globalThis as { __v94DoodleRandom?: () => number }).__v94DoodleRandom;
  return custom ? custom() : Math.random();
}

interface PageDoodlesProps {
  count?: number;
  random?: () => number;
  recheckKey?: unknown;
}

/**
 * Shared scattered doodle layer reusing LoginDoodles slot geometry, guarded against clipping or card overlap.
 */
export const PageDoodles: React.FC<PageDoodlesProps> = ({ count = DOODLE_IDS.length, random, recheckKey }) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [seedTick, setSeedTick] = useState(0);

  useEffect(() => {
    const onSeed = () => setSeedTick((n) => n + 1);
    window.addEventListener('v94:doodle-seed', onSeed);
    return () => window.removeEventListener('v94:doodle-seed', onSeed);
  }, []);

  const layout = useMemo(() => {
    const rng = random ?? defaultRandom;
    const slotCount = Math.min(Math.max(count, 1), SLOT_CLASSES.length);
    const ids = shuffleDoodles(DOODLE_IDS, rng).slice(0, slotCount);
    const tilts = pickDoodleTilts(slotCount, rng);
    const sizes = shuffleDoodles(SIZE_STEPS, rng).slice(0, slotCount);
    return ids.map((id, idx) => ({
      id,
      tilt: tilts[idx],
      sizeStep: sizes[idx],
      scale: DOODLE_SCALE[id],
      slotClass: SLOT_CLASSES[idx],
      slotName: `slot${idx + 1}`,
    }));
  }, [count, random, seedTick]);

  useVisibleDoodles(layerRef, {
    edgeMargin: 28,
    maxCardOverlapRatio: 0,
    maxOverlappingDoodles: 0,
    recheckKey: `${seedTick}-${String(recheckKey ?? '')}`,
  });

  return (
    <div ref={layerRef} className={styles.pageLayer} aria-hidden="true" data-testid="page-doodles">
      {layout.map((item, idx) => {
        const Svg = DOODLE_SVG[item.id];
        const slotStyle = {
          '--base-rot': `${item.tilt}deg`,
          '--doodle-scale': String(item.scale),
          '--doodle-size-step': String(item.sizeStep),
        } as React.CSSProperties;
        return (
          <div
            key={`${item.id}-${idx}`}
            className={`${loginStyles.doodleFloat} ${item.slotClass}`}
            data-doodle={item.id}
            data-slot={item.slotName}
            data-doodle-hidden="false"
          >
            <div className={`${loginStyles.doodleInner} ${styles.doodleInner}`} style={slotStyle}>
              <Svg />
            </div>
          </div>
        );
      })}
    </div>
  );
};
