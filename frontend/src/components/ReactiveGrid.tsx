import { useEffect, useRef } from "react";
import { fade, glow, hueAt } from "../lib/grid";

const CELL = 22; // px between grid squares
const RADIUS = 70; // px of pointer influence on the grid
const DECAY = 700; // ms for a lit square to fade out
const TRAIL_MS = 1700; // life of a trail point
const MAX_W = 1.4; // px width of the stream at the pointer

interface Pt { x: number; y: number; t: number }

/**
 * Decorative pointer effect: the cursor is a craft leaving a thin, color-shifting contrail that widens and fades, over a faint
 * dot grid whose squares softly light up. Carries no data. Off when disabled or when the user
 * prefers reduced motion.
 */
export default function ReactiveGrid({ enabled = true }: { enabled?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const active = enabled && !still;
    const lit = new Map<number, { t: number; a: number; h: number }>();
    const trail: Pt[] = [];
    let w = 0, h = 0, cols = 0, raf = 0;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      w = r.width; h = r.height; cols = Math.ceil(w / CELL);
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onMove = (e: PointerEvent) => {
      if (!active) return;
      // Pause over floating panels, the timeline and other UI marked data-no-trail.
      if ((e.target as Element | null)?.closest?.("[data-no-trail]")) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > w || y > h) return;
      const now = performance.now();
      trail.push({ x, y, t: now });
      for (let cy = Math.floor((y - RADIUS) / CELL); cy <= Math.ceil((y + RADIUS) / CELL); cy++) {
        for (let cx = Math.floor((x - RADIUS) / CELL); cx <= Math.ceil((x + RADIUS) / CELL); cx++) {
          if (cx < 0 || cy < 0 || cx >= cols) continue;
          const g = glow(Math.hypot(cx * CELL + CELL / 2 - x, cy * CELL + CELL / 2 - y), RADIUS);
          if (g <= 0 || Math.random() > 0.3) continue;
          const key = cy * cols + cx, prev = lit.get(key);
          const a = Math.min(1, g * (0.5 + Math.random() * 0.7));
          if (!prev || a > prev.a * fade(now - prev.t, DECAY)) lit.set(key, { t: now, a, h: hueAt(now, cx + cy) });
        }
      }
      if (trail.length > 400) trail.splice(0, trail.length - 400);
    };
    window.addEventListener("pointermove", onMove);

    const draw = (now: number) => {
            ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
      for (const [key, c] of lit) {
        const alpha = c.a * fade(now - c.t, DECAY);
        if (alpha <= 0.01) { lit.delete(key); continue; }
        const cx = key % cols, cy = Math.floor(key / cols);
        ctx.fillStyle = `hsla(${c.h.toFixed(0)},85%,68%,${(alpha * 0.55).toFixed(3)})`;
        ctx.fillRect(cx * CELL + CELL / 2 - 2, cy * CELL + CELL / 2 - 2, 4, 4);
      }

      while (trail.length && now - trail[0].t > TRAIL_MS) trail.shift();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      // Contrail: thin and bright at the craft, widening into a soft haze as it ages and fades.
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 2; i < trail.length; i++) {
          const a = trail[i - 2], b = trail[i - 1], c = trail[i];
          const life = fade(now - c.t, TRAIL_MS), age = 1 - life;
          const hue = hueAt(now, i).toFixed(0);
          if (pass === 0) {
            ctx.strokeStyle = `hsla(${hue},80%,60%,${(0.14 * life).toFixed(3)})`;
            ctx.lineWidth = MAX_W + 9 * age;
          } else {
            ctx.strokeStyle = `hsla(${hue},85%,72%,${(0.75 * life * life).toFixed(3)})`;
            ctx.lineWidth = MAX_W * (0.6 + 0.9 * age);
          }
          ctx.beginPath();
          ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
          ctx.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
          ctx.stroke();
        }
      }
      const head = trail[trail.length - 1];
      if (head && now - head.t < 200) {
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.beginPath();
        ctx.arc(head.x, head.y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      ro.disconnect();
    };
  }, [enabled]);

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none"
      style={{ backgroundImage: "radial-gradient(#2a2a2e 1px, transparent 1px)", backgroundSize: "22px 22px", backgroundPosition: "11px 11px" }}
    >
      <canvas ref={ref} className="w-full h-full" />
    </div>
  );
}
