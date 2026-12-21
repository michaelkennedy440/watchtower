import { FormEvent, useState } from "react";
import { api } from "../api/client";
import type { S } from "../api/client";
import { Label, PageTitle } from "../components/ui";

export default function Documents() {
  const [text, setText] = useState("");
  const [res, setRes] = useState<S["DocumentSearch"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (text.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      setRes(await api.documents(text.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <PageTitle kicker="Document search" title="Search the documents">
        Full-text search over the pages of released documents. Each result names its document, page and source.
      </PageTitle>
      <form onSubmit={submit} className="mt-6 flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Search documents"
          placeholder="Search for a word or phrase…"
          maxLength={200}
          className="flex-1 border border-outline-variant bg-surface-container-low px-3 py-2 text-sm outline-none focus:border-on-surface-variant"
        />
        <button disabled={busy || text.trim().length < 2} className="border border-outline-variant px-4 py-2 text-sm disabled:opacity-40">Search</button>
      </form>
      {error && <p className="mt-6 text-sm text-amber-300">{error}</p>}
      {res && res.total_documents === 0 && (
        <p className="mt-8 text-sm text-on-surface-variant max-w-xl">
          No documents are loaded yet. Documents are added only after their source's usage terms are verified. See Sources for what is
          pending and why.
        </p>
      )}
      {res && res.total_documents > 0 && res.hits.length === 0 && (
        <p className="mt-8 text-sm text-on-surface-variant">No pages match “{res.query}” in {res.total_documents} documents.</p>
      )}
      <ul className="mt-6 divide-y divide-outline-variant">
        {res?.hits.map((h) => (
          <li key={`${h.document_id}-${h.page}`} className="py-4">
            <p className="font-title text-title-md">{h.title}</p>
            <Label>{[h.agency, `page ${h.page}`, h.source_name].filter(Boolean).join(", ")}</Label>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">{h.snippet}</p>
            {h.source_url && (
              <a href={h.source_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs underline underline-offset-4">Open original</a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
