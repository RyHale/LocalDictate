import { useCallback, useMemo, useRef, type MutableRefObject } from "react";

/** Number of FFT buckets the backend emits per `mic-level` event. */
export const SPECTRUM_BANDS = 16;

/** Attack/release coefficients per 60 Hz frame: fast rise, slow fall. */
const ATTACK = 0.55;
const RELEASE = 0.12;

/** Speech-weighted energy over the first 9 bands (low bands carry voice). */
const ENERGY_WEIGHTS = [1, 1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4];
const ENERGY_WEIGHT_SUM = ENERGY_WEIGHTS.reduce((sum, w) => sum + w, 0);

/** Visual state a visualizer renders. */
export type VisualizerFrame = "rest" | "arming" | "listening" | "working";

/** Per-frame input handed to an imperative visualizer driver. */
export interface VisualizerFrameInput {
  /** Attack/release-smoothed spectrum, 0..1 per band. */
  env: Float32Array;
  /** Weighted voice energy of `env`, 0..1. */
  energy: number;
  /** Seconds since the previous frame (clamped). */
  dt: number;
  /** Seconds since the loop started. */
  time: number;
  /** Seconds since the current frame (state) began. */
  frameTime: number;
  frame: VisualizerFrame;
}

/**
 * An imperative renderer driven from the Visualizer's single rAF loop. Drivers
 * write straight to DOM styles or a canvas, never to React state.
 */
export interface VisualizerDriver {
  frame(input: VisualizerFrameInput): void;
  /** Re-read theme colors (canvas drivers). */
  refreshColor?(): void;
  dispose?(): void;
}

export const createSpectrum = (): Float32Array =>
  new Float32Array(SPECTRUM_BANDS);

/**
 * Advance an attack/release envelope one frame toward the raw spectrum.
 * `dtFrames` is the elapsed time in 60 Hz frames, so the feel is identical on
 * 60, 120 and 144 Hz displays.
 */
export const stepEnvelope = (
  envelope: Float32Array,
  raw: ArrayLike<number> | null | undefined,
  dtFrames = 1,
): void => {
  for (let i = 0; i < envelope.length; i++) {
    const target = clamp01(raw ? Number(raw[i]) || 0 : 0);
    const current = envelope[i];
    const k = target > current ? ATTACK : RELEASE;
    const factor = 1 - Math.pow(1 - k, dtFrames);
    envelope[i] = current + (target - current) * factor;
  }
};

/** Weighted voice energy, 0..1, of a (smoothed) spectrum. */
export const spectrumEnergy = (bands: ArrayLike<number>): number => {
  let sum = 0;
  for (let i = 0; i < ENERGY_WEIGHTS.length; i++) {
    sum += clamp01(Number(bands[i]) || 0) * ENERGY_WEIGHTS[i];
  }
  return clamp01(sum / ENERGY_WEIGHT_SUM);
};

export const clamp01 = (value: number): number =>
  value < 0 ? 0 : value > 1 ? 1 : value;

export interface SpectrumHandle {
  /**
   * Latest raw microphone levels. Mutated in place on every mic event; read by
   * the visualizer's single rAF loop, which applies its own envelope. Never
   * causes a React render.
   */
  spectrumRef: MutableRefObject<Float32Array>;
  /** Copy a backend `mic-level` payload into the shared buffer. */
  push: (levels: ArrayLike<number>) => void;
  /** Zero the buffer (new session, hide). */
  reset: () => void;
}

/**
 * Ref-backed microphone spectrum. Replaces the old per-event `setLevels`, which
 * re-rendered the entire overlay ~60 times a second while listening.
 */
export function useSpectrum(): SpectrumHandle {
  const spectrumRef = useRef<Float32Array>(createSpectrum());

  const push = useCallback((levels: ArrayLike<number>) => {
    const buffer = spectrumRef.current;
    const count = Math.min(buffer.length, levels.length);
    for (let i = 0; i < count; i++) buffer[i] = clamp01(Number(levels[i]) || 0);
    for (let i = count; i < buffer.length; i++) buffer[i] = 0;
  }, []);

  const reset = useCallback(() => {
    spectrumRef.current.fill(0);
  }, []);

  return useMemo(() => ({ spectrumRef, push, reset }), [push, reset]);
}
