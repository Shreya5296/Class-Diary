import React, { useEffect, useRef, useState } from 'react';
import styles from './dashboardDoodles.module.css';
import {
  DOODLE_IDS,
  DOODLE_SCALE,
  SIZE_STEPS,
  DoodleId,
  pickDoodleTilts,
  shuffleDoodles,
} from '../../auth/loginDoodleShuffle';
import { useVisibleDoodles } from '../../components/decor/useVisibleDoodles';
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

const SLOT_CLASSES = [styles.slot1, styles.slot2, styles.slot3, styles.slot4];

function defaultRandom(): number {
  const custom = (globalThis as { __v94DoodleRandom?: () => number }).__v94DoodleRandom;
  return custom ? custom() : Math.random();
}

function buildAssignment(rng: () => number) {
  const order = shuffleDoodles(DOODLE_IDS, rng).slice(0, SLOT_CLASSES.length);
  return {
    order,
    tilts: pickDoodleTilts(order.length, rng),
    sizeSteps: shuffleDoodles(SIZE_STEPS, rng).slice(0, order.length),
  };
}

export interface DashboardDoodlesProps {
  random?: () => number;
}

export const DashboardDoodles: React.FC<DashboardDoodlesProps> = ({ random }) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [seedTick, setSeedTick] = useState(0);
  const [assignment, setAssignment] = useState(() => buildAssignment(random ?? defaultRandom));

  useEffect(() => {
    const onSeed = () => {
      setAssignment(buildAssignment(random ?? defaultRandom));
      setSeedTick((n) => n + 1);
    };
    window.addEventListener('v94:doodle-seed', onSeed);
    return () => window.removeEventListener('v94:doodle-seed', onSeed);
  }, [random]);

  useVisibleDoodles(layerRef, {
    edgeMargin: 28,
    maxCardOverlapRatio: 0.35,
    maxOverlappingDoodles: 2,
    recheckKey: seedTick,
  });

  return (
    <div ref={layerRef} className={styles.doodlesLayer} aria-hidden="true" data-testid="dashboard-doodles">
      {assignment.order.map((id, idx) => {
        const Comp = DOODLE_MAP[id];
        const vars = {
          '--base-rot': `${assignment.tilts[idx]}deg`,
          '--doodle-scale': String(DOODLE_SCALE[id]),
          '--doodle-size-step': String(assignment.sizeSteps[idx]),
        } as React.CSSProperties;
        return (
          <div
            key={`${id}-${idx}`}
            className={`${styles.doodleSlot} ${SLOT_CLASSES[idx]}`}
            data-dashboard-doodle={id}
            data-dashboard-slot={`slot${idx + 1}`}
            data-doodle-hidden="false"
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
