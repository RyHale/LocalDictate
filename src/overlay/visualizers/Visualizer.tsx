import React, { useEffect, useRef, useState } from "react";
import type { OverlayVisualizer, WidgetAnimation } from "@/bindings";
// Visualizer styles live with the overlay card; import them here too so the
// settings picker can render a Visualizer on its own.
import "../RecordingOverlay.css";
import {
  createSpectrum,
  spectrumEnergy,
  stepEnvelope,
  type VisualizerDriver,
  type VisualizerFrame,
} from "./useSpectrum";
import {
  BARS_COMPACT_COUNT,
  BARS_COUNT,
  BARS_REST_HEIGHTS,
  createBarsDriver,
} from "./bars";
import {
  createDotsDriver,
  DOTS_COMPACT_COUNT,
  DOTS_COUNT,
  DOTS_REST_COUNT,
} from "./dots";
import { createOrbDriver } from "./orb";
import { createWaveDriver, WAVE_COMPACT_SIZE, WAVE_SIZE } from "./wave";

export type { VisualizerFrame } from "./useSpectrum";

export interface VisualizerProps {
  visualizer: OverlayVisualizer;
  frame: VisualizerFrame;
  spectrumRef: React.RefObject<Float32Array>;
  motion: WidgetAnimation;
  compact?: boolean;
  className?: string;
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const prefersReducedMotion = (): boolean => {
  try {
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  } catch {
    return false;
  }
};

/**
 * The widget-animation setting, downgraded from Full to Reduced when the OS
 * asks for reduced motion. Reduced and Off are always honoured as chosen.
 */
export function useEffectiveMotion(motion: WidgetAnimation): WidgetAnimation {
  const [systemReduced, setSystemReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    let query: MediaQueryList;
    try {
      query = window.matchMedia(REDUCED_MOTION_QUERY);
    } catch {
      return;
    }
    const onChange = () => setSystemReduced(query.matches);
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return motion === "full" && systemReduced ? "reduced" : motion;
}

/** Frames whose motion comes from a rAF loop rather than CSS. */
const needsLoop = (
  visualizer: OverlayVisualizer,
  frame: VisualizerFrame,
): boolean =>
  frame === "listening" ||
  (visualizer === "wave" && (frame === "arming" || frame === "working"));

/** Redraw static canvases when the theme (and so `--ov-viz`) changes. */
const observeThemeChanges = (onChange: () => void): (() => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-accent", "data-surface"],
  });
  let query: MediaQueryList | undefined;
  try {
    query = window.matchMedia("(prefers-color-scheme: dark)");
    query.addEventListener("change", onChange);
  } catch {
    query = undefined;
  }
  return () => {
    observer.disconnect();
    query?.removeEventListener("change", onChange);
  };
};

/**
 * Overlay audio visualizer. Four frames — rest (static, zero CPU), arming,
 * listening, working. Listening runs exactly one rAF loop that smooths the
 * shared spectrum ref and writes straight to the DOM/canvas; it never sets
 * React state. Reduced and Off motion always show the static rest frame.
 */
export const Visualizer: React.FC<VisualizerProps> = ({
  visualizer,
  frame,
  spectrumRef,
  motion,
  compact = false,
  className,
}) => {
  const effectiveMotion = useEffectiveMotion(motion);
  const shownFrame: VisualizerFrame =
    effectiveMotion === "full" ? frame : "rest";
  const rootRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let driver:
      | (VisualizerDriver & { drawStatic?: (f: VisualizerFrame) => void })
      | undefined;
    switch (visualizer) {
      case "bars":
        driver = createBarsDriver(root, compact);
        break;
      case "dots":
        driver = createDotsDriver(root);
        break;
      case "orb":
        driver = createOrbDriver(root);
        break;
      case "wave": {
        const canvas = canvasRef.current;
        if (canvas) driver = createWaveDriver(canvas, compact);
        break;
      }
    }
    if (!driver) return;
    const active = driver;

    if (!needsLoop(visualizer, shownFrame)) {
      if (!active.drawStatic) return () => active.dispose?.();
      const draw = () => active.drawStatic?.(shownFrame);
      draw();
      const stopObserving = observeThemeChanges(draw);
      return () => {
        stopObserving();
        active.dispose?.();
      };
    }

    active.refreshColor?.();
    const stopObserving = active.refreshColor
      ? observeThemeChanges(() => active.refreshColor?.())
      : undefined;
    const env = createSpectrum();
    const start = performance.now();
    let last = start;
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      stepEnvelope(env, spectrumRef.current, dt * 60);
      const elapsed = (now - start) / 1000;
      active.frame({
        env,
        energy: spectrumEnergy(env),
        dt,
        time: elapsed,
        frameTime: elapsed,
        frame: shownFrame,
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      stopObserving?.();
      active.dispose?.();
    };
  }, [visualizer, shownFrame, compact, spectrumRef]);

  const classes = [
    "viz",
    `viz-${visualizer}`,
    compact ? "viz-compact" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const common = {
    ref: rootRef,
    className: classes,
    "data-frame": shownFrame,
    "data-phase": frame,
    "aria-hidden": true,
  } as const;

  if (visualizer === "bars") {
    const resting = shownFrame === "rest";
    const count = resting || compact ? BARS_COMPACT_COUNT : BARS_COUNT;
    return (
      <span {...common}>
        {Array.from({ length: count }, (_, i) => (
          <i
            key={i}
            style={
              {
                "--i": i,
                ...(resting ? { height: `${BARS_REST_HEIGHTS[i]}px` } : null),
              } as React.CSSProperties
            }
          />
        ))}
      </span>
    );
  }

  if (visualizer === "dots") {
    const count =
      shownFrame === "rest"
        ? DOTS_REST_COUNT
        : compact
          ? DOTS_COMPACT_COUNT
          : DOTS_COUNT;
    return (
      <span {...common}>
        {Array.from({ length: count }, (_, i) => (
          <i key={i} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </span>
    );
  }

  if (visualizer === "orb") {
    return (
      <span {...common}>
        <span className="orb-ring" />
        <span className="orb-ring" />
        <span className="orb-ring" />
        <span className="orb-core" />
      </span>
    );
  }

  const size = compact ? WAVE_COMPACT_SIZE : WAVE_SIZE;
  return (
    <span {...common}>
      <canvas
        ref={canvasRef}
        className="viz-wave-canvas"
        style={{ width: `${size.width}px`, height: `${size.height}px` }}
      />
    </span>
  );
};

export default Visualizer;
