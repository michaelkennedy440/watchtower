import { useEffect, useRef } from "react";
import { fade, glow, hueAt } from "../lib/grid";

const CELL = 22; // px between grid squares
const RADIUS = 110; // px of pointer influence on the grid
const DECAY = 900; // ms for a lit square to fade out
const TRAIL_MS = 700; // life of a trail point
const MAX_W = 9; // px width of the stream at the pointer

interface Pt { x: number; y: number; t: number }
interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; h: number; r: number }

/**
 * Decorative pointer effect: the cursor is a craft leaving a tapered, color-shifting air stream with drifting
 * sparks, over a faint dot grid whose squares light up. Carries no data. Off when disabled or when the user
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
    const sparks: Spark[] = [];
    let w = 0, h = 0, cols = 0, raf = 0, last: Pt | null = null;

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
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > w || y > h) { last = null; return; }
      const now = performance.now();
      trail.push({ x, y, t: now });
      if (last) {
        const dx = x - last.x, dy = y - last.y, dist = Math.hypot(dx, dy);
        const n = Math.min(3, 1 + Math.floor(dist / 12));
        for (let i = 0; i < n; i++) {
          const k = dist || 1;
          sparks.push({
            x: x - (dx / k) * Math.random() * 10, y: y - (dy / k) * Math.random() * 10,
            vx: -(dx / k) * 0.03 + (Math.random() - 0.5) * 0.06, vy: -(dy / k) * 0.03 + (Math.random() - 0.5) * 0.06 - 0.01,
            t: now, life: 600 + Math.random() * 700, h: Math.random() * 60, r: 1 + Math.random() * 2,
          });
        }
      }
      last = { x, y, t: now };
      for (let cy = Math.floor((y - RADIUS) / CELL); cy <= Math.ceil((y + RADIUS) / CELL); cy++) {
        for (let cx = Math.floor((x - RADIUS) / CELL); cx <= Math.ceil((x + RADIUS) / CELL); cx++) {
          if (cx < 0 || cy < 0 || cx >= cols) continue;
          const g = glow(Math.hypot(cx * CELL + CELL / 2 - x, cy * CELL + CELL / 2 - y), RADIUS);
          if (g <= 0 || Math.random() > 0.5) continue;
          const key = cy * cols + cx, prev = lit.get(key);
          const a = Math.min(1, g * (0.5 + Math.random() * 0.7));
          if (!prev || a > prev.a * fade(now - prev.t, DECAY)) lit.set(key, { t: now, a, h: hueAt(now, cx + cy) });
        }
      }
      if (trail.length > 400) trail.splice(0, trail.length - 400);
      if (sparks.length > 300) sparks.splice(0, sparks.length - 300);
    };
    window.addEventListener("pointermove", onMove);

    let prevFrame = performance.now();
    const draw = (now: number) => {
      const dt = now - prevFrame;
      prevFrame = now;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
      for (const [key, c] of lit) {
        const alpha = c.a * fade(now - c.t, DECAY);
        if (alpha <= 0.01) { lit.delete(key); continue; }
        const cx = key % cols, cy = Math.floor(key / cols);
        ctx.fillStyle = `hsla(${c.h.toFixed(0)},85%,68%,${(alpha * 0.8).toFixed(3)})`;
        ctx.fillRect(cx * CELL + CELL / 2 - 2, cy * CELL + CELL / 2 - 2, 4, 4);
      }

      while (trail.length && now - trail[0].t > TRAIL_MS) trail.shift();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i];
        const life = fade(now - b.t, TRAIL_MS);
        ctx.strokeStyle = `hsla(${hueAt(now, i).toFixed(0)},95%,60%,${(0.85 * life).toFixed(3)})`;
        ctx.lineWidth = 1 + (MAX_W - 1) * life;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i], age = now - s.t;
        if (age > s.life) { sparks.splice(i, 1); continue; }
        s.x += s.vx * dt; s.y += s.vy * dt;
        const life = 1 - age / s.life;
        ctx.fillStyle = `hsla(${(hueAt(now, 0) + s.h).toFixed(0)},95%,65%,${(0.7 * life).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (0.5 + life), 0, Math.PI * 2);
        ctx.fill();
      }
      const head = trail[trail.length - 1];
      if (head && now - head.t < 180) {
        const gl = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 16);
        gl.addColorStop(0, "rgba(255,255,255,0.9)");
        gl.addColorStop(0.35, `hsla(${hueAt(now, 0).toFixed(0)},95%,65%,0.45)`);
        gl.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gl;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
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
