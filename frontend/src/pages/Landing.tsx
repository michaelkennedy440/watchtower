import { useMemo } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAsync } from "../api/useAsync";
import Globe, { type GlobeNode } from "../components/Globe";
import ReactiveGrid from "../components/ReactiveGrid";
import { fmtInt, fmtPct, yearRange } from "../lib/format";

const NAV = [
  { to: "/observatory", label: "Observatory" },
  { to: "/archive", label: "Archive" },
  { to: "/intelligence", label: "Intelligence" },
  { to: "/sources", label: "Sources" },
  { to: "/assistant", label: "Assistant" },
];

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-on-surface";

export default function Landing() {
  const meta = useAsync(api.meta, "meta");
  const regions = useAsync(() => api.byRegion({}), "landing-regions");
  const nodes: GlobeNode[] = useMemo(
    () =>
      (regions.data?.items ?? [])
        .filter((r) => r.mean_latitude != null && r.mean_longitude != null)
        .map((r) => ({ code: r.code, name: r.name, count: r.count, lat: r.mean_latitude!, lon: r.mean_longitude! })),
    [regions.data],
  );
  const c = meta.data?.coverage;
  const n = c?.records ?? 0;
  const share = (x: number) => (n ? fmtPct(x / n, 0) : "");
  const noNarrative = meta.data ? 1 - meta.data.coverage.field_completeness.description : 0;
  const monthN = c?.by_time_precision["month"] ?? 0;
  const regionN = c?.by_geo_precision["region"] ?? 0;
  const nearlyAll = n > 0 && [monthN / n, regionN / n, noNarrative].every((x) => x >= 0.99);
  const attribution = meta.data?.sources.find((s) => !s.is_synthetic)?.attribution;

  return (
    <div className="relative min-h-screen bg-surface text-on-surface overflow-x-hidden">
      <ReactiveGrid enabled />
      <header data-no-trail className="relative z-20 flex items-center justify-between px-6 md:px-12 h-20">
        <Link to="/" className={`font-headline text-headline-md ${focus}`}>WATCHTOWER</Link>
        <nav aria-label="Primary" className="flex gap-5 md:gap-8 font-body text-body-md text-on-surface-variant">
          {NAV.map((x, i) => (
            <Link key={x.to} to={x.to} className={`${i > 1 ? "hidden md:inline" : ""} hover:text-on-surface transition-colors ${focus}`}>{x.label}</Link>
          ))}
        </nav>
      </header>

      <section className="relative min-h-[calc(100vh-5rem)] flex items-end">
        <div className="wt-globe-in pointer-events-none md:pointer-events-auto absolute right-[-18vw] md:right-[-6vw] top-1/2 -translate-y-1/2 opacity-25 md:opacity-100">
          <Globe nodes={nodes} selected={null} onSelect={() => {}} style={{ width: "min(118vh, 78vw)", aspectRatio: "1 / 1", touchAction: "pan-y" }} />
        </div>
        <div data-no-trail className="relative z-10 px-6 md:px-12 pb-16 md:pb-24 max-w-[44rem]">
          <h1 className="font-display text-[clamp(2.5rem,6.2vw,5rem)] leading-[1.04] tracking-[-0.02em] text-balance">
            A record of what was reported, and how well it was recorded.
          </h1>
          <p className="mt-6 max-w-[34rem] font-body text-[1.0625rem] leading-7 text-on-surface-variant">
            WATCHTOWER collects publicly released reports of unidentified aerial phenomena and shows each one at the
            precision it was written down. A report is a report. It is not evidence of any particular cause.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
            <Link to="/observatory" className={`bg-on-surface text-surface px-6 py-3 font-title text-title-md hover:bg-white transition-colors ${focus}`}>
              Open the Observatory
            </Link>
            <Link to="/sources" className={`font-title text-title-md text-on-surface-variant hover:text-on-surface underline underline-offset-8 decoration-outline-variant ${focus}`}>
              See where the data comes from
            </Link>
          </div>
        </div>
      </section>

      <section data-no-trail className="relative z-10 border-t border-outline-variant px-6 md:px-12 py-24 md:py-32">
        <h2 className="font-display text-headline-lg">What these records can and can't say</h2>
        <p className="mt-8 max-w-[40rem] font-display text-[1.375rem] leading-[1.6] text-on-surface-variant min-h-[10rem]">
          {c ? (
            <>
              The archive holds {fmtInt(n)} reports from {yearRange(c.earliest, c.latest)}.{" "}
              {nearlyAll
                ? "Almost every one gives only a month, places the event at a state rather than a site, and carries no description."
                : `${share(monthN)} give a month but no day, ${share(regionN)} are placed at a state rather than a site, and ${fmtPct(noNarrative, 0)} carry no description.`}{" "}
              That is enough to count and compare reports by year and by
              state. It is not enough to check any single report against the weather, aircraft or satellites. That needs a source
              with an exact time and place.
            </>
          ) : meta.error ? (
            "The data service is not responding. Start the API and reload this page."
          ) : (
            ""
          )}
        </p>
        <Link to="/intelligence" className={`mt-8 inline-block font-title text-title-md underline underline-offset-8 decoration-outline-variant hover:decoration-on-surface ${focus}`}>
          See the analyses and their limits
        </Link>
      </section>

      <footer data-no-trail className="relative z-10 border-t border-outline-variant px-6 md:px-12 py-8 font-body text-body-sm text-on-surface-variant max-w-[56rem]">
        {attribution ? <p>{attribution}</p> : null}
        <p className="mt-2">Open source. Runs on your computer. Nothing here is sent to an outside service.</p>
      </footer>
    </div>
  );
}
