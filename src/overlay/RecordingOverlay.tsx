import { convertFileSrc } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, events } from "@/bindings";
import type {
  OverlayVisualizer,
  StreamPhase,
  StreamPhaseEvent,
  StreamTextEvent,
  StreamWorkKind,
  WidgetAnimation,
} from "@/bindings";
import { syncLanguageFromSettings } from "@/i18n";
import {
  getStoredOverlayVisualizer,
  getStoredWidgetAnimation,
  reducesWidgetMotion,
} from "@/lib/utils/theme";
import {
  createThemeSignalBuilder,
  resolveThemeAssets,
  ThemeScene,
  validateThemeManifest,
  type ThemeLifecycle,
  type ThemeManifestV1,
  type ThemeSignal,
  type ThemeSignalInput,
} from "@/themes";
import { OverlayCard, type OverlayCardProps } from "./OverlayCard";
import { SPECTRUM_BANDS, useSpectrum } from "./visualizers/useSpectrum";

type OverlayState =
  | "idle"
  | "recording"
  | "streaming"
  | "transcribing"
  | "processing";

/** Theme packs receive smoothed levels at ~30 fps (only while one is active). */
const THEME_LEVELS_INTERVAL_MS = 33;

const zeroLevels = (): number[] => Array(SPECTRUM_BANDS).fill(0);

interface ActiveThemePack {
  manifest: unknown;
  root: string;
  source: "classic" | "bundled" | "installed";
}

const joinThemeAssetPath = (root: string, reference: string): string => {
  const separator = root.includes("\\") ? "\\" : "/";
  const cleanRoot = root.replace(/[\\/]+$/, "");
  const cleanReference = reference
    .replace(/^[\\/]+/, "")
    .replace(/[\\/]/g, separator);
  return `${cleanRoot}${separator}${cleanReference}`;
};

const applyClassicThemeFallback = async (): Promise<void> => {
  try {
    const result = await commands.applyThemePack("classic");
    if (result.status === "error") {
      console.warn(
        "Failed to persist the Classic overlay fallback:",
        result.error,
      );
    }
  } catch (error) {
    console.warn("Failed to persist the Classic overlay fallback:", error);
  }
};

const cancelOperation = () => {
  void commands.cancelOperation();
};

const RecordingOverlay: React.FC = () => {
  const { t } = useTranslation();
  // Enabled overlays boot into the ready indicator. The native window remains
  // hidden when the user's overlay style is None.
  const [isVisible, setIsVisible] = useState(true);
  const [state, setState] = useState<OverlayState>("idle");
  // `Stream::play()` returning does not mean hardware callbacks are flowing.
  // Stay visually in an arming state until the backend processes the first
  // actual microphone sample chunk.
  const [captureReady, setCaptureReady] = useState(false);
  const [streamText, setStreamText] = useState<StreamTextEvent>({
    committed: "",
    tentative: "",
  });
  const [phase, setPhase] = useState<StreamPhase>("listening");
  const [workKind, setWorkKind] = useState<StreamWorkKind>("transcribing");
  const [widgetAnimation, setWidgetAnimation] = useState<WidgetAnimation>(
    getStoredWidgetAnimation,
  );
  const [visualizer, setVisualizer] = useState<OverlayVisualizer>(
    getStoredOverlayVisualizer,
  );
  const [elapsed, setElapsed] = useState(0);
  // Bumped on each new recording session so the card remounts fresh (replays
  // the pop-in, resets the transcript engine, never morphs from a stale size).
  const [session, setSession] = useState(0);
  // The Live panel grows downward from a top overlay and upward from a bottom
  // one.
  const [position, setPosition] = useState<"top" | "bottom">("bottom");
  const [themeManifest, setThemeManifest] = useState<ThemeManifestV1>();
  const [themeRevision, setThemeRevision] = useState(0);
  // Smoothed levels for theme packs only. The Classic card reads the raw
  // spectrum ref from its own rAF loop, so mic events never re-render it.
  const [themeLevels, setThemeLevels] = useState<number[]>(zeroLevels);
  const themeSignalBuilderRef = useRef(createThemeSignalBuilder());
  const themeStartedAtRef = useRef(performance.now());
  const latestThemeInputRef = useRef<ThemeSignalInput>({ lifecycle: "idle" });
  const [themeSignal, setThemeSignal] = useState<ThemeSignal>(() =>
    themeSignalBuilderRef.current.current(),
  );
  const smoothedThemeLevelsRef = useRef<number[]>(zeroLevels());

  const spectrum = useSpectrum();
  const { push: pushSpectrum, reset: resetSpectrum } = spectrum;

  const loadActiveTheme = useCallback(async () => {
    try {
      const result = await commands.getActiveThemePack();
      if (result.status === "error") {
        throw new Error(result.error);
      }
      const pack = result.data as ActiveThemePack;
      if (pack.source === "classic") {
        setThemeManifest(undefined);
        setThemeRevision((revision) => revision + 1);
        return;
      }
      const validation = validateThemeManifest(pack.manifest);
      if (!validation.success) {
        console.warn(
          "Active overlay theme is invalid; returning to Classic:",
          validation.errors.join("; "),
        );
        setThemeManifest(undefined);
        setThemeRevision((revision) => revision + 1);
        void applyClassicThemeFallback();
        return;
      }
      const resolved = resolveThemeAssets(validation.manifest, (reference) =>
        convertFileSrc(joinThemeAssetPath(pack.root, reference)),
      );
      setThemeManifest(resolved);
      setThemeRevision((revision) => revision + 1);
    } catch (error) {
      console.warn("Failed to load the active overlay theme:", error);
      setThemeManifest(undefined);
    }
  }, []);

  const handleThemeError = useCallback((error: Error) => {
    console.warn("Overlay theme renderer failed; returning to Classic:", error);
    void applyClassicThemeFallback();
  }, []);

  useEffect(() => {
    void loadActiveTheme();
    const unlisten = listen("theme-pack-changed", () => {
      void loadActiveTheme();
    });
    return () => {
      void unlisten.then((dispose) => dispose());
    };
  }, [loadActiveTheme]);

  useEffect(() => {
    let disposed = false;
    let disposeListeners: (() => void) | undefined;

    const setupEventListeners = async () => {
      const unlistenShow = await listen("show-overlay", async (event) => {
        const overlayState = event.payload as OverlayState;
        // Reset synchronously before settings I/O. A fast microphone can emit
        // recording-ready while the awaits below are in flight; resetting after
        // them would overwrite that event and leave the overlay stuck arming.
        if (
          overlayState === "idle" ||
          overlayState === "recording" ||
          overlayState === "streaming"
        ) {
          setCaptureReady(false);
          resetSpectrum();
          smoothedThemeLevelsRef.current = zeroLevels();
          setThemeLevels(zeroLevels());
          setStreamText({ committed: "", tentative: "" });
          themeStartedAtRef.current = performance.now();
          setThemeSignal(themeSignalBuilderRef.current.reset());
        }

        await syncLanguageFromSettings();
        try {
          const settings = await commands.getAppSettings();
          if (settings.status === "ok") {
            setPosition(
              settings.data.overlay_position === "top" ? "top" : "bottom",
            );
            setWidgetAnimation(settings.data.widget_animation ?? "full");
            setVisualizer(
              settings.data.overlay_visualizer ?? getStoredOverlayVisualizer(),
            );
          }
        } catch {
          // Keep the previous/default placement if settings can't be read.
        }
        setState(overlayState);
        if (overlayState === "recording" || overlayState === "streaming") {
          setSession((s) => s + 1);
        }
        if (overlayState === "streaming") {
          setPhase("listening");
          setWorkKind("transcribing");
          setElapsed(0);
        }
        setIsVisible(true);
      });

      const unlistenHide = await listen("hide-overlay", () => {
        setIsVisible(false);
        setCaptureReady(false);
        resetSpectrum();
      });

      const unlistenReady = await listen("recording-ready", () => {
        setElapsed(0);
        setCaptureReady(true);
      });

      // Write-only: no React state per mic event.
      const unlistenLevel = await listen<number[]>("mic-level", (event) => {
        if (Array.isArray(event.payload)) pushSpectrum(event.payload);
      });

      const unlistenWidgetAnimation = await listen<WidgetAnimation>(
        "widget-animation-changed",
        (event) => setWidgetAnimation(event.payload),
      );

      const unlistenVisualizer = await listen<OverlayVisualizer>(
        "overlay-visualizer-changed",
        (event) => setVisualizer(event.payload),
      );

      const unlistenStream = await events.streamTextEvent.listen((event) => {
        setStreamText(event.payload);
      });

      const unlistenPhase = await events.streamPhaseEvent.listen((event) => {
        const payload: StreamPhaseEvent = event.payload;
        setPhase(payload.phase);
        if (payload.kind) setWorkKind(payload.kind);
      });

      const dispose = () => {
        unlistenShow();
        unlistenHide();
        unlistenReady();
        unlistenLevel();
        unlistenWidgetAnimation();
        unlistenVisualizer();
        unlistenStream();
        unlistenPhase();
      };

      if (disposed) {
        dispose();
        return;
      }

      disposeListeners = dispose;
      await emit("overlay-ready");
    };

    void setupEventListeners();

    return () => {
      disposed = true;
      disposeListeners?.();
    };
  }, [pushSpectrum, resetSpectrum]);

  // Elapsed capture timer starts only once microphone samples are flowing.
  useEffect(() => {
    if (state !== "streaming" || !isVisible || !captureReady) return;
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, [state, isVisible, captureReady]);

  // Theme packs still consume a levels array. Sample the shared spectrum at
  // ~30 fps, only while a pack is active and audio can be flowing.
  useEffect(() => {
    if (!themeManifest || !isVisible || state === "idle") return;
    const id = window.setInterval(() => {
      const raw = spectrum.spectrumRef.current;
      const previous = smoothedThemeLevelsRef.current;
      let changed = false;
      const next = previous.map((value, i) => {
        const smoothed = value * 0.7 + (raw[i] || 0) * 0.3;
        if (Math.abs(smoothed - value) > 0.002) changed = true;
        return smoothed;
      });
      if (!changed) return;
      smoothedThemeLevelsRef.current = next;
      setThemeLevels(next);
    }, THEME_LEVELS_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [themeManifest, isVisible, state, spectrum.spectrumRef]);

  const themeLifecycle: ThemeLifecycle = (() => {
    if (state === "idle") return "idle";
    if (state === "processing") return "processing";
    if (state === "transcribing") return "transcribing";
    if (state === "streaming" && phase === "working") {
      return workKind === "polishing" ? "processing" : "transcribing";
    }
    return captureReady ? "listening" : "arming";
  })();

  latestThemeInputRef.current = {
    lifecycle: themeLifecycle,
    spectrum: themeLevels,
    committedText: streamText.committed,
    tentativeText: streamText.tentative,
    reducedMotion: reducesWidgetMotion(widgetAnimation) ? true : undefined,
  };

  const updateThemeSignal = useCallback(() => {
    setThemeSignal(
      themeSignalBuilderRef.current.update({
        ...latestThemeInputRef.current,
        elapsedSeconds: (performance.now() - themeStartedAtRef.current) / 1000,
      }),
    );
  }, []);

  useEffect(() => {
    if (!themeManifest) return;
    updateThemeSignal();
  }, [
    themeManifest,
    themeLevels,
    streamText,
    themeLifecycle,
    updateThemeSignal,
    widgetAnimation,
  ]);

  // A light heartbeat keeps idle and working sprite clips moving after audio
  // stops.
  useEffect(() => {
    if (!isVisible || !themeManifest || widgetAnimation !== "full") return;
    const id = window.setInterval(updateThemeSignal, 100);
    return () => window.clearInterval(id);
  }, [isVisible, themeManifest, updateThemeSignal, widgetAnimation]);

  if (!isVisible) return null;

  const renderWithTheme = (classicOverlay: React.ReactNode) => {
    if (!themeManifest) return classicOverlay;
    return (
      <div className="ov-theme-stage">
        <ThemeScene
          key={themeRevision}
          classicFallback={classicOverlay}
          manifest={themeManifest}
          onThemeError={handleThemeError}
          signal={themeSignal}
        />
      </div>
    );
  };

  const working =
    state === "transcribing" ||
    state === "processing" ||
    (state === "streaming" && phase === "working");

  const cardMode: OverlayCardProps["mode"] =
    state === "idle" ? "idle" : state === "streaming" ? "live" : "compact";

  const cardPhase: OverlayCardProps["phase"] = working
    ? "working"
    : captureReady
      ? "listening"
      : "arming";

  const polishing =
    state === "processing" ||
    (state === "streaming" && workKind === "polishing");
  const workLabel = polishing
    ? t("overlay.processing")
    : t("overlay.transcribing");

  return renderWithTheme(
    <OverlayCard
      mode={cardMode}
      phase={cardPhase}
      workLabel={workLabel}
      visualizer={visualizer}
      spectrumRef={spectrum.spectrumRef}
      stream={streamText}
      finalizing={state === "streaming" && phase === "working"}
      elapsed={elapsed}
      position={position}
      motion={widgetAnimation}
      sessionKey={session}
      onCancel={cancelOperation}
    />,
  );
};

export default RecordingOverlay;
