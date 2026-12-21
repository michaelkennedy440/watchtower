import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Filters } from "../api/client";
import { useAsync } from "../api/useAsync";
import Globe, { type GlobeNode } from "../components/Globe";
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
  const ready = useAsync(() => api.readiness(), "ready");
  const stateYears = useAsync(() => (selected ? api.byYear({ ...f, state: selected }) : Promise.resolve(null)), `sy${selected}${fk}`);

  const nodes: GlobeNode[] = useMemo(
    () =>
      (regions.data?.items ?? [])
        .filter((r) => r.mean_latitude != null && r.mean_longitude != null)
        .map((r) => ({ code: r.code, name: r.name, count: r.count, lat: r.mean_latitude!, lon: r.mean_longitude! })),
    [regions.data],
  );
  const top = (regions.data?.items ?? []).slice(0, 6);
  const sel = regions.data?.items.find((r) => r.code === selected) ?? null;
  const peak = stateYears.data?.reduce((a, b) => (b.count > a.count ? b : a), { key: "", count: 0 });
  const maxYear = Math.max(1, ...(years.data ?? []).map((y) => y.count));
  const hint = meta.data?.coverage.by_time_precision["month"] ? "month-level" : "";

  const archiveLink = `/archive?${new URLSearchParams({
    ...(selected ? { state: selected } : {}),
    ...(epoch.from ? { from: epoch.from, to: epoch.to! } : {}),
  })}`;

  return (
    <main className="max-w-[1440px] mx-auto px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center min-h-[560px]">
        <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-sm">
            <Label>{meta.data?.sources[0]?.origins ? Object.keys(meta.data.sources[0].origins).join(" · ").toUpperCase() : "ARCHIVE"}</Label>
            <h1 className="font-display text-display-lg text-balance">A Living Index of Aerial Observations</h1>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              {meta.data
                ? `Explore ${fmtInt(meta.data.coverage.records)} archive records spanning ${yearRange(meta.data.coverage.earliest, meta.data.coverage.latest)}. Locations are state-level approximations; dates are ${hint || "of mixed precision"}.`
                : "Loading archive…"}
            </p>
          </div>
          <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-outline-variant">
            <Label>SELECT STATE · MOST RECORDS FIRST</Label>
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

        <div className="lg:col-span-5 flex flex-col items-center">
          <Globe nodes={nodes} selected={selected} onSelect={setSelected} />
          {regions.data && regions.data.items.length > 0 && nodes.length === 0 && (
            <p role="alert" className="font-label text-label-sm text-on-surface border border-outline-variant p-gutter-sm mt-gutter-sm">
              The API is out of date: it returned no state coordinates, so the globe has nothing to plot. Restart the backend (uvicorn app.main:app) from the latest code.
            </p>
          )}
          <Label className="mt-gutter-xs text-center">DRAG TO ORBIT · NODES = MEAN OF APPROXIMATE STATE-LEVEL COORDINATES, NOT EVENT LOCATIONS</Label>
        </div>

        <aside className="lg:col-span-3 flex flex-col gap-gutter-lg border-l border-outline-variant pl-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <Label>SELECTED STATE</Label>
            <h2 className="font-headline text-headline-lg">{sel ? sel.name : "None selected"}</h2>
            <span className="font-label text-label-sm text-on-surface-variant">
              {sel ? `${sel.mean_latitude?.toFixed(1)}°, ${sel.mean_longitude?.toFixed(1)}° · MEAN APPROX. COORDINATES` : "Click a node or choose a state"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-gutter-md py-gutter-md border-y border-outline-variant">
            <div>
              <Label className="block">RECORDS</Label>
              <span className="font-headline text-headline-lg text-primary tabular-nums">{sel ? fmtInt(sel.count) : "—"}</span>
            </div>
            <div>
              <Label className="block">SHARE OF SELECTION</Label>
              <span className="font-headline text-headline-lg text-on-surface-variant tabular-nums">{sel ? fmtPct(sel.share) : "—"}</span>
            </div>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <Label>TEMPORAL NOTE</Label>
            <p className="font-body text-body-sm text-on-surface-variant text-pretty">
              {sel && peak && peak.count
                ? `Most records for ${sel.name} in this selection are indexed to ${peak.key} (${fmtInt(peak.count)} of ${fmtInt(sel.count)}). Dates are month-level, so this reflects when records were filed, not event timing.`
                : "Select a state to see when its records cluster."}
            </p>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <Label>ANALYSIS LAYERS</Label>
            <span className="font-label text-label-sm text-on-surface">01. Archive records (active)</span>
            {ready.data?.explainers.map((e, i) => (
              <span key={e.name} className="font-label text-label-sm text-outline">
                {String(i + 2).padStart(2, "0")}. {e.name.replace(/_/g, " ")} ({e.provider_configured ? "connected" : "not connected"}; {fmtInt(e.eligible)} eligible records)
              </span>
            ))}
          </div>
          <Link to={archiveLink} className="inline-flex items-center gap-gutter-sm font-label text-label-md text-primary hover:text-tertiary transition-colors duration-state-change">
            Explore {sel ? sel.name : "selection"} in archive →
          </Link>
        </aside>
      </section>

      <section className="border-t border-outline-variant pt-gutter-md flex flex-col gap-gutter-md">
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
        <div className="flex items-end gap-px h-24" role="img" aria-label="Bar chart of records per year">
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
