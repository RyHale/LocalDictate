import type { VisualizerDriver } from "./useSpectrum";

/** Spring constants for the orb's scale (ω = 14 rad/s, ζ = 0.7). */
const OMEGA = 14;
const ZETA = 0.7;
/** Energy jump that reads as a syllable onset. */
const RIPPLE_THRESHOLD = 0.18;
const RIPPLE_MIN_GAP = 0.22;
const RIPPLE_DURATION_MS = 600;

/**
 * Advance a damped spring one step. Returns the new `[position, velocity]`.
 * Sub-stepped so large frame gaps (a throttled window) stay stable.
 */
export const stepSpring = (
  position: number,
  velocity: number,
  target: number,
  dt: number,
  omega = OMEGA,
  zeta = ZETA,
): [number, number] => {
  let x = position;
  let v = velocity;
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const a = omega * omega * (target - x) - 2 * zeta * omega * v;
    v += a * h;
    x += v * h;
  }
  return [x, v];
};

/**
 * Drives a `.viz-orb` element: `.orb-core` breathes with voice energy on a
 * spring, its halo widens, and each syllable onset launches a ring from the
 * `.orb-ring` pool via the Web Animations API.
 */
export const createOrbDriver = (root: HTMLElement): VisualizerDriver => {
  const core = root.querySelector<HTMLElement>(".orb-core");
  const rings = Array.from(root.querySelectorAll<HTMLElement>(".orb-ring"));
  let scale = 1;
  let velocity = 0;
  let slowEnergy = 0;
  let lastRipple = -Infinity;
  let nextRing = 0;
  let lastWritten = -1;

  return {
    frame({ energy, dt, time, frame }) {
      if (!core || frame !== "listening") return;
      [scale, velocity] = stepSpring(scale, velocity, 1 + 0.35 * energy, dt);
      if (Math.abs(scale - lastWritten) > 0.002) {
        lastWritten = scale;
        core.style.transform = `scale(${scale.toFixed(3)})`;
        core.style.setProperty(
          "--orb-glow",
          `${(6 + 14 * energy).toFixed(1)}px`,
        );
      }

      // Onset detection against a slow follower of the same energy.
      const onset = energy - slowEnergy;
      slowEnergy += (energy - slowEnergy) * Math.min(1, dt * 6);
      if (
        onset > RIPPLE_THRESHOLD &&
        time - lastRipple > RIPPLE_MIN_GAP &&
        rings.length > 0
      ) {
        lastRipple = time;
        const ring = rings[nextRing];
        nextRing = (nextRing + 1) % rings.length;
        ring.getAnimations().forEach((animation) => animation.cancel());
        ring.animate(
          [
            { transform: "scale(1)", opacity: 0.55 },
            { transform: "scale(1.75)", opacity: 0 },
          ],
          { duration: RIPPLE_DURATION_MS, easing: "cubic-bezier(.2,.7,.3,1)" },
        );
      }
    },
    dispose() {
      core?.style.removeProperty("transform");
      core?.style.removeProperty("--orb-glow");
      for (const ring of rings) {
        ring.getAnimations().forEach((animation) => animation.cancel());
      }
    },
  };
};
