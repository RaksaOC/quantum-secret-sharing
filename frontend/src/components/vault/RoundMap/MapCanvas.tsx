import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import styles from "./RoundMap.module.css";

export type RGBA = [number, number, number, number];
/** How one square looks: its colour and its size (1 full, 0 gone). */
export interface Look {
  c: RGBA;
  s: number;
}

export const COLS = 64;
const GAP = 1;
const PAD = 3; // room for the ring round the current square

/** ease-out-quint: the same curve as --ease, cubic-bezier(0.22, 1, 0.36, 1) */
const ease = (t: number) => 1 - (1 - t) ** 5;
const clamp = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const same = (a: Look, b: Look) => a.s === b.s && a.c[0] === b.c[0] && a.c[1] === b.c[1] && a.c[2] === b.c[2] && a.c[3] === b.c[3];

interface Cell {
  from: Look;
  to: Look;
  start: number; // ms, performance.now()
  pFrom: [number, number]; // where it was, in squares (column, row)
  pTo: [number, number];
  pStart: number;
}

const lookAt = (c: Cell, t: number, dur: number): Look => {
  const p = dur ? ease(clamp((t - c.start) / dur)) : 1;
  if (p >= 1) return c.to;
  const m = (a: number, b: number) => a + (b - a) * p;
  // fading in from nothing (or out to nothing) keeps the visible colour instead of passing through black
  const f = c.from.c[3] === 0 ? c.to.c : c.from.c;
  const g = c.to.c[3] === 0 ? c.from.c : c.to.c;
  return { c: [m(f[0], g[0]), m(f[1], g[1]), m(f[2], g[2]), m(c.from.c[3], c.to.c[3])], s: m(c.from.s, c.to.s) };
};
const posAt = (c: Cell, t: number, dur: number): [number, number] => {
  const p = dur ? ease(clamp((t - c.pStart) / dur)) : 1;
  return p >= 1 ? c.pTo : [c.pFrom[0] + (c.pTo[0] - c.pFrom[0]) * p, c.pFrom[1] + (c.pTo[1] - c.pFrom[1]) * p];
};

/**
 * One block of the round map on a canvas: thousands of squares as DOM nodes, each with its own transition, froze
 * the page. Here one loop draws them all, and only while something is changing.
 * A square that changes look fades over cellMs, starting after its delay (a sweep in round order); a square that
 * changes place glides there over glideMs, and the block's height follows.
 */
export function MapCanvas({
  indices,
  look,
  empty,
  current,
  delay,
  cellMs,
  glideMs,
  faint,
  accent,
  titleOf,
  onPick,
}: {
  /** the rounds shown, in order */
  indices: number[];
  look: (i: number) => Look;
  /** not measured yet: drawn as an outline */
  empty: (i: number) => boolean;
  current: number;
  /** when the k-th of n squares starts to change (ms) */
  delay: (k: number, n: number) => number;
  cellMs: number;
  glideMs: number;
  faint: RGBA;
  accent: RGBA;
  titleOf: (i: number) => string;
  onPick: (i: number) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cells = useRef(new Map<number, Cell>());
  const frame = useRef(0);
  const [width, setWidth] = useState(0);
  const rows = Math.max(1, Math.ceil(indices.length / COLS));
  const size = width ? (width - 2 * PAD - (COLS - 1) * GAP) / COLS : 0;
  const height = rows * (size + GAP) - GAP + 2 * PAD;

  // what draw() needs, kept current without restarting the loop
  const live = useRef({ indices, empty, current, faint, accent, cellMs, glideMs, size });
  live.current = { indices, empty, current, faint, accent, cellMs, glideMs, size };

  const draw = useCallback(() => {
    frame.current = 0;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const { indices, empty, current, faint, accent, cellMs, glideMs, size } = live.current;
    if (!canvas || !ctx || !size) return;
    const t = performance.now();
    const dpr = window.devicePixelRatio || 1;
    // the canvas is as tall as the lowest square, so squares gliding up from below aren't cut off
    let lowest = 0;
    for (const c of cells.current.values()) lowest = Math.max(lowest, c.pFrom[1], c.pTo[1]);
    const w = canvas.clientWidth;
    const h = (lowest + 1) * (size + GAP) - GAP + 2 * PAD;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.height = `${h}px`;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const step = size + GAP;
    let busy = false;
    let ring: [number, number] | null = null;
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${faint.join(",")})`;
    for (const i of indices) {
      const c = cells.current.get(i);
      if (!c) continue;
      const [x, y] = posAt(c, t, glideMs);
      const L = lookAt(c, t, cellMs);
      if (t < c.start + cellMs || t < c.pStart + glideMs) busy = true;
      const px = PAD + x * step;
      const py = PAD + y * step;
      if (empty(i)) ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
      if (L.c[3] > 0.004 && L.s > 0.01) {
        const inset = (size * (1 - L.s)) / 2;
        ctx.fillStyle = `rgba(${L.c[0] | 0},${L.c[1] | 0},${L.c[2] | 0},${L.c[3]})`;
        ctx.fillRect(px + inset, py + inset, size * L.s, size * L.s);
      }
      if (i === current) ring = [px, py];
    }
    if (ring) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(${accent.join(",")})`;
      ctx.strokeRect(ring[0] - 2, ring[1] - 2, size + 4, size + 4);
    }
    if (busy) frame.current = requestAnimationFrame(draw);
    else {
      // settled: forget where squares came from, so the canvas shrinks to the rows in use
      let moved = false;
      for (const c of cells.current.values())
        if (c.pFrom !== c.pTo) {
          c.pFrom = c.pTo;
          moved = true;
        }
      if (moved) frame.current = requestAnimationFrame(draw);
    }
  }, []);
  const kick = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw]);

  // new targets: each square that looks different, or sits elsewhere, starts moving from wherever it is now
  useLayoutEffect(() => {
    const t = performance.now();
    const map = cells.current;
    const keep = new Set(indices);
    for (const i of map.keys()) if (!keep.has(i)) map.delete(i);
    indices.forEach((i, k) => {
      const target = look(i);
      const slot: [number, number] = [k % COLS, Math.floor(k / COLS)];
      const c = map.get(i);
      if (!c) {
        map.set(i, { from: target, to: target, start: 0, pFrom: slot, pTo: slot, pStart: 0 });
        return;
      }
      if (!same(c.to, target)) {
        c.from = lookAt(c, t, cellMs);
        c.to = target;
        c.start = t + delay(k, indices.length);
      }
      if (c.pTo[0] !== slot[0] || c.pTo[1] !== slot[1]) {
        c.pFrom = posAt(c, t, glideMs);
        c.pTo = slot;
        c.pStart = t;
      }
    });
    kick();
  });

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, []);
  useEffect(kick, [width, kick]);

  const at = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!size) return null;
    const col = Math.floor((e.nativeEvent.offsetX - PAD) / (size + GAP));
    const row = Math.floor((e.nativeEvent.offsetY - PAD) / (size + GAP));
    const k = row * COLS + col;
    return col >= 0 && col < COLS && row >= 0 && k < indices.length ? indices[k] : null;
  };

  return (
    <div ref={wrapRef} className={styles.block} style={{ height: width ? height : undefined, transitionDuration: `${glideMs}ms` }}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        onClick={(e) => {
          const i = at(e);
          if (i !== null) onPick(i);
        }}
        onMouseMove={(e) => {
          const i = at(e);
          e.currentTarget.title = i === null ? "" : titleOf(i);
        }}
      />
    </div>
  );
}
