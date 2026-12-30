import { LibraryLinkLabel, parseLibraryCellLink } from './libraryLinkUtils';
import { LibraryCell } from './libraryTypes';

export interface MappedLinkChip {
  href: string;
  label: string;
  linkKind: Lowercase<LibraryLinkLabel>;
  originalLabel: LibraryLinkLabel;
  header?: string;
}

export interface MappedLessonCard {
  title: string;
  titleLink: string | null;
  metaLine: string;
  linkChips: MappedLinkChip[];
}

const HIDDEN_HEADERS = new Set(['lesson id', 'source']);
const TITLE_CANDIDATES = ['lesson', 'project', 'topic', 'title'];
const ORDER_HEADERS = new Set(['#', 'order', 'course order', 'lesson order', 'lesson #', 'no', 'no.']);
const META_ORDER = ['course', 'grade', 'level', 'course order', 'order', '#', 'lesson order', 'lesson #', 'no', 'no.'];

function getChipDisplayLabel(header: string | undefined, fallback: LibraryLinkLabel): string {
  const h = (header ?? '').trim().toLowerCase();
  if (h.includes('deck')) return 'Deck';
  if (h.includes('homework') || /\bhw\b/.test(h)) return 'Homework';
  return fallback;
}

function formatMetaValue(headerLower: string, val: string): string {
  if (ORDER_HEADERS.has(headerLower)) return `#${val.replace(/^#/, '')}`;
  if (headerLower === 'grade' && /^\d+$/.test(val)) return `Grade ${val}`;
  if (headerLower === 'level' && /^\d+$/.test(val)) return `Level ${val}`;
  return val;
}

export function mapRowToLessonCard(
  headers: string[],
  row: LibraryCell[],
  links?: (string | null)[]
): MappedLessonCard {
  let titleIdx = -1;
  for (const candidate of TITLE_CANDIDATES) {
    const idx = headers.findIndex((h) => h.trim().toLowerCase() === candidate);
    if (idx !== -1 && String(row[idx] ?? '').trim() !== '') {
      titleIdx = idx;
      break;
    }
  }

  const linkChips: MappedLinkChip[] = [];
  const usedAsChip = new Set<number>();

  for (let i = 0; i < headers.length; i++) {
    const raw = row[i];
    if (typeof raw === 'string') {
      const parsed = parseLibraryCellLink(raw);
      if (parsed) {
        const header = headers[i]?.trim() || undefined;
        linkChips.push({
          href: parsed.href,
          label: getChipDisplayLabel(header, parsed.label),
          linkKind: parsed.label.toLowerCase() as Lowercase<LibraryLinkLabel>,
          originalLabel: parsed.label,
          header,
        });
        usedAsChip.add(i);
      }
    }
  }

  if (titleIdx === -1) {
    for (let i = 0; i < headers.length; i++) {
      const hLower = headers[i].trim().toLowerCase();
      if (HIDDEN_HEADERS.has(hLower) || usedAsChip.has(i)) continue;
      if (String(row[i] ?? '').trim() !== '') {
        titleIdx = i;
        break;
      }
    }
  }

  const title = titleIdx !== -1 ? String(row[titleIdx] ?? '').trim() : '';
  const titleLink = titleIdx !== -1 && !usedAsChip.has(titleIdx) ? (links?.[titleIdx] ?? null) : null;

  const metaParts: string[] = [];
  const addedMeta = new Set<number>();

  for (const metaKey of META_ORDER) {
    for (let i = 0; i < headers.length; i++) {
      if (i === titleIdx || usedAsChip.has(i) || addedMeta.has(i)) continue;
      const hLower = headers[i].trim().toLowerCase();
      if (HIDDEN_HEADERS.has(hLower)) continue;
      if (hLower === metaKey) {
        const val = String(row[i] ?? '').trim();
        if (val !== '') {
          metaParts.push(formatMetaValue(hLower, val));
          addedMeta.add(i);
        }
      }
    }
  }

  for (let i = 0; i < headers.length; i++) {
    if (i === titleIdx || usedAsChip.has(i) || addedMeta.has(i)) continue;
    const hLower = headers[i].trim().toLowerCase();
    if (HIDDEN_HEADERS.has(hLower)) continue;
    const val = String(row[i] ?? '').trim();
    if (val !== '') metaParts.push(formatMetaValue(hLower, val));
  }

  return { title, titleLink, metaLine: metaParts.join(' · '), linkChips };
}