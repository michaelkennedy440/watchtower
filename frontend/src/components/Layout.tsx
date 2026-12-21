import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../api/client";
import { useAsync } from "../api/useAsync";
import { fmtInt, yearRange } from "../lib/format";
import ReactiveGrid from "./ReactiveGrid";

const NAV = [
  { to: "/", label: "Observatory", glyph: "◉", end: true },
  { to: "/archive", label: "Archive", glyph: "☰" },
  { to: "/intelligence", label: "Intelligence", glyph: "∿" },
  { to: "/sources", label: "Sources", glyph: "◈" },
  { to: "/assistant", label: "Assistant", glyph: "✦" },
];

export default function Layout() {
  const meta = useAsync(api.meta, "meta");
  const onObservatory = useLocation().pathname === "/observatory";
  const [trail, setTrail] = useState(() => localStorage.getItem("wt-trail") !== "off");
  useEffect(() => localStorage.setItem("wt-trail", trail ? "on" : "off"), [trail]);
  const m = meta.data;
  const range = m ? yearRange(m.coverage.earliest, m.coverage.latest) : "";
  const approx = m ? !(m.coverage.by_geo_precision["point"] > 0) : false;
  const monthLevel = m ? (m.coverage.by_time_precision["month"] ?? 0) > m.coverage.records / 2 : false;
  return (
    <div className="h-screen flex bg-surface text-on-surface overflow-hidden">
      <aside className="w-14 md:w-56 shrink-0 border-r border-outline-variant bg-surface-container-lowest flex flex-col">
        <div className="flex items-center gap-gutter-md px-gutter-md h-14 border-b border-outline-variant">
          <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
          <Link to="/" className="hidden md:inline font-headline text-headline-md">WATCHTOWER</Link>
        </div>
        <nav aria-label="Primary" className="flex flex-col gap-gutter-xs p-gutter-sm">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              title={n.label}
              className={({ isActive }) =>
                `flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded font-label text-label-md transition-colors duration-state-change ${
                  isActive ? "bg-surface-container-highest text-primary" : "text-on-surface-variant hover:bg-surface-container hover:text-primary"
                }`
              }
            >
              <span aria-hidden="true" className="w-4 text-center">{n.glyph}</span>
              <span className="hidden md:inline">{n.label}</span>
            </NavLink>
          ))}
        </nav>
        {onObservatory ? (
        <button
          type="button"
          role="switch"
          aria-checked={trail}
          onClick={() => setTrail(!trail)}
          title="Toggle the cursor trail effect"
          className="mt-auto mx-gutter-sm mb-gutter-sm flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded font-label text-label-sm text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors duration-state-change"
        >
          <span aria-hidden="true" className="w-4 text-center">{trail ? "✦" : "·"}</span>
          <span className="hidden md:inline">Cursor trail: {trail ? "on" : "off"}</span>
        </button>
        ) : <div className="mt-auto" />}
        <div className="hidden md:flex flex-col gap-gutter-xs p-gutter-md border-t border-outline-variant">
          <span className="font-label text-label-sm text-outline">ARCHIVE {range}</span>
          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">{m ? `${fmtInt(m.coverage.records)} records` : "…"}</span>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="relative flex-1 min-h-0">
          {onObservatory && <ReactiveGrid enabled={trail} />}
          <div className="absolute inset-0 overflow-y-auto z-10">
            <Outlet />
          </div>
        </div>
        <footer className="h-8 shrink-0 border-t border-outline-variant bg-surface-container-lowest px-gutter-md flex items-center justify-between gap-gutter-md font-label text-label-sm text-outline overflow-hidden whitespace-nowrap">
          <span className="truncate">
            {m ? `${fmtInt(m.coverage.records)} records${approx ? " · state-level locations" : ""}${monthLevel ? " · month-level dates" : ""}` : "connecting…"}
          </span>
          <span className="truncate" title={m?.sources.map((x) => x.attribution ?? x.name).join(" · ")}>
            Data: {m?.sources.map((x) => `${x.name} (${x.license?.replace(/ \(.*\)/, "")})`).join(", ")} · not evidence of any particular cause
          </span>
        </footer>
      </div>
    </div>
  );
}
