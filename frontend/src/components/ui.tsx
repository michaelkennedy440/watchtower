import type { ReactNode } from "react";

export const Label = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <span className={`font-label text-label-sm text-outline ${className}`}>{children}</span>
);

export function Pill({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors duration-state-change ${
        active
          ? "bg-primary text-on-primary"
          : "bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-primary hover:border-outline"
      }`}
    >
      {children}
    </button>
  );
}

export const Loading = ({ what = "data" }: { what?: string }) => (
  <p role="status" className="font-label text-label-md text-outline">Loading {what}…</p>
);

export const ErrorNote = ({ error }: { error: Error }) => (
  <p role="alert" className="font-label text-label-md text-on-surface border border-outline-variant p-gutter-md">
    Could not reach the WATCHTOWER API. {error.message}. Is the backend running (uvicorn app.main:app)?
  </p>
);

export function Meter({ value, label, detail }: { value: number; label: string; detail?: string }) {
  return (
    <div className="flex flex-col gap-gutter-xs">
      <div className="flex justify-between font-label text-label-md">
        <span className="text-on-surface-variant">{label}</span>
        <span className="text-primary tabular-nums">{detail ?? `${(value * 100).toFixed(1)}%`}</span>
      </div>
      <div className="h-px bg-outline-variant relative" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={1} aria-label={label}>
        <div className="absolute inset-y-0 left-0 bg-primary h-[3px] -top-px" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      </div>
    </div>
  );
}

export const PageTitle = ({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) => (
  <div className="flex flex-col gap-gutter-sm max-w-3xl">
    <Label>{kicker}</Label>
    <h1 className="font-display text-display-lg text-on-surface text-balance">{title}</h1>
    {children && <p className="font-body text-body-md text-on-surface-variant text-pretty">{children}</p>}
  </div>
);
