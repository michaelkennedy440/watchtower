export interface MonthStateRow {
  period: string; // YYYY-MM
  code: string;
  count: number;
}

export interface TimelapseEvent {
  period: string; // indexed month; most records carry no day
  code: string;
}

/**
 * One entry per record, ordered by month. Within a month the true order is unknown (the sources give no day), so records are
 * ordered by state code. That order is a display convention, not a sequence of events.
 */
export function buildEvents(rows: MonthStateRow[]): TimelapseEvent[] {
  const sorted = [...rows].sort((a, b) => (a.period === b.period ? a.code.localeCompare(b.code) : a.period.localeCompare(b.period)));
  const out: TimelapseEvent[] = [];
  for (const r of sorted) for (let k = 0; k < r.count; k++) out.push({ period: r.period, code: r.code });
  return out;
}

export interface Frame {
  counts: Map<string, number>; // records revealed so far, per state
  total: number;
  latest: TimelapseEvent | null;
}

/** State after revealing the first `n` records. */
export function frameAt(events: TimelapseEvent[], n: number): Frame {
  const counts = new Map<string, number>();
  const end = Math.min(n, events.length);
  for (let i = 0; i < end; i++) counts.set(events[i].code, (counts.get(events[i].code) ?? 0) + 1);
  return { counts, total: end, latest: end > 0 ? events[end - 1] : null };
}
