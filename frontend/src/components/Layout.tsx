import { NavLink, Outlet } from "react-router-dom";
import { api } from "../api/client";
import { useAsync } from "../api/useAsync";
import { fmtInt, yearRange } from "../lib/format";

const NAV = [
  { to: "/", label: "Observatory", end: true },
  { to: "/archive", label: "Archive" },
  { to: "/intelligence", label: "Intelligence" },
  { to: "/sources", label: "Sources" },
];

export default function Layout() {
  const meta = useAsync(api.meta, "meta");
  const m = meta.data;
  const range = m ? yearRange(m.coverage.earliest, m.coverage.latest) : "";
  const approx = m ? !(m.coverage.by_geo_precision["point"] > 0) : false;
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="border-b border-outline-variant bg-surface sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-gutter-xl py-gutter-md flex flex-wrap items-center justify-between gap-gutter-lg">
          <div className="flex items-center gap-gutter-md">
            <span className="w-2.5 h-2.5 rounded-full bg-primary inline-block" aria-hidden="true" />
            <span className="font-headline text-headline-md">WATCHTOWER</span>
            {range && <span className="font-label text-label-sm text-outline">OBSERVATORY · {range}</span>}
          </div>
          <nav aria-label="Primary" className="flex items-center gap-gutter-xl">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `py-gutter-xs border-b font-label text-label-md transition-colors duration-state-change ${
                    isActive ? "border-primary text-primary" : "border-transparent text-on-surface-variant hover:text-primary"
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="font-label text-label-sm text-outline tabular-nums">
            {m ? `${fmtInt(m.coverage.records)} ENTRIES${approx ? " · APPROX. GEO" : ""}` : "…"}
          </div>
        </div>
      </header>
      <div className="flex-1 w-full"><Outlet /></div>
      <footer className="border-t border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-gutter-xl py-gutter-md flex flex-col gap-gutter-xs">
          {m?.sources.map((s) => (
            <span key={s.id} className="font-label text-label-sm text-outline">DATA: {s.attribution ?? s.name}</span>
          ))}
          <span className="font-label text-label-sm text-outline">
            Counts are of archive records, not evidence of any particular cause. Descriptive analysis only.
          </span>
        </div>
      </footer>
    </div>
  );
}
