import type { LedgerRow } from '@/types/fee';

const bdtFormatter = new Intl.NumberFormat('en-BD', {
  maximumFractionDigits: 0,
});

/**
 * Formats a number in Bangladeshi Taka (৳) using South Asian digit grouping (e.g. ৳ 1,25,000).
 */
export function formatBDT(
  amount: number,
  options?: { sign?: 'in' | 'out' | 'auto' | 'none' }
): string {
  const num = Number.isFinite(amount) ? amount : 0;
  const absFormatted = bdtFormatter.format(Math.abs(Math.round(num)));
  const signMode = options?.sign ?? 'none';

  if (signMode === 'in') {
    return `+ ৳ ${absFormatted}`;
  }
  if (signMode === 'out') {
    return `− ৳ ${absFormatted}`;
  }
  if (signMode === 'auto') {
    if (num > 0) return `+ ৳ ${absFormatted}`;
    if (num < 0) return `− ৳ ${absFormatted}`;
    return `৳ ${absFormatted}`;
  }
  return num < 0 ? `− ৳ ${absFormatted}` : `৳ ${absFormatted}`;
}

export type PeriodPreset =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'all'
  | 'custom';

function toLocalYMD(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPeriodDates(preset: PeriodPreset): { from: string; to: string } {
  const now = new Date();

  switch (preset) {
    case 'today': {
      const todayStr = toLocalYMD(now);
      return { from: todayStr, to: todayStr };
    }
    case 'this_week': {
      // Week starting Saturday (standard in BD) or Sunday
      const dayOfWeek = now.getDay(); // 0 = Sun ... 6 = Sat
      const diffToSat = (dayOfWeek + 1) % 7;
      const start = new Date(now);
      start.setDate(now.getDate() - diffToSat);
      return { from: toLocalYMD(start), to: toLocalYMD(now) };
    }
    case 'this_month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { from: toLocalYMD(start), to: toLocalYMD(end) };
    }
    case 'last_month': {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: toLocalYMD(start), to: toLocalYMD(end) };
    }
    case 'this_year': {
      const start = new Date(now.getFullYear(), 0, 1);
      const end = new Date(now.getFullYear(), 11, 31);
      return { from: toLocalYMD(start), to: toLocalYMD(end) };
    }
    case 'all':
    case 'custom':
    default:
      return { from: '', to: '' };
  }
}

export interface TrendPoint {
  key: string;
  label: string;
  income: number;
  expense: number;
}

/**
 * Aggregates ledger rows by day (when range <= 62 days) or by month (when range > 62 days)
 * for the Overview Money In vs Money Out bar chart.
 */
export function buildTrendSeries(
  rows: LedgerRow[],
  from?: string,
  to?: string
): TrendPoint[] {
  if (!rows.length) return [];

  let groupByMonth = false;
  if (from && to) {
    const startMs = new Date(from).getTime();
    const endMs = new Date(to).getTime();
    const diffDays = (endMs - startMs) / (1000 * 60 * 60 * 24);
    if (diffDays > 62) {
      groupByMonth = true;
    }
  } else {
    // Check span between earliest and latest row
    const timestamps = rows.map((r) => new Date(r.date).getTime()).filter((t) => !isNaN(t));
    if (timestamps.length >= 2) {
      const spanDays = (Math.max(...timestamps) - Math.min(...timestamps)) / (1000 * 60 * 60 * 24);
      if (spanDays > 62) {
        groupByMonth = true;
      }
    }
  }

  const map = new Map<string, TrendPoint>();

  for (const row of rows) {
    const d = new Date(row.date);
    if (isNaN(d.getTime())) continue;

    let key: string;
    let label: string;
    if (groupByMonth) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      key = `${y}-${m}`;
      label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    } else {
      key = toLocalYMD(d);
      label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    const existing = map.get(key) ?? { key, label, income: 0, expense: 0 };
    if (row.type === 'income') {
      existing.income += row.amount;
    } else {
      existing.expense += row.amount;
    }
    map.set(key, existing);
  }

  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
}
