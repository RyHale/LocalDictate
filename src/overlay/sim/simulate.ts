import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import type { StreamTextEvent } from "@/bindings";
import { clamp01, createSpectrum } from "../visualizers/useSpectrum";

/**
 * Deterministic overlay simulator for the Appearance Studio preview: a
 * speech-like spectrum and a scripted streaming transcript (with a deliberate
 * tentative revision), so the real `OverlayCard` can be shown without a mic.
 */

export type PreviewMode = "idle" | "listening" | "live" | "working";

export interface OverlaySimState {
  stream: StreamTextEvent;
  phase: "arming" | "listening" | "working";
  finalizing: boolean;
  elapsed: number;
  sessionKey: number;
}

/** Sample used when the caller doesn't pass localized preview text. */
export const DEFAULT_SAMPLE_TEXT =
  "The quick brown fox jumps over the lazy dog, and every word lands right where you meant it.";

const ARMING_SECONDS = 0.35;
const STEP_SECONDS = 0.65;
const MIN_STREAM_SECONDS = 6;
const WORKING_SECONDS = 1.2;

const EMPTY_STREAM: StreamTextEvent = { committed: "", tentative: "" };

/** Cheap deterministic hash → 0..1. */
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Fill `out` with a speech-like spectrum at `timeSec`: Gaussian syllable
 * bursts at ~3.1 Hz (±15% per phrase), a 400 ms pause every 2.4 s, and a
 * gentle spectral tilt with per-band shimmer. Pure and deterministic.
 */
export function sampleSimulatedSpectrum(
  timeSec: number,
  out: Float32Array,
  active: boolean,
): void {
  if (!active) {
    out.fill(0);
    return;
  }
  const phraseLength = 2.4;
  const pause = 0.4;
  const phrase = Math.floor(timeSec / phraseLength);
  const inPhrase = timeSec - phrase * phraseLength;
  let energy = 0.015;
  if (inPhrase < phraseLength - pause) {
    const rate = 3.1 * (1 + 0.15 * (hash(phrase) * 2 - 1));
    const syllable = inPhrase * rate;
    const index = Math.floor(syllable);
    const offset =
      syllable - index - 0.5 - 0.15 * (hash(phrase * 31 + index) - 0.5);
    const amplitude = 0.5 + 0.5 * hash(phrase * 17 + index * 3.7);
    energy += amplitude * Math.exp(-(offset * offset) / (2 * 0.16 * 0.16));
  }
  for (let i = 0; i < out.length; i++) {
    const shimmer = 0.5 + 0.5 * Math.sin(timeSec * (7.3 + i * 1.7) + i * 2.1);
    out[i] = clamp01(energy * (0.9 - 0.045 * i) * (0.75 + 0.25 * shimmer));
  }
}

/** A plausible mishearing: swap the first vowel ("fox" → "fax"). */
const mishear = (word: string): string => {
  const swaps: Record<string, string> = {
    a: "e",
    e: "a",
    i: "e",
    o: "a",
    u: "o",
    A: "E",
    E: "A",
    I: "E",
    O: "A",
    U: "O",
  };
  const match = /[aeiouAEIOU]/.exec(word);
  if (!match) return `${word}${word.slice(-1)}`;
  return (
    word.slice(0, match.index) + swaps[match[0]] + word.slice(match.index + 1)
  );
};

/**
 * Turn a sentence into engine-like snapshots: tentative text runs 1–3 words
 * ahead, committed text trails it, and one word (the 4th) is first misheard
 * then corrected to show in-place revision and crystallization.
 */
export function buildStreamScript(sampleText: string): StreamTextEvent[] {
  const words = sampleText.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [EMPTY_STREAM];
  const advance = [2, 1, 2, 2, 3, 2, 2, 3, 2, 3];
  const revisionIndex = words.length > 4 ? 3 : -1;
  const snapshots: StreamTextEvent[] = [];
  let heard = 0;
  let committed = 0;
  let revisionShown = false;
  let step = 0;
  while (heard < words.length) {
    heard = Math.min(words.length, heard + advance[step % advance.length]);
    committed = Math.max(committed, heard - 3);
    const tentativeWords = words.slice(committed, heard);
    if (!revisionShown && revisionIndex >= committed && revisionIndex < heard) {
      revisionShown = true;
      tentativeWords[revisionIndex - committed] = mishear(words[revisionIndex]);
    }
    snapshots.push({
      committed: words.slice(0, committed).join(" "),
      tentative: tentativeWords.join(" "),
    });
    step++;
  }
  snapshots.push({ committed: words.join(" "), tentative: "" });
  return snapshots;
}

const streamSeconds = (script: readonly StreamTextEvent[]): number =>
  Math.max(
    MIN_STREAM_SECONDS,
    ARMING_SECONDS + script.length * STEP_SECONDS + 0.6,
  );

/** Total length of one Live loop (streaming, then working). */
export const liveCycleSeconds = (script: readonly StreamTextEvent[]): number =>
  streamSeconds(script) + WORKING_SECONDS;

/** Simulator state for `mode` at `time` seconds into the current loop. */
export const simulationStateAt = (
  mode: PreviewMode,
  time: number,
  script: readonly StreamTextEvent[],
  sessionKey: number,
): OverlaySimState => {
  switch (mode) {
    case "idle":
      return {
        stream: EMPTY_STREAM,
        phase: "listening",
        finalizing: false,
        elapsed: 0,
        sessionKey,
      };
    case "working":
      return {
        stream: EMPTY_STREAM,
        phase: "working",
        finalizing: true,
        elapsed: 0,
        sessionKey,
      };
    case "listening":
      return {
        stream: EMPTY_STREAM,
        phase: time < ARMING_SECONDS ? "arming" : "listening",
        finalizing: false,
        elapsed: Math.floor(time),
        sessionKey,
      };
    case "live": {
      const streaming = streamSeconds(script);
      if (time < ARMING_SECONDS) {
        return {
          stream: EMPTY_STREAM,
          phase: "arming",
          finalizing: false,
          elapsed: 0,
          sessionKey,
        };
      }
      if (time < streaming) {
        const step = Math.min(
          script.length - 1,
          Math.floor((time - ARMING_SECONDS) / STEP_SECONDS),
        );
        return {
          stream: script[step],
          phase: "listening",
          finalizing: false,
          elapsed: Math.floor(time),
          sessionKey,
        };
      }
      return {
        stream: script[script.length - 1],
        phase: "working",
        finalizing: true,
        elapsed: Math.floor(streaming),
        sessionKey,
      };
    }
  }
};

const sameState = (a: OverlaySimState, b: OverlaySimState): boolean =>
  a.phase === b.phase &&
  a.finalizing === b.finalizing &&
  a.elapsed === b.elapsed &&
  a.sessionKey === b.sessionKey &&
  a.stream.committed === b.stream.committed &&
  a.stream.tentative === b.stream.tentative;

/**
 * Drive a preview `OverlayCard`. One rAF loop advances the timeline and
 * writes the spectrum while a listening phase is shown; it stops entirely for
 * Idle/Working, while `paused` (e.g. the stage is off-screen), and — via rAF
 * itself — while the document is hidden. React state only changes when the
 * visible state does (script step, phase, timer second).
 */
export function useOverlaySimulation(options: {
  mode: PreviewMode;
  paused: boolean;
  /** Localized sentence for the scripted transcript. */
  sampleText?: string;
}): {
  spectrumRef: MutableRefObject<Float32Array>;
  state: OverlaySimState;
  restart: () => void;
} {
  const { mode, paused, sampleText } = options;
  const spectrumRef = useRef<Float32Array>(createSpectrum());
  const script = useMemo(
    () => buildStreamScript(sampleText ?? DEFAULT_SAMPLE_TEXT),
    [sampleText],
  );
  const clockRef = useRef({ time: 0, session: 1 });
  const [epoch, setEpoch] = useState(0);
  const [state, setState] = useState<OverlaySimState>(() =>
    simulationStateAt(mode, 0, script, clockRef.current.session),
  );

  const restart = useCallback(() => setEpoch((value) => value + 1), []);

  // Reset the timeline whenever the mode, script or restart epoch changes.
  useEffect(() => {
    const clock = clockRef.current;
    clock.time = 0;
    clock.session += 1;
    spectrumRef.current.fill(0);
    const next = simulationStateAt(mode, 0, script, clock.session);
    setState((current) => (sameState(current, next) ? current : next));
  }, [mode, script, epoch]);

  useEffect(() => {
    if (paused || mode === "idle" || mode === "working") {
      spectrumRef.current.fill(0);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const cycle = liveCycleSeconds(script);
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const clock = clockRef.current;
      clock.time += dt;
      if (mode === "live" && clock.time >= cycle) {
        clock.time = 0;
        clock.session += 1;
      }
      const next = simulationStateAt(mode, clock.time, script, clock.session);
      sampleSimulatedSpectrum(
        clock.time,
        spectrumRef.current,
        next.phase === "listening",
      );
      setState((current) => (sameState(current, next) ? current : next));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, paused, script, epoch]);

  return { spectrumRef, state, restart };
}
