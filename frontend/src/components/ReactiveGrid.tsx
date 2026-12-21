import { useEffect, useRef } from "react";
import { fade, glow } from "../lib/grid";

const CELL = 22; // px between grid squares
const RADIUS = 110; // px of pointer influence
const DECAY = 900; // ms for a lit square to fade out

/**
 * A faint dot grid whose squares light up (monochrome) and fade as the pointer passes.
 * Purely decorative: no data. Static when the user prefers reduced motion.
 */
export default function ReactiveGrid() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const lit = new Map<number, { t: number; a: number }>();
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
      if (still) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > w || y > h) return;
      const now = performance.now();
      for (let cy = Math.floor((y - RADIUS) / CELL); cy <= Math.ceil((y + RADIUS) / CELL); cy++) {
        for (let cx = Math.floor((x - RADIUS) / CELL); cx <= Math.ceil((x + RADIUS) / CELL); cx++) {
          if (cx < 0 || cy < 0 || cx >= cols) continue;
          const g = glow(Math.hypot(cx * CELL + CELL / 2 - x, cy * CELL + CELL / 2 - y), RADIUS);
          if (g <= 0 || Math.random() > 0.55) continue; // sparse, sparkly
          const key = cy * cols + cx, prev = lit.get(key);
          const a = Math.min(1, g * (0.5 + Math.random() * 0.7));
          if (!prev || a > prev.a * fade(now - prev.t, DECAY)) lit.set(key, { t: now, a });
        }
      }
    };
    window.addEventListener("pointermove", onMove);

    const draw = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const [key, c] of lit) {
        const alpha = c.a * fade(now - c.t, DECAY);
        if (alpha <= 0.01) { lit.delete(key); continue; }
        const cx = key % cols, cy = Math.floor(key / cols);
        ctx.fillStyle = `rgba(242,242,240,${alpha.toFixed(3)})`;
        ctx.fillRect(cx * CELL + CELL / 2 - 2, cy * CELL + CELL / 2 - 2, 4, 4);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      ro.disconnect();
    };
  }, []);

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
