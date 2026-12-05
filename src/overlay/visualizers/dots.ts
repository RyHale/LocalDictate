import { clamp01, type VisualizerDriver } from "./useSpectrum";

export const DOTS_COUNT = 5;
export const DOTS_COMPACT_COUNT = 3;
export const DOTS_REST_COUNT = 3;

/** Band groups feeding each dot, low (voice) bands toward the middle. */
const GROUPS: Record<number, ReadonlyArray<readonly number[]>> = {
  5: [
    [6, 7, 8],
    [2, 3],
    [0, 1],
    [4, 5],
    [9, 10, 11],
  ],
  3: [
    [3, 4, 5],
    [0, 1, 2],
    [6, 7, 8],
  ],
};

const GAIN = 1.35;

/** Mean level of the band group driving dot `index`, 0..1. */
export const dotLevel = (
  env: ArrayLike<number>,
  index: number,
  count: number,
): number => {
  const groups = GROUPS[count] ?? GROUPS[DOTS_COUNT];
  const group = groups[index % groups.length];
  let sum = 0;
  for (const band of group) sum += Number(env[band]) || 0;
  return clamp01((sum / group.length) * GAIN);
};

/**
 * Drives the `<i>` children of a `.viz-dots` element: each dot lifts, swells
 * and brightens with its band group.
 */
export const createDotsDriver = (root: HTMLElement): VisualizerDriver => {
  const dots = Array.from(root.querySelectorAll<HTMLElement>("i"));
  const last = new Float32Array(dots.length).fill(-1);
  return {
    frame({ env, frame }) {
      if (frame !== "listening") return;
      for (let i = 0; i < dots.length; i++) {
        const e = Math.pow(dotLevel(env, i, dots.length), 0.8);
        if (Math.abs(e - last[i]) < 0.004) continue;
        last[i] = e;
        const style = dots[i].style;
        style.transform = `translateY(${(-5 * e).toFixed(2)}px) scale(${(
          1 +
          0.6 * e
        ).toFixed(3)})`;
        style.opacity = (0.45 + 0.55 * e).toFixed(3);
      }
    },
    dispose() {
      for (const dot of dots) {
        dot.style.removeProperty("transform");
        dot.style.removeProperty("opacity");
      }
    },
  };
};
