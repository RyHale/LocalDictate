import React, { useEffect, useRef, useState } from "react";
import { Moon, RotateCcw, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { OverlayVisualizer, WidgetAnimation } from "@/bindings";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { OverlayCard } from "@/overlay/OverlayCard";
import { useOverlaySimulation, type PreviewMode } from "@/overlay/sim/simulate";

interface OverlayPreviewStageProps {
  visualizer: OverlayVisualizer;
  motion: WidgetAnimation;
}

export const OverlayPreviewStage: React.FC<OverlayPreviewStageProps> = ({
  visualizer,
  motion,
}) => {
  const { t } = useTranslation();
  const [previewMode, setPreviewMode] = useState<PreviewMode>("live");
  const [backdrop, setBackdrop] = useState<"dark" | "light">("dark");
  const [isVisible, setIsVisible] = useState(true);
  const [isDocumentHidden, setIsDocumentHidden] = useState(() =>
    typeof document !== "undefined" ? document.hidden : false,
  );
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleVisibility = () => setIsDocumentHidden(document.hidden);
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        setIsVisible(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const paused = !isVisible || isDocumentHidden;
  const { spectrumRef, state, restart } = useOverlaySimulation({
    mode: previewMode,
    paused,
  });

  const modeOptions: Array<{ value: PreviewMode; label: string }> = [
    { value: "idle", label: t("appearance.preview.modes.idle") },
    { value: "listening", label: t("appearance.preview.modes.listening") },
    { value: "live", label: t("appearance.preview.modes.live") },
    { value: "working", label: t("appearance.preview.modes.working") },
  ];

  const cardMode =
    previewMode === "idle"
      ? "idle"
      : previewMode === "live"
        ? "live"
        : "compact";

  const workLabel = t("overlay.transcribing");

  return (
    <div
      ref={stageRef}
      className="relative h-[196px] w-full overflow-hidden rounded-[var(--radius-group)] border border-hairline"
      style={{
        boxShadow: "inset 0 1px 0 var(--color-rim), var(--shadow-card)",
        background:
          backdrop === "dark"
            ? "linear-gradient(145deg, oklch(0.22 0.012 265), oklch(0.145 0.008 265))"
            : "linear-gradient(145deg, oklch(0.95 0.008 250), oklch(0.89 0.012 255))",
      }}
    >
      {/* Ambient wallpaper blobs so translucent glass reads clearly on both light & dark desks */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -top-12 h-44 w-56 rounded-full blur-3xl transition-opacity duration-300"
        style={{
          background:
            backdrop === "dark"
              ? "color-mix(in oklch, var(--color-logo-primary) 26%, transparent)"
              : "color-mix(in oklch, var(--color-logo-primary) 22%, oklch(0.82 0.05 240))",
          opacity: backdrop === "dark" ? 0.55 : 0.45,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-14 -right-8 h-44 w-60 rounded-full blur-3xl transition-opacity duration-300"
        style={{
          background:
            backdrop === "dark"
              ? "oklch(0.45 0.07 285 / 0.22)"
              : "oklch(0.84 0.06 200 / 0.45)",
        }}
      />

      {/* Subtle architectural dot grid for depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            backdrop === "dark"
              ? "radial-gradient(oklch(1 0 0 / 0.07) 1px, transparent 1px)"
              : "radial-gradient(oklch(0.2 0.01 260 / 0.09) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      />

      {/* Top toolbar: mode switcher left, replay + wallpaper toggle right */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-3.5 pt-3">
        <SegmentedControl
          options={modeOptions}
          value={previewMode}
          onChange={setPreviewMode}
          ariaLabel={t("appearance.preview.modeLabel")}
          size="sm"
          variant="glass"
        />

        <div className="flex items-center gap-1.5">
          {previewMode === "live" && (
            <button
              type="button"
              onClick={restart}
              title={t("appearance.preview.replay")}
              aria-label={t("appearance.preview.replay")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] border border-[oklch(1_0_0/0.14)] bg-[oklch(0.14_0.005_265/0.62)] text-[oklch(0.95_0_0/0.8)] transition-colors hover:bg-[oklch(0.18_0.005_265/0.78)] hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setBackdrop((current) => (current === "dark" ? "light" : "dark"))
            }
            title={
              backdrop === "dark"
                ? t("appearance.preview.switchToLightDesk")
                : t("appearance.preview.switchToDarkDesk")
            }
            aria-label={
              backdrop === "dark"
                ? t("appearance.preview.switchToLightDesk")
                : t("appearance.preview.switchToDarkDesk")
            }
            className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] border border-[oklch(1_0_0/0.14)] bg-[oklch(0.14_0.005_265/0.62)] text-[oklch(0.95_0_0/0.85)] transition-colors hover:bg-[oklch(0.18_0.005_265/0.78)] hover:text-white cursor-pointer"
          >
            {backdrop === "dark" ? (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Live 1:1 OverlayCard anchored 20px from the stage bottom */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 flex items-end justify-center px-4">
        <div className="pointer-events-auto w-full">
          <OverlayCard
            mode={cardMode}
            phase={state.phase}
            workLabel={workLabel}
            visualizer={visualizer}
            spectrumRef={spectrumRef}
            stream={previewMode === "live" ? state.stream : undefined}
            finalizing={state.finalizing}
            elapsed={state.elapsed}
            position="bottom"
            motion={motion}
            sessionKey={state.sessionKey}
            embedded={true}
          />
        </div>
      </div>
    </div>
  );
};
