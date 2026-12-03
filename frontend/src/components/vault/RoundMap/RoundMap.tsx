import { memo, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Round } from "@/domain/protocol";
import { roundLabel } from "../RoundExplorer";
import { MapCanvas, type Look, type RGBA } from "./MapCanvas";
import styles from "./RoundMap.module.css";

/**
 * What the map shows. While measuring (3.3) only kept or dropped is known. At 3.4 it plays on:
 *   sift    kept green, dropped red
 *   cut     the red squares shrink away
 *   kept    only the kept rounds are left, all green
 *   pick    a quarter of them become tests (yellow); the rest are the key bits (grey)
 *   tested  each test is compared: green if it matched, red if it broke the rule
 */
export type MapStage = "sift" | "cut" | "kept" | "pick" | "tested";

/** At 3.4 each change runs across the map in round order, like the rounds filling in at 3.3: the last square starts this late (ms). */
export const SWEEP_MS = 1400;
/** How long one square takes to change colour or shrink away (ms). */
export const CELL_MS = 600;
/** How long the kept squares take to glide into place once the dropped ones are gone (ms). */
export const GLIDE_MS = 900;

const keptOnly = (stage: MapStage) => stage === "kept" || stage === "pick" || stage === "tested";

/** The colours, read from the theme: the class of each probe, in this order. */
const SWATCHES = ["ok", "bad", "key", "drop", "test", "faint", "accent"] as const;
type Palette = Record<(typeof SWATCHES)[number], RGBA>;

/** A CSS colour as numbers: let a 1×1 canvas resolve it (handles color-mix and every colour syntax). */
function toRGBA(ctx: CanvasRenderingContext2D, css: string): RGBA {
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "#0000";
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2], d[3] / 255];
}

function kind(r: Round, stage: MapStage): keyof Palette {
  if (stage === "sift" || stage === "cut") return r.kept ? "ok" : "bad";
  if (stage === "kept") return "ok";
  if (!r.check) return "key";
  return stage === "pick" ? "test" : r.error ? "bad" : "ok";
}

/** A labelled block of the map: in any-k mode, one per holder's link. */
export interface MapRow {
  id: string;
  label: ReactNode;
  indices: number[]; // the rounds in this row, by index
}

/** Every round as one square, coloured by what happened to it. Click a square to open that round.
    With rows, each row gets its own labelled block (any-k: one per link). */
export const RoundMap = memo(function RoundMap({
  rounds,
  counted,
  current,
  onPick,
  rows,
  stage = "sift",
}: {
  rounds: Round[];
  counted: number;
  current: number;
  onPick: (i: number) => void;
  rows?: MapRow[];
  stage?: MapStage;
}) {
  const seen = rounds.slice(0, counted);
  const tally = {
    kept: seen.filter((r) => r.kept).length,
    key: seen.filter((r) => r.kept && !r.check).length,
    tests: seen.filter((r) => r.check).length,
    ok: seen.filter((r) => r.check && !r.error).length,
    bad: seen.filter((r) => r.check && r.error).length,
    drop: seen.filter((r) => !r.kept).length,
  };
  const picked = stage === "tested";

  // read the colours from the theme, and again whenever it changes
  const probes = useRef<HTMLSpanElement>(null);
  const [palette, setPalette] = useState<Palette | null>(null);
  const [calm, setCalm] = useState(false);
  useLayoutEffect(() => {
    const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const read = () => {
      const els = probes.current?.children;
      if (!ctx || !els) return;
      setPalette(Object.fromEntries(SWATCHES.map((k, n) => [k, toRGBA(ctx, getComputedStyle(els[n]).backgroundColor)])) as Palette);
    };
    read();
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => setCalm(still.matches);
    motion();
    const watch = new MutationObserver(read);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    dark.addEventListener("change", read);
    still.addEventListener("change", motion);
    return () => {
      watch.disconnect();
      dark.removeEventListener("change", read);
      still.removeEventListener("change", motion);
    };
  }, []);

  const show = (indices: number[]) => (keptOnly(stage) ? indices.filter((i) => rounds[i].kept) : indices);
  const look = (i: number): Look => {
    if (!palette || i >= counted) return { c: [0, 0, 0, 0], s: 1 };
    const r = rounds[i];
    if (stage === "cut" && !r.kept) return { c: [...palette.bad.slice(0, 3), 0] as RGBA, s: 0 };
    return { c: palette[kind(r, stage)], s: 1 };
  };
  const block = (indices: number[]) =>
    palette && (
      <MapCanvas
        indices={show(indices)}
        look={look}
        empty={(i) => i >= counted}
        current={current}
        // while measuring a square fills in as its round comes; at 3.4 each change runs across in round order
        delay={(k, n) => (stage === "sift" || calm ? 0 : (k / n) * SWEEP_MS)}
        cellMs={calm ? 0 : CELL_MS}
        glideMs={calm ? 0 : GLIDE_MS}
        faint={palette.faint}
        accent={palette.accent}
        titleOf={(i) => (i < counted ? `Round ${i + 1}: ${roundLabel(rounds[i], picked)}` : `Round ${i + 1}`)}
        onPick={onPick}
      />
    );

  const items: [keyof Palette, number, string][] =
    stage === "sift"
      ? [
          ["ok", tally.kept, "kept"],
          ["bad", tally.drop, "dropped"],
        ]
      : stage === "cut" || stage === "kept"
        ? [["ok", tally.kept, "kept"]]
        : stage === "pick"
          ? [
              ["test", tally.tests, "tests"],
              ["key", tally.key, "key bits"],
            ]
          : [
              ["key", tally.key, "key bits"],
              ["ok", tally.ok, "successful tests"],
              ["bad", tally.bad, "failed tests"],
            ];

  return (
    <div className={styles.wrap}>
      <span ref={probes} className={styles.probes} aria-hidden>
        {SWATCHES.map((k) => (
          <i key={k} className={styles[k]} />
        ))}
      </span>
      {rows
        ? rows.map((row) => (
            <div key={row.id} className={styles.row}>
              <span className={styles.rowLabel}>{row.label}</span>
              {block(row.indices)}
            </div>
          ))
        : block(rounds.map((_, i) => i))}
      <div className={styles.legend}>
        {items.map(([k, n, name]) => (
          <span key={name}>
            <i className={styles[k]} /> {name} {n}
          </span>
        ))}
      </div>
    </div>
  );
});
