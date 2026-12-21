import { useEffect, useRef, type CSSProperties } from "react";
import { project } from "../lib/projection";

export interface GlobeNode {
  code: string;
  name: string;
  count: number;
  lat: number;
  lon: number;
}

interface Props {
  nodes: GlobeNode[];
  selected: string | null;
  onSelect: (code: string) => void;
  style?: CSSProperties;
  /** Time-lapse: when `key` changes, the listed states emit a ring. */
  pulse?: { key: number; codes: string[] };
}

const SIZE = 720;
const R = SIZE * 0.42;
const LAT0 = 28;
const PULSE_MS = 900;

const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Orthographic dot-globe. Each node sits at the mean of a state's approximate (state-level) coordinates and is sized by
 * record count. Nodes are labels for states, not event locations.
 */
export default function Globe({ nodes, selected, onSelect, style, pulse }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const view = useRef({ lon0: -98, target: null as number | null, drag: null as null | { x: number; lon: number; moved: boolean } });
  const starts = useRef(new Map<string, number>());
  const props = useRef({ nodes, selected, onSelect });
  props.current = { nodes, selected, onSelect };

  useEffect(() => {
    if (!pulse || reduceMotion()) return;
    const now = performance.now();
    for (const c of pulse.codes) starts.current.set(c, now);
  }, [pulse?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sel = nodes.find((n) => n.code === selected);
    if (sel) view.current.target = sel.lon;
  }, [selected, nodes]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;
    ctx.scale(dpr, dpr);
    const still = reduceMotion();
    let raf = 0;

    const radius = (count: number, max: number) => 2 + 9 * Math.sqrt(count / max);

    const draw = () => {
      const v = view.current;
      const { nodes: ns, selected: sc } = props.current;
      if (v.target !== null && !v.drag) {
        const d = ((v.target - v.lon0 + 540) % 360) - 180;
        v.lon0 += still ? d : d * 0.08;
        if (Math.abs(d) < 0.1) v.target = null;
      } else if (!v.drag && !still && v.target === null) {
        v.lon0 += 0.04;
      }
      ctx.clearRect(0, 0, SIZE, SIZE);
      const cx = SIZE / 2, cy = SIZE / 2;
      ctx.strokeStyle = "#7D7F85";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();
      // Graticule: meridians every 20 degrees, parallels every 20, drawn only on the near hemisphere.
      ctx.strokeStyle = "rgba(125,127,133,0.28)";
      const arc = (pts: [number, number][]) => {
        ctx.beginPath();
        let pen = false;
        for (const [la, lo] of pts) {
          const p = project(la, lo, LAT0, v.lon0);
          if (!p.visible) { pen = false; continue; }
          const x = cx + p.x * R, y = cy - p.y * R;
          if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          pen = true;
        }
        ctx.stroke();
      };
      for (let lon = -180; lon < 180; lon += 20) arc(Array.from({ length: 37 }, (_, i) => [-90 + i * 5, lon] as [number, number]));
      for (let lat = -80; lat <= 80; lat += 20) arc(Array.from({ length: 73 }, (_, i) => [lat, -180 + i * 5] as [number, number]));
      ctx.fillStyle = "rgba(184,185,190,0.5)";
      for (let lat = -80; lat <= 80; lat += 10) {
        for (let lon = -180; lon < 180; lon += 10) {
          const p = project(lat, lon, LAT0, v.lon0);
          if (p.visible) ctx.fillRect(cx + p.x * R - 0.75, cy - p.y * R - 0.75, 1.5, 1.5);
        }
      }
      const max = Math.max(1, ...ns.map((n) => n.count));
      for (const n of ns) {
        const p = project(n.lat, n.lon, LAT0, v.lon0);
        if (!p.visible) continue;
        const x = cx + p.x * R, y = cy - p.y * R, r = radius(n.count, max);
        const on = n.code === sc;
        const born = starts.current.get(n.code);
        if (born !== undefined) {
          const k = (performance.now() - born) / PULSE_MS;
          if (k >= 1) starts.current.delete(n.code);
          else {
            ctx.strokeStyle = `rgba(242,242,240,${(0.7 * (1 - k)).toFixed(3)})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(x, y, r + 3 + k * 22, 0, Math.PI * 2);
            ctx.stroke();
            ctx.lineWidth = 1;
          }
        }
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        g.addColorStop(0, on ? "rgba(242,242,240,0.35)" : "rgba(184,185,190,0.18)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = on ? "#F2F2F0" : "rgba(210,211,215,0.8)";
        ctx.fill();
        if (on) {
          ctx.strokeStyle = "#F2F2F0";
          ctx.beginPath();
          ctx.arc(x, y, r + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.font = '12px "Spline Sans Mono", monospace';
          ctx.fillStyle = "#F2F2F0";
          ctx.fillText(n.name, x + r + 10, y + 4);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const pos = (e: React.PointerEvent) => {
    const rect = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * SIZE, y: ((e.clientY - rect.top) / rect.height) * SIZE };
  };

  const pick = (x: number, y: number) => {
    const { nodes: ns } = props.current;
    const max = Math.max(1, ...ns.map((n) => n.count));
    let best: { code: string; d: number } | null = null;
    for (const n of ns) {
      const p = project(n.lat, n.lon, LAT0, view.current.lon0);
      if (!p.visible) continue;
      const d = Math.hypot(SIZE / 2 + p.x * R - x, SIZE / 2 - p.y * R - y);
      if (d < 2 + 9 * Math.sqrt(n.count / max) + 8 && (!best || d < best.d)) best = { code: n.code, d };
    }
    return best?.code ?? null;
  };

  return (
    <canvas
      ref={ref}
      style={style ?? { width: "min(100%, 64vh)", maxWidth: 640, aspectRatio: "1 / 1", touchAction: "none" }}
      className="cursor-grab active:cursor-grabbing"
      aria-label="Globe of record counts by US state. Nodes mark the mean approximate coordinates of each state, not event locations."
      onPointerDown={(e) => {
        ref.current!.setPointerCapture(e.pointerId);
        view.current.drag = { x: e.clientX, lon: view.current.lon0, moved: false };
        view.current.target = null;
      }}
      onPointerMove={(e) => {
        const d = view.current.drag;
        if (!d) return;
        if (Math.abs(e.clientX - d.x) > 3) d.moved = true;
        view.current.lon0 = d.lon - (e.clientX - d.x) * 0.4;
      }}
      onPointerUp={(e) => {
        const d = view.current.drag;
        view.current.drag = null;
        if (d && !d.moved) {
          const { x, y } = pos(e);
          const code = pick(x, y);
          if (code) props.current.onSelect(code);
        }
      }}
    />
  );
}
