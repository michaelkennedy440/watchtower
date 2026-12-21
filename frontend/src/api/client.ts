import type { components } from "./schema";

export type S = components["schemas"];

const BASE: string = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";

export interface Filters {
  start?: string;
  end?: string;
  state?: string;
  country?: string;
  shape?: string;
  origin?: string;
}

type Params = Record<string, string | number | boolean | undefined>;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function get<T>(path: string, params: Params = {}): Promise<T> {
  const url = new URL(path, BASE);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  const res = await fetch(url);
  if (!res.ok) throw new ApiError(res.status, `${res.status} ${res.statusText} for ${path}`);
  return (await res.json()) as T;
}

export const api = {
  meta: () => get<S["Meta"]>("/meta"),
  summary: (f: Filters = {}) => get<S["Summary"]>("/stats/summary", { ...f }),
  byRegion: (f: Filters = {}) => get<S["RegionStats"]>("/stats/by-region", { ...f }),
  byYear: (f: Filters = {}) => get<S["CountRow"][]>("/stats/by-year", { ...f }),
  sightings: (f: Filters = {}, limit = 25, offset = 0) => get<S["SightingPage"]>("/sightings", { ...f, limit, offset }),
  sighting: (id: number) => get<S["SightingDetail"]>(`/sightings/${id}`),
  seasonality: (f: Filters = {}) => get<S["Seasonality"]>("/analysis/seasonality", { ...f }),
  perCapita: (f: Filters = {}) => get<S["PerCapita"]>("/analysis/per-capita", { ...f }),
  readiness: (f: Filters = {}) => get<S["Readiness"]>("/analysis/readiness", { ...f }),
  byMonthState: (f: Filters = {}) => get<S["MonthStateRow"][]>("/stats/by-month-state", { ...f }),
  documents: (q: string) => get<S["DocumentSearch"]>("/documents/search", { q }),
  runs: () => get<S["IngestRunOut"][]>("/ingest/runs"),
};

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** Ask the local assistant. Errors carry the server's explanation (e.g. Ollama not running). */
export async function chat(messages: ChatTurn[]): Promise<S["ChatReply"]> {
  const res = await fetch(new URL("/chat", BASE), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages }),
  });
  if (!res.ok) {
    const detail = await res.json().then((j) => (typeof j.detail === "string" ? j.detail : null)).catch(() => null);
    throw new ApiError(res.status, detail ?? `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as S["ChatReply"];
}
