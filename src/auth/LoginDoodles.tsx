import React from 'react';
import styles from './loginDoodles.module.css';
import motion from './loginDoodleMotion.module.css';
import { StarDoodle } from './doodles/StarDoodle';
import { CapDoodle } from './doodles/CapDoodle';
import { BooksDoodle } from './doodles/BooksDoodle';
import { BulbDoodle } from './doodles/BulbDoodle';
import { BlockDoodle } from './doodles/BlockDoodle';
import { CalendarDoodle } from './doodles/CalendarDoodle';
import { ClockDoodle } from './doodles/ClockDoodle';
import { PencilDoodle } from './doodles/PencilDoodle';

const DOODLE_ITEMS = [
  { key: 'star', pos: styles.doodleStar, hover: motion.hoverStar, Comp: StarDoodle },
  { key: 'cap', pos: styles.doodleCap, hover: motion.hoverCap, Comp: CapDoodle },
  { key: 'block', pos: styles.doodleBlock, hover: motion.hoverBlock, Comp: BlockDoodle },
  { key: 'calendar', pos: styles.doodleCalendar, hover: motion.hoverCalendar, Comp: CalendarDoodle },
  { key: 'books', pos: styles.doodleBooks, hover: motion.hoverBooks, Comp: BooksDoodle },
  { key: 'bulb', pos: styles.doodleBulb, hover: motion.hoverBulb, Comp: BulbDoodle },
  { key: 'clock', pos: styles.doodleClock, hover: motion.hoverClock, Comp: ClockDoodle },
  { key: 'pencil', pos: styles.doodlePencil, hover: motion.hoverPencil, Comp: PencilDoodle },
];

export const LoginDoodles: React.FC = () => (
  <div className={styles.doodlesLayer} aria-hidden="true">
    {DOODLE_ITEMS.map(({ key, pos, hover, Comp }) => (
      <div key={key} className={`${styles.doodleFloat} ${pos}`} data-doodle={key}>
        <div className={`${styles.doodleInner} ${hover}`}>
          <Comp />
        </div>
      </div>
    ))}
  </div>
);
