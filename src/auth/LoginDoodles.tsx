import React, { useRef, useState } from 'react';
import styles from './loginDoodles.module.css';
import motion from './loginDoodleMotion.module.css';
import { useVisibleDoodles } from '../components/decor/useVisibleDoodles';
import {
  DOODLE_IDS,
  DOODLE_SCALE,
  SIZE_STEPS,
  DoodleId,
  pickDoodleTilts,
  shuffleDoodles,
} from './loginDoodleShuffle';
import { StarDoodle } from './doodles/StarDoodle';
import { CapDoodle } from './doodles/CapDoodle';
import { BooksDoodle } from './doodles/BooksDoodle';
import { BulbDoodle } from './doodles/BulbDoodle';
import { BlockDoodle } from './doodles/BlockDoodle';
import { CalendarDoodle } from './doodles/CalendarDoodle';
import { ClockDoodle } from './doodles/ClockDoodle';
import { PencilDoodle } from './doodles/PencilDoodle';

const DOODLE_MAP: Record<DoodleId, { hover: string; Comp: React.FC }> = {
  star: { hover: motion.hoverStar, Comp: StarDoodle },
  cap: { hover: motion.hoverCap, Comp: CapDoodle },
  books: { hover: motion.hoverBooks, Comp: BooksDoodle },
  bulb: { hover: motion.hoverBulb, Comp: BulbDoodle },
  block: { hover: motion.hoverBlock, Comp: BlockDoodle },
  calendar: { hover: motion.hoverCalendar, Comp: CalendarDoodle },
  clock: { hover: motion.hoverClock, Comp: ClockDoodle },
  pencil: { hover: motion.hoverPencil, Comp: PencilDoodle },
};

const SLOT_CLASSES = [
  styles.slot1,
  styles.slot2,
  styles.slot3,
  styles.slot4,
  styles.slot5,
  styles.slot6,
  styles.slot7,
  styles.slot8,
];

interface LoginDoodlesProps {
  random?: () => number;
}

export const LoginDoodles: React.FC<LoginDoodlesProps> = ({ random = Math.random }) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [assignment] = useState(() => ({
    order: shuffleDoodles(DOODLE_IDS, random),
    tilts: pickDoodleTilts(DOODLE_IDS.length, random),
    sizeSteps: shuffleDoodles(SIZE_STEPS, random),
  }));

  useVisibleDoodles(layerRef, {
    edgeMargin: 28,
    maxCardOverlapRatio: 0,
    maxOverlappingDoodles: 0,
  });

  return (
    <div ref={layerRef} className={styles.doodlesLayer} aria-hidden="true">
      {assignment.order.map((id, idx) => {
        const { hover, Comp } = DOODLE_MAP[id];
        const vars = {
          '--base-rot': `${assignment.tilts[idx]}deg`,
          '--doodle-scale': String(DOODLE_SCALE[id]),
          '--doodle-size-step': String(assignment.sizeSteps[idx]),
        } as React.CSSProperties;
        return (
          <div
            key={id}
            className={`${styles.doodleFloat} ${SLOT_CLASSES[idx]}`}
            data-doodle={id}
            data-slot={`slot${idx + 1}`}
          >
            <div className={`${styles.doodleInner} ${hover}`} style={vars}>
              <Comp />
            </div>
          </div>
        );
      })}
    </div>
  );
};
