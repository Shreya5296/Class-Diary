import React, { useEffect, useMemo, useRef, useState } from 'react';
import formStyles from '../../components/forms/forms.module.css';
import styles from './libraryFilters.module.css';

interface CourseGroup {
  label: 'ADV' | 'Pro' | 'Other';
  options: string[];
}

export function groupCourseOptions(options: string[], query = ''): CourseGroup[] {
  const needle = query.trim().toLowerCase();
  const adv: string[] = [];
  const pro: string[] = [];
  const other: string[] = [];
  for (const opt of options) {
    if (needle && !opt.toLowerCase().includes(needle)) continue;
    if (/^adv\b/i.test(opt)) adv.push(opt);
    else if (/^pro\b/i.test(opt)) pro.push(opt);
    else other.push(opt);
  }
  const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  const groups: CourseGroup[] = [];
  if (adv.length > 0) groups.push({ label: 'ADV', options: adv.sort(cmp) });
  if (pro.length > 0) groups.push({ label: 'Pro', options: pro.sort(cmp) });
  if (other.length > 0) groups.push({ label: 'Other', options: other.sort(cmp) });
  return groups;
}

interface LibraryCourseComboboxProps {
  options: string[];
  value: string;
  onChange: (value: string) => void;
}

export const LibraryCourseCombobox: React.FC<LibraryCourseComboboxProps> = ({ options, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setQuery(value); }, [value]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(value);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open, value]);

  const filterText = open && query !== value ? query : '';
  const groups = useMemo(() => groupCourseOptions(options, filterText), [options, filterText]);

  const handleSelect = (next: string) => {
    onChange(next);
    setQuery(next);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className={styles.comboboxWrap}>
      <label htmlFor="library-course-filter" className={styles.visuallyHidden}>Course</label>
      <input
        id="library-course-filter"
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls="library-course-listbox"
        aria-autocomplete="list"
        placeholder="All courses"
        value={query}
        className={`${formStyles.input} ${styles.comboboxInput}`}
        onFocus={() => { setOpen(true); if (value) setQuery(''); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setOpen(false); setQuery(value); }
          if (e.key === 'Enter' && open && groups[0]?.options[0]) {
            e.preventDefault();
            handleSelect(groups[0].options[0]);
          }
        }}
      />
      {value && (
        <button
          type="button"
          className={styles.comboboxClear}
          aria-label="Clear course filter"
          onClick={() => handleSelect('')}
        >
          ×
        </button>
      )}
      {open && (
        <div id="library-course-listbox" role="listbox" aria-label="Course options" className={styles.comboboxMenu}>
          <button type="button" role="option" aria-selected={value === ''} className={styles.comboboxOption} onClick={() => handleSelect('')}>
            All courses
          </button>
          {groups.length === 0 ? (
            <div className={styles.comboboxEmpty}>No matching courses</div>
          ) : groups.map((group) => (
            <div key={group.label}>
              <div className={styles.comboboxGroupLabel}>{group.label}</div>
              {group.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  role="option"
                  aria-selected={opt === value}
                  className={`${styles.comboboxOption} ${opt === value ? styles.comboboxOptionActive : ''}`.trim()}
                  onClick={() => handleSelect(opt)}
                >
                  <span className={styles.comboboxOptionLabel} title={opt}>{opt}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};