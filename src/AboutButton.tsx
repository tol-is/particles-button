import { useRef, useEffect, useState, useCallback } from "react";
import { points } from "./portrait-data";

const S = 120;

const SPRING_K = 0.02;
const FRICTION = 0.78;
const IDLE_AMP = 0.8;
const BREATH_AMP = 0.008;

const REPULSE_R = 36;
const REPULSE_STR = 5.5;

const HOVER_WANDER = 25;
const HOVER_JITTER = 0.05;

const EXPLODE_STR = 16;

const CORNER = 14;
const SCAN_SPEED = 0.25;

interface Pt {
  hx: number;
  hy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  r: number;
  ph: number;
}

function makePts(data: [number, number, number, number][]): Pt[] {
  const cx = S / 2;
  const cy = S / 2;
  return data.map(([hx, hy, a, r]) => {
    const ang = Math.random() * Math.PI * 2;
    const dist = S * 0.7 + Math.random() * S * 0.5;
    return {
      hx,
      hy,
      x: cx + Math.cos(ang) * dist,
      y: cy + Math.sin(ang) * dist,
      vx: 0,
      vy: 0,
      a,
      r,
      ph: Math.random() * Math.PI * 2,
    };
  });
}

export interface AboutButtonProps {
  /** Fired on click — wire this to navigation / opening an About panel. */
  onActivate?: () => void;
}

export default function AboutButton({ onActivate }: AboutButtonProps = {}) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const scanRef = useRef<SVGLineElement>(null);
  const ptsRef = useRef<Pt[]>(makePts(points));
  const mRef = useRef({ x: -9999, y: -9999 });
  const hovRef = useRef(false);
  const t0Ref = useRef(performance.now());

  const [hov, setHov] = useState(false);

  useEffect(() => {
    let raf: number;

    const tick = (now: number) => {
      const cv = cvRef.current;
      if (!cv) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const ctx = cv.getContext("2d")!;
      const dpr = window.devicePixelRatio || 1;

      if (cv.width !== S * dpr) {
        cv.width = S * dpr;
        cv.height = S * dpr;
        ctx.scale(dpr, dpr);
      }

      ctx.clearRect(0, 0, S, S);

      const t = (now - t0Ref.current) / 1000;
      const mx = mRef.current.x;
      const my = mRef.current.y;
      const isH = hovRef.current;

      const at = Math.min(t / 1.8, 1);
      const ae = 1 - (1 - at) ** 3;

      const sy = (((t * SCAN_SPEED) % 1.5) - 0.15) * S;
      const scanOn = sy > -10 && sy < S + 10;
      if (scanRef.current) {
        scanRef.current.setAttribute("y1", String(sy));
        scanRef.current.setAttribute("y2", String(sy));
        scanRef.current.setAttribute("opacity", scanOn ? "0.12" : "0");
      }

      const breath = 1 + Math.sin(t * 0.3) * BREATH_AMP;
      const hcx = S / 2;
      const hcy = S / 2;

      const sk = at < 1 ? SPRING_K * ae * 1.8 : SPRING_K;
      const fr = at < 1 ? 0.91 : FRICTION;
      const idleF = at;

      const fg = "255,255,255";

      const pts = ptsRef.current;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];

        let ix = Math.sin(t * 0.7 + p.ph) * IDLE_AMP * idleF;
        let iy = Math.cos(t * 0.5 + p.ph * 1.4) * IDLE_AMP * idleF;

        if (isH) {
          ix +=
            Math.sin(t * 1.3 + p.ph * 2.7) * HOVER_WANDER +
            Math.sin(t * 2.9 + p.ph * 0.8) * HOVER_WANDER * 0.4;
          iy +=
            Math.cos(t * 1.1 + p.ph * 3.1) * HOVER_WANDER +
            Math.cos(t * 2.3 + p.ph * 1.6) * HOVER_WANDER * 0.4;
        }

        const bx = hcx + (p.hx - hcx) * breath;
        const by = hcy + (p.hy - hcy) * breath;

        p.vx += (bx + ix - p.x) * sk;
        p.vy += (by + iy - p.y) * sk;
        p.vx *= fr;
        p.vy *= fr;

        if (isH) {
          p.vx += (Math.random() - 0.5) * HOVER_JITTER;
          p.vy += (Math.random() - 0.5) * HOVER_JITTER;

          const dx = p.x - mx;
          const dy = p.y - my;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < REPULSE_R && dist > 0.5) {
            const f = (1 - dist / REPULSE_R) ** 2 * REPULSE_STR;
            p.vx += (dx / dist) * f;
            p.vy += (dy / dist) * f;
          }
        }

        p.x += p.vx;
        p.y += p.vy;

        let sb = 0;
        if (scanOn) {
          const dy = Math.abs(p.y - sy);
          if (dy < 6) sb = (1 - dy / 6) * 0.3;
        }

        const alpha = Math.min(p.a + sb, 1);

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${fg},${alpha})`;
        ctx.fill();
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const onMove = useCallback((e: React.MouseEvent) => {
    const r = cvRef.current?.getBoundingClientRect();
    if (!r) return;
    mRef.current.x = ((e.clientX - r.left) / r.width) * S;
    mRef.current.y = ((e.clientY - r.top) / r.height) * S;
  }, []);

  const onClick = useCallback(
    (e: React.MouseEvent) => {
      const r = cvRef.current?.getBoundingClientRect();
      // Burst origin: the click point if we have one, else the center.
      let ox = S / 2;
      let oy = S / 2;
      if (r) {
        ox = ((e.clientX - r.left) / r.width) * S;
        oy = ((e.clientY - r.top) / r.height) * S;
      }

      // Kick every particle radially outward from the burst origin; the
      // spring in the render loop pulls them back into place afterwards.
      for (const p of ptsRef.current) {
        const dx = p.x - ox;
        const dy = p.y - oy;
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
        const f = EXPLODE_STR * (0.6 + Math.random() * 0.6);
        p.vx += (dx / dist) * f;
        p.vy += (dy / dist) * f;
      }

      onActivate?.();
    },
    [onActivate]
  );

  return (
    <div
      className="relative pointer-events-auto"
      style={{ width: S, position: "relative", cursor: "pointer" }}
      onMouseEnter={() => {
        hovRef.current = true;
        setHov(true);
      }}
      onMouseLeave={() => {
        hovRef.current = false;
        setHov(false);
        mRef.current = { x: -9999, y: -9999 };
      }}
      onMouseMove={onMove}
      onClick={onClick}
    >
      <canvas ref={cvRef} style={{ width: S, height: S, display: "block" }} />

      <svg
        style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }}
        width={S}
        height={S}
        viewBox={`0 0 ${S} ${S}`}
      >
        <g
          style={{
            opacity: hov ? 1 : 0.5,
            transition: "opacity 0.3s",
          }}
        >
          <polyline
            points={`0,${CORNER} 0,0 ${CORNER},0`}
            fill="none"
            stroke="var(--fg)"
            strokeWidth={0.7}
          />
          <polyline
            points={`${S - CORNER},0 ${S},0 ${S},${CORNER}`}
            fill="none"
            stroke="var(--fg)"
            strokeWidth={0.7}
          />
          <polyline
            points={`0,${S - CORNER} 0,${S} ${CORNER},${S}`}
            fill="none"
            stroke="var(--fg)"
            strokeWidth={0.7}
          />
          <polyline
            points={`${S - CORNER},${S} ${S},${S} ${S},${S - CORNER}`}
            fill="none"
            stroke="var(--fg)"
            strokeWidth={0.7}
          />
        </g>

        <line
          ref={scanRef}
          x1={0}
          y1={-10}
          x2={S}
          y2={-10}
          stroke="var(--fg)"
          strokeWidth={0.5}
          opacity={0}
        />
      </svg>
    </div>
  );
}
