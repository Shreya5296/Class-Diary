import { LibraryLinkLabel, parseLibraryCellLink } from './libraryLinkUtils';
import { LibraryCell } from './libraryTypes';

export type LibraryChipRole = 'deck' | 'homework' | 'other';
export interface MappedLinkChip {
  href: string; label: string; linkKind: Lowercase<LibraryLinkLabel>; chipRole: LibraryChipRole;
  originalLabel: LibraryLinkLabel; header?: string;
}
export interface MappedLessonCard {
  title: string; titleLink: string | null; metaLine: string; linkChips: MappedLinkChip[];
}

const HIDDEN_HEADERS = new Set(['lesson id', 'source']);
const TITLE_CANDIDATES = ['lesson', 'project', 'topic', 'title'];
const ORDER_HEADERS = new Set(['#', 'order', 'course order', 'lesson order', 'lesson #', 'no', 'no.']);
const META_ORDER = ['course', 'grade', 'level', 'course order', 'lesson order', 'order', '#', 'lesson #', 'no', 'no.'];

function getChipDisplayLabel(header: string | undefined, fallback: LibraryLinkLabel): string {
  const raw = (header ?? '').trim();
  const lower = raw.toLowerCase();
  const numMatch = /\s+(\d+)$/.exec(raw);
  const suffix = numMatch ? ` ${numMatch[1]}` : '';

  if (lower.includes('deck')) return `Deck${suffix}`;
  if (lower.includes('homework') || /\bhw\b/.test(lower)) return `Homework${suffix}`;
  if (lower.includes('worksheet')) return `Worksheet${suffix}`;
  if (lower.includes('extra')) return numMatch ? `Extra link ${numMatch[1]}` : 'Extra link';
  if (!raw || lower === 'link' || lower === 'url') {
    return fallback === 'Link' ? `Worksheet${suffix}` : `${fallback}${suffix}`;
  }
  const cleaned = raw.replace(/\s+(?:link|url)(?=\s*\d*$)/i, '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'link') {
    return fallback === 'Link' ? `Worksheet${suffix}` : `${fallback}${suffix}`;
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

const getChipRole = (label: string): LibraryChipRole => {
  const lower = label.toLowerCase();
  return lower.startsWith('deck') ? 'deck' : lower.startsWith('homework') ? 'homework' : 'other';
};

function makeUniqueChipLabels(chips: MappedLinkChip[]): MappedLinkChip[] {
  const used = new Set<string>();
  return chips.map((chip) => {
    let label = chip.label;
    if (used.has(label.toLowerCase())) {
      let n = 2;
      while (used.has(`${label} ${n}`.toLowerCase())) n++;
      label = `${label} ${n}`;
    }
    used.add(label.toLowerCase());
    return { ...chip, label };
  });
}

function formatMetaValue(header: string, headerLower: string, val: string): string {
  if (ORDER_HEADERS.has(headerLower)) {
    const stripped = val.replace(/^#/, '').trim();
    const num = Number(stripped);
    return Number.isFinite(num) ? `#${Math.trunc(num)}` : `#${stripped}`;
  }
  if ((headerLower === 'grade' || headerLower === 'level') && val.includes(' / ')) {
    return val.split(' / ').map((p) => p.trim()).filter(Boolean).join(' + ');
  }
  if (headerLower === 'grade' && /^\d+(?:\.\d+)?$/.test(val)) return `Grade ${Math.trunc(Number(val))}`;
  if (headerLower === 'level' && /^\d+(?:\.\d+)?$/.test(val)) return `Level ${Math.trunc(Number(val))}`;
  if (/^\d+(?:\.\d+)?$/.test(val) && header.trim()) return `${header.trim()}: ${Math.trunc(Number(val))}`;
  return val;
}

export function mapRowToLessonCard(headers: string[], row: LibraryCell[], links?: (string | null)[]): MappedLessonCard {
  let titleIdx = -1;
  for (const candidate of TITLE_CANDIDATES) {
    const idx = headers.findIndex((h) => h.trim().toLowerCase() === candidate);
    if (idx !== -1 && String(row[idx] ?? '').trim() !== '') { titleIdx = idx; break; }
  }

  const rawChips: MappedLinkChip[] = [];
  const usedAsChip = new Set<number>();
  for (let i = 0; i < headers.length; i++) {
    const raw = row[i];
    if (typeof raw !== 'string') continue;
    const parsed = parseLibraryCellLink(raw);
    if (!parsed) continue;
    const header = headers[i]?.trim() || undefined;
    const label = getChipDisplayLabel(header, parsed.label);
    rawChips.push({
      href: parsed.href, label, linkKind: parsed.label.toLowerCase() as Lowercase<LibraryLinkLabel>,
      chipRole: getChipRole(label), originalLabel: parsed.label, header,
    });
    usedAsChip.add(i);
  }

  if (titleIdx === -1) {
    for (let i = 0; i < headers.length; i++) {
      const hLower = headers[i].trim().toLowerCase();
      if (HIDDEN_HEADERS.has(hLower) || usedAsChip.has(i)) continue;
      if (String(row[i] ?? '').trim() !== '') { titleIdx = i; break; }
    }
  }

  const title = titleIdx !== -1 ? String(row[titleIdx] ?? '').trim() : '';
  const titleLink = titleIdx !== -1 && !usedAsChip.has(titleIdx) ? (links?.[titleIdx] ?? null) : null;

  const metaParts: string[] = [];
  const addedMeta = new Set<number>();
  let hasOrderMeta = false;

  for (const metaKey of META_ORDER) {
    for (let i = 0; i < headers.length; i++) {
      if (i === titleIdx || usedAsChip.has(i) || addedMeta.has(i)) continue;
      const hLower = headers[i].trim().toLowerCase();
      if (HIDDEN_HEADERS.has(hLower)) continue;
      if (hLower === metaKey) {
        const val = String(row[i] ?? '').trim();
        if (val !== '') {
          if (ORDER_HEADERS.has(hLower)) {
            if (hasOrderMeta) { addedMeta.add(i); continue; }
            hasOrderMeta = true;
          }
          metaParts.push(formatMetaValue(headers[i], hLower, val));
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
    if (val !== '') metaParts.push(formatMetaValue(headers[i], hLower, val));
  }

  return { title, titleLink, metaLine: metaParts.join(' | '), linkChips: makeUniqueChipLabels(rawChips) };
}