import React, { useMemo } from 'react';
import {
  DOODLE_IDS,
  DoodleId,
  DOODLE_SCALE,
  SIZE_STEPS,
  pickDoodleTilts,
  shuffleDoodles,
} from '../../auth/loginDoodleShuffle';
import { StarDoodle } from '../../auth/doodles/StarDoodle';
import { CapDoodle } from '../../auth/doodles/CapDoodle';
import { BooksDoodle } from '../../auth/doodles/BooksDoodle';
import { BulbDoodle } from '../../auth/doodles/BulbDoodle';
import { BlockDoodle } from '../../auth/doodles/BlockDoodle';
import { CalendarDoodle } from '../../auth/doodles/CalendarDoodle';
import { ClockDoodle } from '../../auth/doodles/ClockDoodle';
import { PencilDoodle } from '../../auth/doodles/PencilDoodle';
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

const SLOT_CLASSES = [styles.slot1, styles.slot2, styles.slot3, styles.slot4] as const;

export interface PageDoodlesProps {
  count?: 3 | 4;
  random?: () => number;
}

/**
 * Shared decorative doodle band for spacious content pages (e.g. Settings).
 * Reuses login doodle glyphs, sizes, scales and safe tilts in an empty lower band.
 */
export const PageDoodles: React.FC<PageDoodlesProps> = ({ count = 4, random = Math.random }) => {
  const layout = useMemo(() => {
    const ids = shuffleDoodles(DOODLE_IDS, random).slice(0, count);
    const tilts = pickDoodleTilts(count, random);
    const sizes = shuffleDoodles(SIZE_STEPS, random).slice(0, count);
    return ids.map((id, idx) => ({
      id,
      tilt: tilts[idx],
      sizeStep: sizes[idx],
      scale: DOODLE_SCALE[id],
      slotClass: SLOT_CLASSES[idx],
    }));
  }, [count, random]);

  return (
    <div className={styles.bottomBand} aria-hidden="true" data-testid="page-doodles">
      {layout.map((item, idx) => {
        const Svg = DOODLE_SVG[item.id];
        const slotStyle = {
          '--base-rot': `${item.tilt}deg`,
          '--doodle-scale': String(item.scale),
          '--doodle-size-step': String(item.sizeStep),
        } as React.CSSProperties;
        return (
          <div key={`${item.id}-${idx}`} className={`${styles.doodleSlot} ${item.slotClass}`} data-doodle={item.id} style={slotStyle}>
            <div className={styles.doodleInner}>
              <Svg />
            </div>
          </div>
        );
      })}
    </div>
  );
};
