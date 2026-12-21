import { useSearchParams } from "react-router-dom";
import { api, type Filters, type S } from "../api/client";
import { useAsync } from "../api/useAsync";
import { ErrorNote, Label, Loading, PageTitle } from "../components/ui";
import { fmtInt, geoLabel, humanFlag, splitFlags, timeLabel, yearBounds } from "../lib/format";

const PAGE = 25;

export default function Archive() {
  const [sp, setSp] = useSearchParams();
  const state = sp.get("state") ?? "";
  const from = sp.get("from") ?? "";
  const to = sp.get("to") ?? "";
  const page = Number(sp.get("page") ?? 0);
  const sel = sp.get("id") ? Number(sp.get("id")) : null;
  const f: Filters = { state: state || undefined, ...yearBounds(from, to) };

  const update = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) (v ? n.set(k, v) : n.delete(k));
    if (!("page" in patch) && !("id" in patch)) n.delete("page");
    setSp(n, { replace: true });
  };

  const states = useAsync(() => api.byRegion({}), "states");
  const list = useAsync(() => api.sightings(f, PAGE, page * PAGE), JSON.stringify([f, page]));
  const detail = useAsync(() => (sel ? api.sighting(sel) : Promise.resolve(null)), `d${sel}`);
  const total = list.data?.total ?? 0;

  return (
    <main className="max-w-[1440px] mx-auto px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg">
      <PageTitle kicker="HISTORICAL CASE COLLECTION" title="The Archive Index">
        A catalog of archive records with identifiers, dates at their true precision, and location precision stated for every row.
        Records are catalog entries; most carry no narrative description.
      </PageTitle>

      <form className="flex flex-wrap items-end gap-gutter-md border-y border-outline-variant py-gutter-md" onSubmit={(e) => e.preventDefault()}>
        <label className="flex flex-col gap-gutter-xs">
          <Label>STATE</Label>
          <select value={state} onChange={(e) => update({ state: e.target.value || null })} className="bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-md px-gutter-sm py-gutter-xs">
            <option value="">All states</option>
            {states.data?.items.slice().sort((a, b) => a.name.localeCompare(b.name)).map((r) => (
              <option key={r.code} value={r.code}>{r.name} ({fmtInt(r.count)})</option>
            ))}
          </select>
        </label>
        {([["from", "FROM YEAR", from], ["to", "TO YEAR", to]] as const).map(([k, lab, v]) => (
          <label key={k} className="flex flex-col gap-gutter-xs">
            <Label>{lab}</Label>
            <input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="YYYY" value={v} onChange={(e) => update({ [k]: /^\d{0,4}$/.test(e.target.value) ? e.target.value || null : v || null })} className="w-24 bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-md px-gutter-sm py-gutter-xs" />
          </label>
        ))}
        <span className="font-label text-label-md text-outline ml-auto tabular-nums" aria-live="polite">
          {list.data ? `${fmtInt(total ? page * PAGE + 1 : 0)}–${fmtInt(Math.min(total, (page + 1) * PAGE))} OF ${fmtInt(total)}` : ""}
        </span>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl">
        <section className="lg:col-span-7 flex flex-col gap-gutter-md" aria-label="Records">
          {list.error && <ErrorNote error={list.error} />}
          {list.loading && !list.data && <Loading what="records" />}
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-outline-variant">
                {["Identifier", "Date", "State", "Location precision", "Origin"].map((h) => (
                  <th key={h} scope="col" className="py-gutter-sm pr-gutter-md font-label text-label-sm text-outline font-normal">{h.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((r) => (
                <tr key={r.id} onClick={() => update({ id: String(r.id) })} aria-selected={r.id === sel} className={`border-b border-outline-variant cursor-pointer transition-colors duration-state-change hover:bg-surface-container-low ${r.id === sel ? "bg-surface-container" : ""}`}>
                  <td className="py-gutter-sm pr-gutter-md font-label text-label-md">
                    <button type="button" className="text-left text-primary" onClick={(e) => { e.stopPropagation(); update({ id: String(r.id) }); }}>{r.source_record_id ?? `#${r.id}`}</button>
                  </td>
                  <td className="pr-gutter-md font-label text-label-md tabular-nums">{r.observed_display}</td>
                  <td className="pr-gutter-md font-label text-label-md">{r.state_code ?? "—"}</td>
                  <td className="pr-gutter-md font-label text-label-md text-on-surface-variant">{geoLabel(r.geo_precision)}</td>
                  <td className="font-label text-label-md text-outline">{r.origin ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex gap-gutter-md font-label text-label-md">
            <button type="button" disabled={page === 0} onClick={() => update({ page: page ? String(page - 1) : null })} className="text-primary disabled:text-outline">← Previous</button>
            <button type="button" disabled={(page + 1) * PAGE >= total} onClick={() => update({ page: String(page + 1) })} className="text-primary disabled:text-outline">Next →</button>
          </div>
        </section>
        <Detail rec={detail.data} loading={detail.loading && !!sel} error={detail.error} />
      </div>
    </main>
  );
}

function Detail({ rec, loading, error }: { rec: S["SightingDetail"] | null; loading: boolean; error: Error | null }) {
  return (
    <aside className="lg:col-span-5 border-l border-outline-variant pl-gutter-lg flex flex-col gap-gutter-md" aria-label="Selected record">
      <Label>SELECTED RECORD</Label>
      {error && <ErrorNote error={error} />}
      {loading && <Loading what="record" />}
      {!rec && !loading && <p className="font-body text-body-md text-on-surface-variant">Select a row to see its provenance and precision.</p>}
      {rec && (
        <>
          <h2 className="font-headline text-headline-lg">{rec.source_record_id}</h2>
          <dl className="grid grid-cols-2 gap-gutter-md font-label text-label-md">
            <div><dt className="text-outline">DATE</dt><dd className="text-primary tabular-nums">{rec.observed_display}</dd><dd className="text-on-surface-variant">{timeLabel(rec.time_precision)}</dd></div>
            <div><dt className="text-outline">STATE / PLACE</dt><dd className="text-primary">{rec.state_code ?? "—"}</dd><dd className="text-on-surface-variant">{rec.city ?? ""}</dd></div>
            <div className="col-span-2"><dt className="text-outline">APPROX. CENTROID</dt>
              <dd className="text-on-surface-variant">{rec.latitude != null ? `${rec.latitude.toFixed(2)}°, ${rec.longitude?.toFixed(2)}° · ${geoLabel(rec.geo_precision)}` : "No usable coordinates"}</dd></div>
          </dl>
          <div className="flex flex-col gap-gutter-xs">
            <Label>ARCHIVAL ABSTRACT</Label>
            <p className="font-body text-body-sm text-on-surface-variant">{rec.description ?? "No narrative in the source: this is a catalog entry for a case file."}</p>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <Label>DATA QUALITY NOTES</Label>
            <ul className="font-label text-label-sm text-on-surface-variant list-disc pl-gutter-md">
              {splitFlags(rec.quality_flags).map((fl) => <li key={fl}>{humanFlag(fl)}</li>)}
            </ul>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <Label>SOURCE CITATIONS</Label>
            {rec.source_url && <a href={rec.source_url} target="_blank" rel="noreferrer noopener" className="font-label text-label-md text-primary hover:text-tertiary">View original record ↗</a>}
            <span className="font-label text-label-sm text-outline">{rec.source.attribution}</span>
            <span className="font-label text-label-sm text-outline">Status: {rec.verification_status?.replace(/_/g, " ")} (a genuine archive entry, not a verified sighting)</span>
          </div>
          <details>
            <summary className="font-label text-label-sm text-outline cursor-pointer">RAW RECORD AS RECEIVED</summary>
            <pre className="font-label text-label-sm text-on-surface-variant whitespace-pre-wrap break-words mt-gutter-sm">{JSON.stringify(rec.raw_record, null, 2)}</pre>
          </details>
        </>
      )}
    </aside>
  );
}
