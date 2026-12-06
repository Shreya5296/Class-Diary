import React, { useState } from 'react';
import styles from './dashboardDoodles.module.css';
import { StarDoodle } from '../../auth/doodles/StarDoodle';
import { CapDoodle } from '../../auth/doodles/CapDoodle';
import { BooksDoodle } from '../../auth/doodles/BooksDoodle';
import { BulbDoodle } from '../../auth/doodles/BulbDoodle';
import { BlockDoodle } from '../../auth/doodles/BlockDoodle';
import { CalendarDoodle } from '../../auth/doodles/CalendarDoodle';
import { ClockDoodle } from '../../auth/doodles/ClockDoodle';
import { PencilDoodle } from '../../auth/doodles/PencilDoodle';

const DOODLE_POOL = [
  { id: 'star', Comp: StarDoodle },
  { id: 'cap', Comp: CapDoodle },
  { id: 'books', Comp: BooksDoodle },
  { id: 'bulb', Comp: BulbDoodle },
  { id: 'block', Comp: BlockDoodle },
  { id: 'calendar', Comp: CalendarDoodle },
  { id: 'clock', Comp: ClockDoodle },
  { id: 'pencil', Comp: PencilDoodle },
] as const;

const SLOT_CLASSES = [
  styles.slot1,
  styles.slot2,
  styles.slot3,
  styles.slot4,
  styles.slot5,
  styles.slot6,
];

const TILT_CLASSES = [
  styles.tiltNeg24,
  styles.tiltNeg18,
  styles.tiltNeg12,
  styles.tiltNeg6,
  styles.tiltPos6,
  styles.tiltPos12,
  styles.tiltPos18,
  styles.tiltPos24,
];

function pickDoodles(random: () => number) {
  const pool = [...DOODLE_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, SLOT_CLASSES.length).map((item) => ({
    ...item,
    tiltClass: TILT_CLASSES[Math.floor(random() * TILT_CLASSES.length)],
  }));
}

export interface DashboardDoodlesProps {
  random?: () => number;
}

export const DashboardDoodles: React.FC<DashboardDoodlesProps> = ({ random = Math.random }) => {
  const [items] = useState(() => pickDoodles(random));

  return (
    <div className={styles.doodlesLayer} aria-hidden="true">
      {items.map(({ id, Comp, tiltClass }, idx) => (
        <div
          key={id}
          className={`${styles.doodleItem} ${SLOT_CLASSES[idx]} ${tiltClass}`}
          data-dashboard-doodle={id}
          data-dashboard-slot={`slot${idx + 1}`}
        >
          <Comp />
        </div>
      ))}
    </div>
  );
};
