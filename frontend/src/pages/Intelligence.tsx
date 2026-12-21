import { useState } from "react";
import { api, type S } from "../api/client";
import { useAsync } from "../api/useAsync";
import SeasonalityChart from "../components/SeasonalityChart";
import { ErrorNote, Label, Loading, Meter, PageTitle, Pill } from "../components/ui";
import { FIELD_LABELS, fmtInt, fmtPct, yearRange } from "../lib/format";

const PLANNED = [
  ["Weather", "Historical surface weather and cloud conditions"],
  ["Orbital", "Satellite pass and re-entry windows (post-1957)"],
  ["Airspace", "Flight corridor and test-range overlays"],
  ["Telemetry", "Radar, optical and acoustic station logs"],
];

const TABS = [["season", "Seasonality"], ["regions", "Regions"], ["complete", "Completeness"], ["checks", "Explanation checks"]] as const;

export default function Intelligence() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("season");
  const meta = useAsync(api.meta, "meta");
  const season = useAsync(() => api.seasonality(), "season");
  const cap = useAsync(() => api.perCapita(), "cap");
  const regions = useAsync(() => api.byRegion(), "regions");
  const ready = useAsync(() => api.readiness(), "ready");
  const m = meta.data;

  const distinct = season.data?.months.filter((x) => x.ratio_ci95[0] > 1 || x.ratio_ci95[1] < 1) ?? [];

  return (
    <main className="max-w-[1440px] mx-auto px-gutter-xl py-gutter-lg flex flex-col gap-gutter-xl">
      <PageTitle kicker="EMPIRICAL PATTERNS & COMPLETENESS" title="Data Intelligence">
        Distributions, regional proportions and field completeness across {m ? yearRange(m.coverage.earliest, m.coverage.latest) : "the"} archive.
        Descriptive analysis only: no predictive modelling, no scoring of individual records.
      </PageTitle>

      <div className="flex flex-wrap gap-gutter-xs" role="tablist" aria-label="Analysis sections">
        {TABS.map(([k, label]) => (
          <Pill key={k} active={tab === k} onClick={() => setTab(k)}>{label}</Pill>
        ))}
      </div>

      {tab === "season" && (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl">
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md">Seasonal pattern of filed records</h2>
          {season.error && <ErrorNote error={season.error} />}
          {season.loading && !season.data && <Loading what="seasonality" />}
          {season.data?.status === "ok" && (
            <>
              <SeasonalityChart months={season.data.months} />
              <p className="font-body text-body-sm text-on-surface-variant text-pretty">
                Each point is observed ÷ expected records for that calendar month (1.0 = flat), with a 95% interval from resampling whole years.
                Months whose interval excludes 1: <span className="text-primary">{distinct.length ? distinct.map((d) => d.name).join(", ") : "none"}</span>.
                Effect size {season.data.effect_size} (small). This describes when records were filed in this archive; it does not explain why.
              </p>
            </>
          )}
          {season.data?.status === "insufficient_data" && <p className="font-label text-label-md text-outline">Not enough records for a seasonal estimate.</p>}
          <details>
            <summary className="font-label text-label-sm text-outline cursor-pointer">LIMITATIONS ({season.data?.caveats.length ?? 0})</summary>
            <ul className="font-label text-label-sm text-outline list-disc pl-gutter-md mt-gutter-sm">
              {season.data?.caveats.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </details>
        </div>
      </section>
      )}

      {tab === "regions" && (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl">
        <div className="lg:col-span-4 flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md">Share of records by state</h2>
          {regions.data?.items.slice(0, 8).map((r) => <Meter key={r.code} value={r.share} label={r.name} detail={`${fmtInt(r.count)} · ${fmtPct(r.share)}`} />)}
          {regions.data && regions.data.unresolved > 0 && (
            <Label>{fmtInt(regions.data.unresolved)} records name no single state and are not assigned.</Label>
          )}
        </div>
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md">Reporting rate per 100,000 person-years</h2>
          {cap.error && <ErrorNote error={cap.error} />}
          {cap.data && <PerCapitaTable data={cap.data} />}
        </div>
      </section>
      )}

      {tab === "complete" && (
      <section className="max-w-2xl flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md">Dataset completeness</h2>
          <Label>SHARE OF {m ? fmtInt(m.coverage.records) : ""} RECORDS WITH EACH FIELD</Label>
          {m && (Object.keys(FIELD_LABELS) as (keyof S["FieldCompleteness"])[]).map((k) => <Meter key={k} value={m.coverage.field_completeness[k]} label={FIELD_LABELS[k]} />)}
          <ul className="font-label text-label-sm text-outline list-disc pl-gutter-md">{m?.caveats.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      </section>
      )}

      {tab === "checks" && (
      <section className="max-w-2xl flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md">Explanation checks</h2>
          <Label>CHECKS AGAINST CONVENTIONAL EXPLANATIONS · NO EXTERNAL DATA CONNECTED</Label>
          {ready.data?.explainers.map((e) => (
            <div key={e.name} className="border-t border-outline-variant pt-gutter-sm flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-primary">{e.name.replace(/_/g, " ").toUpperCase()}</span>
              <span className="font-body text-body-sm text-on-surface-variant">{e.description}</span>
              <span className="font-label text-label-sm text-outline">
                {fmtInt(e.eligible)} of {fmtInt(ready.data!.total)} records eligible · needs {e.requires.time_precision}-level {e.requires.tz_known ? "UTC " : ""}time and {e.requires.geo_precision} location
              </span>
              <span className="font-label text-label-sm text-outline">Main reason: {Object.entries(e.ineligible_reasons).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "none"}</span>
            </div>
          ))}
          {PLANNED.map(([n, d]) => (
            <div key={n} className="border-t border-outline-variant pt-gutter-sm flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface-variant">{n.toUpperCase()} · PLANNED</span>
              <span className="font-body text-body-sm text-outline">{d}. Not connected; needs a licensed data source and records with exact time and place.</span>
            </div>
          ))}
        </div>
      </section>
      )}
    </main>
  );
}

function PerCapitaTable({ data }: { data: S["PerCapita"] }) {
  if (data.status !== "ok") return <p className="font-label text-label-md text-outline">Not enough data.</p>;
  return (
    <>
      <p className="font-body text-body-sm text-on-surface-variant max-w-3xl">
        National rate {data.national_rate_per_100k_person_years} reports per 100,000 person-years. Rates compare how often records were filed relative to population,
        which can reflect where reports were collected rather than where events occurred. Rows with fewer than {data.min_count_for_ci} records have no interval and are unreliable.
      </p>
      <table className="w-full max-w-4xl text-left">
        <thead>
          <tr className="border-b border-outline-variant">
            {["State", "Records", "Rate", "× national", "95% interval"].map((h) => <th key={h} scope="col" className="py-gutter-sm font-label text-label-sm text-outline font-normal">{h.toUpperCase()}</th>)}
          </tr>
        </thead>
        <tbody>
          {data.items.slice(0, 10).map((r) => (
            <tr key={r.code} className={`border-b border-outline-variant font-label text-label-md tabular-nums ${r.ci95 ? "" : "text-outline"}`}>
              <td className="py-gutter-sm">{r.name}</td>
              <td>{fmtInt(r.count)}</td>
              <td>{r.rate_per_100k_person_years}</td>
              <td>{r.relative_to_national}</td>
              <td>{r.ci95 ? `${r.ci95[0]}–${r.ci95[1]}` : "unreliable (n < 20)"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
