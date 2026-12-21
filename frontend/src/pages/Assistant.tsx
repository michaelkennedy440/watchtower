import { FormEvent, useEffect, useRef, useState } from "react";
import { chat, type ChatTurn } from "../api/client";
import { Label, PageTitle } from "../components/ui";

interface Turn extends ChatTurn {
  grounded?: string[];
  error?: boolean;
}

const EXAMPLES = [
  "How many records are there, and how precise are the dates?",
  "What do you have for Ohio in 1952?",
  "What can't this dataset tell us?",
];

export default function Assistant() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [turns, busy]);

  async function ask(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    const next: Turn[] = [...turns, { role: "user", content: question }];
    setTurns(next);
    setText("");
    setBusy(true);
    try {
      const history = next.filter((t) => !t.error).map(({ role, content }) => ({ role, content }));
      const r = await chat(history);
      setModel(r.model);
      setTurns([...next, { role: "assistant", content: r.answer, grounded: r.grounded_in }]);
    } catch (e) {
      setTurns([...next, { role: "assistant", content: e instanceof Error ? e.message : "Request failed", error: true }]);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(text);
  };

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col px-8 py-8">
      <PageTitle kicker="Local assistant" title="Ask the data">
        Answers come from a language model running on this computer, limited to WATCHTOWER's records. It can be wrong: check the Archive.
      </PageTitle>
      <div className="mt-6 flex-1 space-y-5 overflow-y-auto pr-2" aria-live="polite">
        {turns.length === 0 && (
          <div className="space-y-2">
            <Label>Try asking</Label>
            {EXAMPLES.map((x) => (
              <button key={x} onClick={() => void ask(x)} className="block text-left text-sm text-on-surface-variant hover:text-on-surface">
                → {x}
              </button>
            ))}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i}>
            <Label>{t.role === "user" ? "You" : t.error ? "Unavailable" : `Assistant${model ? ` · ${model}` : ""}`}</Label>
            <p className={`mt-1 whitespace-pre-wrap text-sm leading-relaxed ${t.error ? "text-amber-300" : "text-on-surface"}`}>{t.content}</p>
            {!!t.grounded?.length && (
              <p className="mt-1 font-mono text-[11px] text-on-surface-variant">Records in context: {t.grounded.join(", ")}</p>
            )}
          </div>
        ))}
        {busy && <p className="font-mono text-xs text-on-surface-variant">Thinking…</p>}
        <div ref={end} />
      </div>
      <form onSubmit={submit} className="mt-4 flex gap-2 border-t border-outline-variant pt-4">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask about the records…"
          aria-label="Question"
          maxLength={2000}
          className="flex-1 border border-outline-variant bg-surface-container-low px-3 py-2 text-sm outline-none focus:border-on-surface-variant"
        />
        <button disabled={busy || !text.trim()} className="border border-outline-variant px-4 py-2 text-sm disabled:opacity-40">
          Ask
        </button>
      </form>
    </div>
  );
}
