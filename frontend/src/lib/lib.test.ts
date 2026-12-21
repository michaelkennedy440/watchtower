import { describe, expect, it } from "vitest";
import { fmtPct, geoLabel, humanFlag, parseExclusions, splitFlags, timeLabel, yearBounds, yearRange } from "./format";
import { project } from "./projection";

describe("format", () => {
  it("labels precision honestly", () => {
    expect(timeLabel("month")).toBe("Month-level");
    expect(geoLabel("region")).toBe("State-level approx.");
    expect(geoLabel(null)).toBe("No coordinates");
  });
  it("humanizes flags and splits empty strings", () => {
    expect(humanFlag("description_boilerplate")).toMatch(/no narrative/);
    expect(humanFlag("some_new_flag")).toBe("some new flag");
    expect(splitFlags("")).toEqual([]);
    expect(splitFlags("a,b")).toEqual(["a", "b"]);
  });
  it("parses exclusion notes and survives bad input", () => {
    const note = JSON.stringify({ counts: { hatch: 5 }, reasons: { hatch: "no rights basis" } });
    expect(parseExclusions(note)).toEqual([{ key: "hatch", count: 5, reason: "no rights basis" }]);
    expect(parseExclusions("not json")).toEqual([]);
    expect(parseExclusions(null)).toEqual([]);
  });
  it("formats ranges and bounds", () => {
    expect(yearRange("1922-10-01T00:00:00", "1969-12-01T00:00:00")).toBe("1922–1969");
    expect(yearBounds("1950", "1959")).toEqual({ start: "1950-01-01", end: "1959-12-31" });
    expect(yearBounds()).toEqual({ start: undefined, end: undefined });
    expect(fmtPct(0.1354)).toBe("13.5%");
  });
});

describe("projection", () => {
  it("puts the centre point at the origin and hides the far side", () => {
    const c = project(28, -98, 28, -98);
    expect(c.x).toBeCloseTo(0);
    expect(c.y).toBeCloseTo(0);
    expect(c.visible).toBe(true);
    expect(project(-28, 82, 28, -98).visible).toBe(false); // antipode
  });
  it("places eastern points to the right", () => {
    expect(project(28, -80, 28, -98).x).toBeGreaterThan(0);
    expect(project(28, -120, 28, -98).x).toBeLessThan(0);
  });
});

import { fade, glow } from "./grid";

describe("reactive grid math", () => {
  it("glows brightest at the pointer and not at all outside the radius", () => {
    expect(glow(0, 100)).toBe(1);
    expect(glow(100, 100)).toBe(0);
    expect(glow(150, 100)).toBe(0);
    expect(glow(30, 100)).toBeGreaterThan(glow(60, 100));
  });
  it("fades linearly to zero", () => {
    expect(fade(0, 900)).toBe(1);
    expect(fade(450, 900)).toBeCloseTo(0.5);
    expect(fade(900, 900)).toBe(0);
  });
});

import { hueAt } from "./grid";

describe("trail hue", () => {
  it("stays within 0-360, shifts along the trail and drifts over time", () => {
    for (const [n, i] of [[0, 0], [1234, 5], [99999, 60], [3, -2]]) {
      const h = hueAt(n, i);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(360);
    }
    expect(hueAt(1000, 3)).not.toBe(hueAt(1000, 0));
    expect(hueAt(2000, 0)).not.toBe(hueAt(1000, 0));
  });
});

import { buildEvents, frameAt } from "./timelapse";

describe("timelapse", () => {
  const rows = [
    { period: "1951-02", code: "OH", count: 1 },
    { period: "1950-11", code: "OH", count: 2 },
    { period: "1951-02", code: "CA", count: 2 },
  ];
  const ev = buildEvents(rows);

  it("expands counts into one entry per record, ordered by month then state", () => {
    expect(ev.map((e) => `${e.period} ${e.code}`)).toEqual(["1950-11 OH", "1950-11 OH", "1951-02 CA", "1951-02 CA", "1951-02 OH"]);
  });

  it("reveals records cumulatively", () => {
    const f = frameAt(ev, 4);
    expect(f.total).toBe(4);
    expect(f.counts.get("OH")).toBe(2);
    expect(f.counts.get("CA")).toBe(2);
    expect(f.latest).toEqual({ period: "1951-02", code: "CA" });
    expect(frameAt(ev, 0).latest).toBeNull();
    expect(frameAt(ev, 99).total).toBe(5);
  });

  it("handles no data", () => {
    expect(buildEvents([])).toEqual([]);
  });
});
