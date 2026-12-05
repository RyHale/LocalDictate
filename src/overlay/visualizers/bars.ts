import { clamp01, type VisualizerDriver } from "./useSpectrum";

/** Bars shown while listening (full size) and in the compact slot. */
export const BARS_COUNT = 11;
export const BARS_COMPACT_COUNT = 5;

/** Static rest silhouette: a soft five-bar mountain. */
export const BARS_REST_HEIGHTS = [4, 7, 10, 7, 4];

const MIN_HEIGHT = 4;
const MAX_HEIGHT = 20;
const COMPACT_MAX_HEIGHT = 12;
const GAMMA = 0.7;

/**
 * Height in px of bar `index` out of `count`. Bands are mirrored around the
 * centre (the centre bar takes band 0, the strongest voice band) and shaped by
 * a Hann window so the edges sit at ×0.6 — a soft mountain, never a ragged
 * comb.
 */
export const barHeight = (
  env: ArrayLike<number>,
  index: number,
  count: number,
  compact = false,
): number => {
  const centre = (count - 1) / 2;
  const band = Math.round(Math.abs(index - centre));
  const hann =
    count > 1 ? 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (count - 1)) : 1;
  const weight = 0.6 + 0.4 * hann;
  const level = clamp01((Number(env[band]) || 0) * weight * 1.15);
  const max = compact ? COMPACT_MAX_HEIGHT : MAX_HEIGHT;
  return MIN_HEIGHT + (max - MIN_HEIGHT) * Math.pow(level, GAMMA);
};

/**
 * Drives the `<i>` children of a `.viz-bars` element. Heights are written
 * directly to the DOM; the container is fixed-size so layout stays local.
 */
export const createBarsDriver = (
  root: HTMLElement,
  compact = false,
): VisualizerDriver => {
  const bars = Array.from(root.querySelectorAll<HTMLElement>("i"));
  const last = new Float32Array(bars.length);
  return {
    frame({ env, frame }) {
      if (frame !== "listening") return;
      for (let i = 0; i < bars.length; i++) {
        const height = barHeight(env, i, bars.length, compact);
        // Skip sub-pixel churn so an idle mic costs no style writes.
        if (Math.abs(height - last[i]) < 0.1) continue;
        last[i] = height;
        bars[i].style.height = `${height.toFixed(2)}px`;
      }
    },
    dispose() {
      for (const bar of bars) bar.style.removeProperty("height");
    },
  };
};
