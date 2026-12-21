import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Filters } from "../api/client";
import { useAsync } from "../api/useAsync";
import Globe, { type GlobeNode } from "../components/Globe";
import TimelapseBar from "../components/TimelapseBar";
import { buildEvents, type Frame } from "../lib/timelapse";
import { ErrorNote, Label, Loading, Pill } from "../components/ui";
import { fmtInt, fmtPct, yearRange } from "../lib/format";

const EPOCHS: { key: string; label: string; from?: string; to?: string }[] = [
  { key: "all", label: "All years" },
  { key: "a", label: "1922–1946", from: "1922", to: "1946" },
  { key: "b", label: "1947–1952", from: "1947", to: "1952" },
  { key: "c", label: "1953–1962", from: "1953", to: "1962" },
  { key: "d", label: "1963–1969", from: "1963", to: "1969" },
];

export default function Observatory() {
  const [epochKey, setEpochKey] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const epoch = EPOCHS.find((e) => e.key === epochKey)!;
  const f: Filters = { start: epoch.from && `${epoch.from}-01-01`, end: epoch.to && `${epoch.to}-12-31` };
  const fk = JSON.stringify(f);

  const meta = useAsync(api.meta, "meta");
  const regions = useAsync(() => api.byRegion(f), "r" + fk);
  const years = useAsync(() => api.byYear({}), "years");
  const summary = useAsync(() => api.summary(f), "s" + fk);
  const stateYears = useAsync(() => (selected ? api.byYear({ ...f, state: selected }) : Promise.resolve(null)), `sy${selected}${fk}`);

  const nodes: GlobeNode[] = useMemo(
    () =>
      (regions.data?.items ?? [])
        .filter((r) => r.mean_latitude != null && r.mean_longitude != null)
        .map((r) => ({ code: r.code, name: r.name, count: r.count, lat: r.mean_latitude!, lon: r.mean_longitude! })),
    [regions.data],
  );
  const monthRows = useAsync(() => api.byMonthState({}), "month-state");
  const events = useMemo(() => buildEvents(monthRows.data ?? []), [monthRows.data]);
  const names = useMemo(() => Object.fromEntries(nodes.map((n) => [n.code, n.name])), [nodes]);
  const [lapse, setLapse] = useState<{ frame: Frame; fresh: string[]; key: number } | null>(null);
  const shown: GlobeNode[] = useMemo(() => {
    if (!lapse) return nodes;
    return nodes.map((n) => ({ ...n, count: lapse.frame.counts.get(n.code) ?? 0 })).filter((n) => n.count > 0);
  }, [nodes, lapse]);
  const pulse = useMemo(() => (lapse ? { key: lapse.key, codes: lapse.fresh } : undefined), [lapse]);
  const top = (regions.data?.items ?? []).slice(0, 4);
  const sel = regions.data?.items.find((r) => r.code === selected) ?? null;
  const peak = stateYears.data?.reduce((a, b) => (b.count > a.count ? b : a), { key: "", count: 0 });
  const maxYear = Math.max(1, ...(years.data ?? []).map((y) => y.count));
  const hint = meta.data?.coverage.by_time_precision["month"] ? "month-level" : "";

  const archiveLink = `/archive?${new URLSearchParams({
    ...(selected ? { state: selected } : {}),
    ...(epoch.from ? { from: epoch.from, to: epoch.to! } : {}),
  })}`;

  const card = "bg-surface-container-low/85 backdrop-blur-sm border border-outline-variant rounded-lg p-gutter-md";
  return (
    <main className="min-h-full flex flex-col">
      <section className="relative flex-1 min-h-[600px] flex flex-col gap-gutter-md p-gutter-lg xl:block">
        <div className="xl:absolute xl:inset-0 flex flex-col items-center justify-center pointer-events-none">
          <div className="pointer-events-auto flex flex-col items-center">
            <Globe nodes={shown} selected={selected} onSelect={setSelected} pulse={pulse} />
            <Label className="mt-gutter-xs text-center">{lapse ? "NODES: RECORDS SO FAR · RINGS: NEWLY ADDED · STATE-LEVEL" : "DRAG TO ORBIT · STATE-LEVEL APPROXIMATIONS"}</Label>
            {regions.data && regions.data.items.length > 0 && nodes.length === 0 && (
              <p role="alert" className="font-label text-label-sm text-on-surface border border-outline-variant p-gutter-sm mt-gutter-sm max-w-sm">
                The API is out of date: it returned no state coordinates, so the globe has nothing to plot. Restart the backend (uvicorn app.main:app) from the latest code.
              </p>
            )}
          </div>
        </div>

        <div data-no-trail className={`${card} xl:absolute xl:left-gutter-lg xl:top-gutter-lg xl:w-80 flex flex-col gap-gutter-md`}>
          <div className="flex flex-col gap-gutter-sm">
            <Label>{meta.data?.sources[0]?.origins ? Object.keys(meta.data.sources[0].origins).join(" · ").replace(/_/g, " ").toUpperCase() : "ARCHIVE"}</Label>
            <h1 className="font-headline text-headline-lg text-balance">A Living Index of Aerial Observations</h1>
            <p className="font-body text-body-sm text-on-surface-variant text-pretty">
              {meta.data
                ? `${fmtInt(meta.data.coverage.records)} archive records, ${yearRange(meta.data.coverage.earliest, meta.data.coverage.latest)}. State-level locations${hint ? `, ${hint} dates` : ""}.`
                : "Loading archive…"}
            </p>
          </div>
          <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-outline-variant">
            <Label>MOST RECORDS</Label>
            {regions.error ? <ErrorNote error={regions.error} /> : regions.loading && !regions.data ? <Loading what="states" /> : null}
            <div className="flex flex-wrap gap-gutter-xs">
              {top.map((r) => (
                <Pill key={r.code} active={selected === r.code} onClick={() => setSelected(r.code)}>
                  {r.name} · {fmtInt(r.count)}
                </Pill>
              ))}
            </div>
          </div>
        </div>

        <aside data-no-trail className={`${card} xl:absolute xl:right-gutter-lg xl:top-gutter-lg xl:w-64 flex flex-col gap-gutter-md`} aria-label="Selected state">
          <div className="flex flex-col gap-gutter-xs">
            <Label>SELECTED STATE</Label>
            <h2 className="font-headline text-headline-lg">{sel ? sel.name : "None selected"}</h2>
            <span className="font-label text-label-sm text-on-surface-variant">
              {sel ? "APPROX. STATE-LEVEL LOCATION" : "Click a node or choose a state"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-gutter-md py-gutter-md border-y border-outline-variant">
            <div>
              <Label className="block">RECORDS</Label>
              <span className="font-headline text-headline-lg text-primary tabular-nums">{sel ? fmtInt(sel.count) : "—"}</span>
            </div>
            <div>
              <Label className="block">SHARE</Label>
              <span className="font-headline text-headline-lg text-on-surface-variant tabular-nums">{sel ? fmtPct(sel.share) : "—"}</span>
            </div>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant text-pretty">
            {sel && peak && peak.count
              ? `Most indexed to ${peak.key} (${fmtInt(peak.count)}). Dates are month-level and show when records were filed.`
              : "Select a state to see its records."}
          </p>
          <Link to={archiveLink} className="inline-flex items-center gap-gutter-sm font-label text-label-md text-primary hover:text-tertiary transition-colors duration-state-change">
            Explore {sel ? sel.name : "selection"} in archive →
          </Link>
        </aside>
      </section>

      <section data-no-trail className="border-t border-outline-variant bg-surface-container-lowest/90 backdrop-blur-sm px-gutter-lg py-gutter-md flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-baseline gap-gutter-md">
            <Label>TIMELINE · RECORDS PER INDEXED YEAR</Label>
            <span className="font-label text-label-md text-primary tabular-nums" aria-live="polite">
              {summary.data ? `${epoch.label.toUpperCase()} · ${fmtInt(summary.data.total)} RECORDS` : "…"}
            </span>
          </div>
          <div className="flex flex-wrap gap-gutter-xs" role="group" aria-label="Epoch">
            {EPOCHS.map((e) => (
              <Pill key={e.key} active={e.key === epochKey} onClick={() => setEpochKey(e.key)}>{e.label}</Pill>
            ))}
          </div>
        </div>
        <TimelapseBar events={events} names={names} onFrame={(frame, fresh, count) => setLapse(frame ? { frame, fresh, key: count } : null)} />
        <div className="flex items-end gap-px h-14" role="img" aria-label="Bar chart of records per year">
          {(years.data ?? []).map((y) => {
            const yr = Number(y.key);
            const inEpoch = !epoch.from || (yr >= Number(epoch.from) && yr <= Number(epoch.to));
            return (
              <div key={y.key} title={`${y.key}: ${fmtInt(y.count)}`} className={`flex-1 min-w-[2px] ${inEpoch ? "bg-primary" : "bg-surface-variant"}`} style={{ height: `${Math.max(2, (y.count / maxYear) * 100)}%` }} />
            );
          })}
        </div>
        {years.error && <ErrorNote error={years.error} />}
      </section>
    </main>
  );
}
