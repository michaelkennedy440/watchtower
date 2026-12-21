import type { S } from "../api/client";

export const fmtInt = (n: number) => n.toLocaleString("en-US");
export const fmtPct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;

export const TIME_LABEL: Record<string, string> = { month: "Month-level", day: "Day-level", minute: "Minute-level" };
export const GEO_LABEL: Record<string, string> = {
  point: "Point",
  city: "City centroid",
  region: "State-level approx.",
  unspecified: "Precision unspecified",
  country: "Country only",
  None: "No coordinates",
};

export const timeLabel = (p: string) => TIME_LABEL[p] ?? p;
export const geoLabel = (p: string | null | undefined) => GEO_LABEL[p ?? "None"] ?? String(p);

const FLAGS: Record<string, string> = {
  date_month_precision: "Month-level date",
  time_unknown: "Time of day unknown",
  tz_unknown: "Timezone unknown",
  description_boilerplate: "Catalog stub: no narrative",
  coords_approximate_state_level: "Approximate state-level coordinates",
  coords_precision_unspecified: "Coordinate precision unspecified",
  coords_out_of_range: "Coordinates out of range (discarded)",
  shape_unmapped: "Shape not mapped",
  duration_unparsed: "Duration not parsed",
};
export const humanFlag = (f: string) => FLAGS[f] ?? f.replace(/_/g, " ");
export const splitFlags = (flags: string) => (flags ? flags.split(",") : []);

export const yearRange = (a?: string | null, b?: string | null) =>
  a && b ? `${a.slice(0, 4)}–${b.slice(0, 4)}` : "";

/** exclusion_note is a JSON string {counts:{upstream:n}, reasons:{upstream:text}} (or null). */
export function parseExclusions(note: string | null | undefined): { key: string; count: number; reason: string }[] {
  if (!note) return [];
  try {
    const j = JSON.parse(note) as { counts?: Record<string, number>; reasons?: Record<string, string> };
    return Object.entries(j.counts ?? {}).map(([key, count]) => ({ key, count, reason: j.reasons?.[key] ?? "not reviewed for reuse" }));
  } catch {
    return [];
  }
}

export const FIELD_LABELS: Record<keyof S["FieldCompleteness"], string> = {
  coordinates: "Coordinates (approximate)",
  state_code: "US state resolved",
  description: "Narrative description",
  shape_known: "Shape recorded",
  duration: "Duration recorded",
  source_url: "Source link",
  time_of_day: "Time of day",
};

/** Calendar-year bounds as API date params. */
export const yearBounds = (from?: string, to?: string) => ({
  start: from ? `${from}-01-01` : undefined,
  end: to ? `${to}-12-31` : undefined,
});
