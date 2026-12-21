import { api } from "../api/client";
import { useAsync } from "../api/useAsync";
import { ErrorNote, Label, Loading, PageTitle } from "../components/ui";
import { fmtInt, parseExclusions } from "../lib/format";

export default function Sources() {
  const meta = useAsync(api.meta, "meta");
  const runs = useAsync(api.runs, "runs");
  const m = meta.data;
  const latest = runs.data?.[0];
  const excluded = parseExclusions(latest?.exclusion_note);

  return (
    <main className="max-w-[1440px] mx-auto px-gutter-xl py-gutter-lg flex flex-col gap-section">
      <PageTitle kicker="PROVENANCE & LINEAGE" title="Data Sources & Lineage">
        Where every record came from, under what license, and what was left out. Nothing is ingested until its permitted use is established.
      </PageTitle>
      {meta.error && <ErrorNote error={meta.error} />}
      {meta.loading && !m && <Loading what="sources" />}

      {m?.sources.map((s) => (
        <section key={s.id} className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl border-t border-outline-variant pt-gutter-md">
          <div className="lg:col-span-5 flex flex-col gap-gutter-sm">
            <Label>ACTIVE SOURCE · {s.license_status.toUpperCase()}</Label>
            <h2 className="font-headline text-headline-lg">{s.name}</h2>
            <a href={s.url ?? "#"} target="_blank" rel="noreferrer noopener" className="font-label text-label-md text-primary">{s.url} ↗</a>
            <dl className="font-label text-label-md grid grid-cols-[auto_1fr] gap-x-gutter-md gap-y-gutter-xs mt-gutter-sm">
              <dt className="text-outline">LICENSE</dt><dd>{s.license}</dd>
              <dt className="text-outline">RECORDS</dt><dd className="tabular-nums">{fmtInt(s.record_count)}</dd>
              <dt className="text-outline">UPSTREAM</dt><dd>{Object.entries(s.origins).map(([k, n]) => `${k} (${fmtInt(n)})`).join(", ")}</dd>
              <dt className="text-outline">CREDIT</dt><dd className="text-on-surface-variant break-words">{s.attribution}</dd>
            </dl>
            <p className="font-body text-body-sm text-on-surface-variant text-pretty">
              The compilation is licensed CC BY 4.0 by UAPDrop. The underlying records are National Archives catalog entries, described by UAPDrop as public domain;
              we have not independently verified the National Archives' own rights statement.
            </p>
          </div>

          <div className="lg:col-span-7">
            <Lineage name={s.name} count={s.record_count} upstream={Object.keys(s.origins)} excluded={excluded} />
          </div>
        </section>
      ))}

      <section className="flex flex-col gap-gutter-md border-t border-outline-variant pt-gutter-md">
        <h2 className="font-headline text-headline-md">Left out for unclear usage rights</h2>
        {excluded.length === 0 && <Label>No exclusions recorded in the latest run.</Label>}
        {excluded.map((x) => (
          <div key={x.key} className="grid grid-cols-12 gap-gutter-md font-label text-label-md border-b border-outline-variant pb-gutter-sm">
            <span className="col-span-3 text-primary">{x.key}</span>
            <span className="col-span-2 tabular-nums">{fmtInt(x.count)} records</span>
            <span className="col-span-7 text-on-surface-variant">{x.reason}</span>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-gutter-md border-t border-outline-variant pt-gutter-md">
        <h2 className="font-headline text-headline-md">Ingestion ledger</h2>
        {runs.error && <ErrorNote error={runs.error} />}
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-outline-variant">
              {["Run", "Started (UTC)", "Status", "Read", "Inserted", "Duplicate", "Rejected", "Excluded"].map((h) => (
                <th key={h} scope="col" className="py-gutter-sm font-label text-label-sm text-outline font-normal">{h.toUpperCase()}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {runs.data?.map((r) => (
              <tr key={r.id} className="border-b border-outline-variant font-label text-label-md tabular-nums">
                <td className="py-gutter-sm">{r.id}</td>
                <td>{r.started_at.replace("T", " ").slice(0, 16)}</td>
                <td>{r.status.toUpperCase()}</td>
                <td>{fmtInt(r.n_read)}</td><td>{fmtInt(r.n_inserted)}</td><td>{fmtInt(r.n_duplicate)}</td><td>{fmtInt(r.n_rejected)}</td><td>{fmtInt(r.n_excluded)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}

/** Simple left-to-right lineage: upstream archive → compilation → WATCHTOWER, plus excluded and planned nodes. */
function Lineage({ name, count, upstream, excluded }: { name: string; count: number; upstream: string[]; excluded: { key: string; count: number }[] }) {
  const Node = ({ x, y, t, sub, dashed }: { x: number; y: number; t: string; sub: string; dashed?: boolean }) => (
    <g>
      <rect x={x} y={y} width={190} height={44} rx={4} fill="#0A0A0B" stroke={dashed ? "#7D7F85" : "#F2F2F0"} strokeDasharray={dashed ? "4 4" : undefined} />
      <text x={x + 10} y={y + 19} fill={dashed ? "#B8B9BE" : "#F2F2F0"} fontSize="12" fontFamily="Spline Sans Mono">{t}</text>
      <text x={x + 10} y={y + 34} fill="#7D7F85" fontSize="10" fontFamily="Spline Sans Mono">{sub}</text>
    </g>
  );
  const rows = excluded.slice(0, 3);
  return (
    <svg viewBox="0 0 640 300" className="w-full" role="img" aria-label="Data lineage diagram">
      <line x1={190} y1={46} x2={225} y2={46} stroke="#F2F2F0" /><line x1={415} y1={46} x2={450} y2={46} stroke="#F2F2F0" />
      <Node x={0} y={24} t={upstream[0] ?? "upstream"} sub="NARA catalog entries" />
      <Node x={225} y={24} t={name} sub="CC BY 4.0 compilation" />
      <Node x={450} y={24} t="WATCHTOWER" sub={`${fmtInt(count)} records`} />
      {rows.map((x, i) => <Node key={x.key} x={225} y={100 + i * 56} t={x.key} sub={`excluded · ${fmtInt(x.count)} records`} dashed />)}
      <text x={0} y={284} fill="#7D7F85" fontSize="10" fontFamily="Spline Sans Mono">DASHED = EXCLUDED OR NOT CONNECTED. PLANNED CONNECTORS (WEATHER, ORBITAL, AIRSPACE, TELEMETRY) HAVE NO DATA.</text>
    </svg>
  );
}
