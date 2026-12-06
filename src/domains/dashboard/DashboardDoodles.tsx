import React, { useState } from 'react';
import styles from './dashboardDoodles.module.css';
import {
  DOODLE_IDS,
  DOODLE_SCALE,
  SIZE_STEPS,
  DoodleId,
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

const DOODLE_MAP: Record<DoodleId, React.FC> = {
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
  styles.slot1,
  styles.slot2,
  styles.slot3,
  styles.slot4,
];

export interface DashboardDoodlesProps {
  random?: () => number;
}

export const DashboardDoodles: React.FC<DashboardDoodlesProps> = ({ random = Math.random }) => {
  const [assignment] = useState(() => {
    const order = shuffleDoodles(DOODLE_IDS, random).slice(0, SLOT_CLASSES.length);
    return {
      order,
      tilts: pickDoodleTilts(order.length, random),
      sizeSteps: shuffleDoodles(SIZE_STEPS, random).slice(0, order.length),
    };
  });

  return (
    <div className={styles.doodlesLayer} aria-hidden="true">
      {assignment.order.map((id, idx) => {
        const Comp = DOODLE_MAP[id];
        const vars = {
          '--base-rot': `${assignment.tilts[idx]}deg`,
          '--doodle-scale': String(DOODLE_SCALE[id]),
          '--doodle-size-step': String(assignment.sizeSteps[idx]),
        } as React.CSSProperties;
        return (
          <div
            key={id}
            className={`${styles.doodleSlot} ${SLOT_CLASSES[idx]}`}
            data-dashboard-doodle={id}
            data-dashboard-slot={`slot${idx + 1}`}
          >
            <div className={styles.doodleInner} style={vars}>
              <Comp />
            </div>
          </div>
        );
      })}
    </div>
  );
};
