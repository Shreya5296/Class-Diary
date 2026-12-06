import React from 'react';
import styles from './loginDoodles.module.css';
import motion from './loginDoodleMotion.module.css';
import { DoodleKey, DoodlePlacement } from './loginDoodleSpecs';
import { useLoginAvoidRects } from './useLoginAvoidRects';
import { StarDoodle } from './doodles/StarDoodle';
import { CapDoodle } from './doodles/CapDoodle';
import { BooksDoodle } from './doodles/BooksDoodle';
import { BulbDoodle } from './doodles/BulbDoodle';
import { BlockDoodle } from './doodles/BlockDoodle';
import { CalendarDoodle } from './doodles/CalendarDoodle';
import { ClockDoodle } from './doodles/ClockDoodle';
import { PencilDoodle } from './doodles/PencilDoodle';

const DOODLE_COMPONENTS: Record<DoodleKey, { hover: string; Comp: React.FC }> = {
  star: { hover: motion.hoverStar, Comp: StarDoodle },
  cap: { hover: motion.hoverCap, Comp: CapDoodle },
  books: { hover: motion.hoverBooks, Comp: BooksDoodle },
  bulb: { hover: motion.hoverBulb, Comp: BulbDoodle },
  block: { hover: motion.hoverBlock, Comp: BlockDoodle },
  calendar: { hover: motion.hoverCalendar, Comp: CalendarDoodle },
  clock: { hover: motion.hoverClock, Comp: ClockDoodle },
  pencil: { hover: motion.hoverPencil, Comp: PencilDoodle },
};

export interface LoginDoodlesProps {
  layerRef?: React.RefObject<HTMLDivElement>;
  placements?: DoodlePlacement[];
  isMeasured?: boolean;
  random?: () => number;
}

export const LoginDoodles: React.FC<LoginDoodlesProps> = ({
  layerRef: propLayerRef,
  placements: propPlacements,
  isMeasured: propIsMeasured,
  random,
}) => {
  const internal = useLoginAvoidRects(random);
  const layerRef = propLayerRef ?? internal.layerRef;
  const placements = propPlacements ?? internal.placements;
  const isMeasured = propIsMeasured ?? internal.isMeasured;

  return (
    <div
      ref={layerRef}
      className={styles.doodlesLayer}
      aria-hidden="true"
      style={{ visibility: isMeasured ? 'visible' : 'hidden' }}
    >
      {placements.map((p) => {
        const { hover, Comp } = DOODLE_COMPONENTS[p.key];
        const vars = {
          '--left': `${p.leftPct}%`,
          '--top': `${p.topPct}%`,
          '--w': `${p.width}px`,
          '--h': `${p.height}px`,
          '--base-rot': `${p.rotDeg}deg`,
          '--float-dur': `${p.floatDurSec}s`,
          '--float-delay': `${p.floatDelaySec}s`,
          '--float-dist': `${p.floatDistPx}px`,
          '--doodle-opacity': String(p.opacity),
        } as React.CSSProperties;
        return (
          <div key={p.key} className={styles.doodleFloat} style={vars} data-doodle={p.key}>
            <div className={`${styles.doodleInner} ${hover}`}>
              <Comp />
            </div>
          </div>
        );
      })}
    </div>
  );
};
