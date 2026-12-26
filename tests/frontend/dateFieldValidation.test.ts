import { describe, expect, it } from 'vitest';
import { parseDateInputToIso, formatIsoToDmy } from '../../src/components/forms/DateField';

describe('DateField validation (Item 3)', () => {
  it('rejects impossible calendar dates like 31/02/2026 and leap-year mismatch', () => {
    expect(parseDateInputToIso('31/02/2026')).toBeNull();
    expect(parseDateInputToIso('31-02-2026')).toBeNull();
    expect(parseDateInputToIso('29/02/2026')).toBeNull();
    expect(parseDateInputToIso('31/04/2026')).toBeNull();
    expect(parseDateInputToIso('2026-02-31')).toBeNull();
    expect(parseDateInputToIso('29/02/2028')).toBe('2028-02-29');
    expect(parseDateInputToIso('26/12/2026')).toBe('2026-12-26');
    expect(formatIsoToDmy('2026-12-26')).toBe('26/12/2026');
  });
});
