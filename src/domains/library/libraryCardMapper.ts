import { parseLibraryCellLink, LibraryLinkInfo } from './libraryLinkUtils';
import { LibraryCell } from './libraryTypes';

export interface MappedLessonCard {
  title: string;
  titleLink: string | null;
  metaLine: string;
  linkChips: Array<LibraryLinkInfo & { header?: string }>;
}

const HIDDEN_HEADERS = new Set(['lesson id', 'source']);
const TITLE_CANDIDATES = ['lesson', 'project', 'topic', 'title'];
const META_ORDER = ['course', 'grade', 'level', 'course order'];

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

  const linkChips: Array<LibraryLinkInfo & { header?: string }> = [];
  const usedAsChip = new Set<number>();

  for (let i = 0; i < headers.length; i++) {
    const raw = row[i];
    if (typeof raw === 'string') {
      const parsed = parseLibraryCellLink(raw);
      if (parsed) {
        linkChips.push({ ...parsed, header: headers[i]?.trim() || undefined });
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
          metaParts.push(metaKey === 'course order' ? `#${val}` : val);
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
    if (val !== '') metaParts.push(val);
  }

  return { title, titleLink, metaLine: metaParts.join(' · '), linkChips };
}
