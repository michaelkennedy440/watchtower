import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Sources from "./Sources";
import Archive from "./Archive";

const META = {
  api_version: "0.3.0",
  sources: [{ id: 1, name: "TestSrc", url: "https://example.test", license: "CC BY 4.0", license_status: "verified", is_synthetic: false, attribution: "Credit line", record_count: 10, origins: { us_nara_bluebook: 10 } }],
  coverage: { records: 10, earliest: "1950-01-01T00:00:00", latest: "1960-01-01T00:00:00", by_time_precision: { month: 10 }, by_geo_precision: { region: 10 }, countries: { US: 10 }, us_states_covered: 1,
    field_completeness: { coordinates: 1, state_code: 1, description: 0, shape_known: 0, duration: 0, source_url: 1, time_of_day: 0 } },
  enums: {}, caveats: [], last_ingest: null,
};
const RUNS = [{ id: 1, source_id: 1, started_at: "2026-12-19T17:02:01", finished_at: null, status: "completed", n_read: 10, n_inserted: 10, n_duplicate: 0, n_rejected: 0, n_linked: 0, n_excluded: 7,
  exclusion_note: JSON.stringify({ counts: { hatch: 7 }, reasons: { hatch: "no rights basis for reuse" } }) }];
const LIST = { attribution: ["Credit line"], total: 1, limit: 25, offset: 0, items: [{
  id: 1, source_id: 1, source_record_id: "US-BB-NAID-1", observed_at: "1952-07-01T00:00:00", tz_known: false, time_precision: "month", latitude: 39, longitude: -84, geo_precision: "region",
  city: "Cincinnati", region: null, country: "US", state_code: "OH", shape: "unknown", shape_raw: null, duration_seconds: null, duration_raw: null, description: null, duplicate_of_id: null,
  source_url: "https://catalog.archives.gov/id/1", verification_status: "vetted_government_archive", origin: "us_nara_bluebook", quality_flags: "date_month_precision",
  observed_display: "1952-07", observed_period_end: "1952-07-31", time_of_day_known: false, location_is_approximate: true }] };

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
    const p = new URL(url).pathname;
    const body = p === "/meta" ? META : p === "/ingest/runs" ? RUNS : p === "/sightings" ? LIST : p === "/stats/by-region" ? { items: [], total: 0, resolved: 0, unresolved: 0 } : {};
    return { ok: true, status: 200, statusText: "OK", json: async () => body } as Response;
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("pages", () => {
  it("Sources shows license, credit and exclusions from the API only", async () => {
    render(<MemoryRouter><Sources /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "TestSrc" })).toBeInTheDocument();
    expect(screen.getAllByText("Credit line").length).toBeGreaterThan(0);
    expect(screen.getAllByText("hatch").length).toBeGreaterThan(0);
    expect(screen.getByText("no rights basis for reuse")).toBeInTheDocument();
  });

  it("Archive shows month-level date and approximate precision per row, never a disposition", async () => {
    render(<MemoryRouter><Archive /></MemoryRouter>);
    expect(await screen.findByText("US-BB-NAID-1")).toBeInTheDocument();
    expect(screen.getByText("1952-07")).toBeInTheDocument();
    expect(screen.getByText("State-level approx.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/disposition|unidentified/i)).toBeNull());
  });

  it("shows a clear error when the API is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    render(<MemoryRouter><Archive /></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not reach the WATCHTOWER API/);
  });
});

describe("observatory", () => {
  it("warns when the API returns no state coordinates", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
      const p = new URL(url).pathname;
      const body = p === "/stats/by-region"
        ? { total: 5, resolved: 5, unresolved: 0, items: [{ code: "OH", name: "Ohio", count: 5, share: 1, earliest: "1950-01-01T00:00:00", latest: "1950-01-01T00:00:00" }] }
        : p === "/meta" ? META : p === "/analysis/readiness" ? { total: 5, explainers: [], note: "" } : p === "/stats/summary" ? { total: 5 } : [];
      return { ok: true, status: 200, statusText: "OK", json: async () => body } as Response;
    }));
    const { default: Observatory } = await import("./Observatory");
    HTMLCanvasElement.prototype.getContext = vi.fn(() => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })) as never;
    render(<MemoryRouter><Observatory /></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent(/API is out of date/);
  });
});

describe("Assistant", () => {
  it("shows the model's answer and the records it was grounded in", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ answer: "Two records.", model: "m", grounded_in: ["US-BB-NAID-1"] }), { status: 200 })));
    const { default: Assistant } = await import("./Assistant");
    render(<MemoryRouter><Assistant /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "Ohio 1952?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(await screen.findByText("Two records.")).toBeTruthy();
    expect(screen.getByText(/US-BB-NAID-1/)).toBeTruthy();
  });

  it("shows the server's reason when Ollama is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ detail: "The local model is unavailable. Is Ollama running?" }), { status: 503 })));
    const { default: Assistant } = await import("./Assistant");
    render(<MemoryRouter><Assistant /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "hi" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(await screen.findByText(/Is Ollama running/)).toBeTruthy();
  });
});

describe("Documents", () => {
  it("explains why nothing is loaded when the store is empty", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ query: "x", total_documents: 0, hits: [] }), { status: 200 })));
    const { default: Documents } = await import("./Documents");
    render(<MemoryRouter><Documents /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Search documents"), { target: { value: "balloon" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText(/No documents are loaded yet/)).toBeTruthy();
  });

  it("shows hits with document, page and source", async () => {
    const hit = { document_id: 1, page: 2, title: "Memo", agency: "Agency", source_url: null, source_name: "Src", attribution: null, snippet: "a [balloon] drifted" };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ query: "balloon", total_documents: 1, hits: [hit] }), { status: 200 })));
    const { default: Documents } = await import("./Documents");
    render(<MemoryRouter><Documents /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Search documents"), { target: { value: "balloon" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("Memo")).toBeTruthy();
    expect(screen.getByText(/page 2/)).toBeTruthy();
  });
});
