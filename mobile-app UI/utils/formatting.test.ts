import { formatAmount, formatDateTime } from './formatting';

describe('formatting utils', () => {
  it('formatDateTime returns empty string for nullish/invalid values', () => {
    expect(formatDateTime(null)).toBe('');
    expect(formatDateTime(undefined)).toBe('');
    expect(formatDateTime('not-a-date')).toBe('');
  });

  it('formatDateTime formats valid dates', () => {
    const dt = new Date('2024-01-01T12:34:56Z');
    const result = formatDateTime(dt);
    expect(result).toContain('2024');
  });

  it('formatAmount returns empty string for non-finite amounts', () => {
    expect(formatAmount(NaN as any, 'VND')).toBe('');
  });

  it('formatAmount formats integer amounts with currency', () => {
    const result = formatAmount(100000, 'VND');
    expect(result).toBe('100000 VND');
  });
});

