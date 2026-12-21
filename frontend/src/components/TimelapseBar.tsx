import { useEffect, useRef, useState } from "react";
import { fmtInt } from "../lib/format";
import { frameAt, type Frame, type TimelapseEvent } from "../lib/timelapse";

/** Records revealed per second at 1x: slow enough that each one is seen arriving. */
const BASE_RATE = 10;
const SPEEDS = [1, 4, 16] as const;

interface Props {
  events: TimelapseEvent[];
  names: Record<string, string>;
  /** `fresh` are the state codes of records revealed since the last call. `frame` is null when the time-lapse is off. */
  onFrame: (frame: Frame | null, fresh: string[], count: number) => void;
}

const btn = "border border-outline-variant px-3 py-1 font-label text-label-md hover:border-on-surface-variant transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-on-surface";

/** Replays the archive record by record. Months are indexed (filing) months; order within a month is not an event order. */
export default function TimelapseBar({ events, names, onFrame }: Props) {
  const N = events.length;
  const [n, setN] = useState<number | null>(null); // records revealed; null = off
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const shown = useRef(0);
  const emit = useRef(onFrame);
  emit.current = onFrame;

  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now(), acc = 0;
    const tick = (now: number) => {
      acc += ((now - last) / 1000) * BASE_RATE * speed;
      last = now;
      const k = Math.floor(acc);
      if (k > 0) {
        acc -= k;
        setN((cur) => {
          const next = Math.min(N, (cur ?? 0) + k);
          if (next >= N) setPlaying(false);
          return next;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, N]);

  useEffect(() => {
    if (n === null) {
      shown.current = 0;
      emit.current(null, [], 0);
      return;
    }
    const from = n > shown.current ? shown.current : n; // scrubbing backward emits no rings
    const fresh = [...new Set(events.slice(from, n).map((e) => e.code))];
    shown.current = n;
    emit.current(frameAt(events, n), fresh, n);
  }, [n, events]);

  if (N === 0) return null;

  if (n === null) {
    return (
      <div>
        <button onClick={() => { setN(0); setPlaying(true); }} className={`${btn} px-4 py-2`}>
          Show time-lapse of Blue Book records
        </button>
      </div>
    );
  }

  const latest = n > 0 ? events[n - 1] : null;
  const toggle = () => {
    if (playing) return setPlaying(false);
    if (n >= N) setN(0);
    setPlaying(true);
  };
  return (
    <div className="flex flex-wrap items-center gap-gutter-md" role="group" aria-label="Time-lapse">
      <button onClick={toggle} className={btn} aria-label={playing ? "Pause time-lapse" : "Play time-lapse"}>{playing ? "Pause" : "Play"}</button>
      <input
        type="range" min={0} max={N} value={n} aria-label="Records revealed" className="flex-1 min-w-[160px] accent-white"
        onChange={(e) => { setPlaying(false); setN(Number(e.target.value)); }}
      />
      <span className="font-label text-label-md tabular-nums min-w-[11rem]">
        {latest ? `${latest.period} · ${names[latest.code] ?? latest.code}` : "start"}
      </span>
      <span className="font-label text-label-md text-on-surface-variant tabular-nums">{fmtInt(n)} of {fmtInt(N)} records</span>
      <div className="flex gap-gutter-xs" role="group" aria-label="Speed">
        {SPEEDS.map((s) => (
          <button key={s} onClick={() => setSpeed(s)} aria-pressed={s === speed} className={`${btn} ${s === speed ? "bg-surface-variant" : ""}`}>{s}x</button>
        ))}
      </div>
      <button onClick={() => { setPlaying(false); setN(null); }} className={btn}>Exit</button>
      <p className="basis-full font-label text-label-sm text-on-surface-variant">
        Dates are indexed months. The order of records within a month is not known and is shown by state code. Records with no single resolved state are left out.
      </p>
    </div>
  );
}
