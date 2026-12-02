import { describe, it, expect } from 'vitest';
import { computePeriodWindows, findContractIdForDate, formatHoursValue } from '../balance-extraction';

describe('computePeriodWindows()', () => {
  it('opens the previous period and the current one for an open-ended contract started in 2025', () => {
    const windows = computePeriodWindows('2025-11-01', '', '2026-01-01', '2026-11-18');
    expect(windows).toEqual([
      { periodStart: '2025-11-01', periodEnd: '2026-11-01', isActive: false },
      { periodStart: '2026-11-01', periodEnd: '2027-11-01', isActive: true },
    ]);
  });

  it('skips periods that end on or before the start date (2025-01-01..2026-01-01)', () => {
    const windows = computePeriodWindows('2023-01-01', '', '2026-01-01', '2026-11-18');
    expect(windows.map((w) => w.periodStart)).toEqual(['2026-01-01']);
  });

  it('caps a bounded contract: earlier slices closed, current slice ends at fim', () => {
    const windows = computePeriodWindows('2025-03-01', '2026-12-31', '2026-01-01', '2026-11-18');
    expect(windows).toEqual([
      { periodStart: '2025-03-01', periodEnd: '2026-03-01', isActive: false },
      { periodStart: '2026-03-01', periodEnd: '2026-12-31', isActive: true },
    ]);
  });

  it('keeps the last period closed when the contract has expired', () => {
    const windows = computePeriodWindows('2025-03-01', '2026-03-01', '2026-01-01', '2026-11-18');
    expect(windows).toEqual([{ periodStart: '2025-03-01', periodEnd: '2026-03-01', isActive: false }]);
  });

  it('returns a single current window when the contract started in 2026, and none without a start date', () => {
    expect(computePeriodWindows('2026-02-01', '', '2026-01-01', '2026-11-18')).toHaveLength(1);
    expect(computePeriodWindows('', '', '2026-01-01', '2026-11-18')).toEqual([]);
  });
});

describe('findContractIdForDate()', () => {
  const today = '2026-11-18';
  const sh = (uuid: string, inicio: string, fim = '') => ({
    uuid,
    data: { hasSHContract: true, inicioContratoSH: inicio, fimContratoSH: fim },
  });

  it('returns the only contract whose period contains the date', () => {
    expect(findContractIdForDate([sh('a', '2025-03-01')], 'SH', '2026-05-10', today)).toBe('a');
  });

  it('picks the contract whose period starts latest when several match', () => {
    const contracts = [sh('old', '2025-03-01'), sh('new', '2026-04-01')];
    expect(findContractIdForDate(contracts, 'SH', '2026-05-10', today)).toBe('new');
  });

  it('returns undefined without the section, outside any period, or before the start date', () => {
    const cpaOnly = [{ uuid: 'c', data: { hasCPAContract: true, inicioContratoCPA: '2025-03-01', fimContratoCPA: '' } }];
    expect(findContractIdForDate(cpaOnly, 'SH', '2026-05-10', today)).toBeUndefined();
    expect(findContractIdForDate([sh('a', '2026-06-01')], 'SH', '2026-05-10', today)).toBeUndefined();
    expect(findContractIdForDate([sh('a', '2025-03-01')], 'SH', '2025-12-31', today)).toBeUndefined();
  });
});

describe('formatHoursValue()', () => {
  it('shows decimal hours with up to 2 decimals', () => {
    expect(formatHoursValue(0.25)).toBe('0.25');
    expect(formatHoursValue(9.25)).toBe('9.25');
    expect(formatHoursValue(9)).toBe('9');
    expect(formatHoursValue(8.299999999)).toBe('8.3');
  });
});
