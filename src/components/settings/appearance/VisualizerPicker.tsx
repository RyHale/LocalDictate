import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { OverlayVisualizer, WidgetAnimation } from "@/bindings";
import { OptionCard } from "@/components/ui/OptionCard";
import { SettingContainer } from "@/components/ui/SettingContainer";
import { useSettings } from "@/hooks/useSettings";
import {
  applyOverlayVisualizer,
  OVERLAY_VISUALIZER_OPTIONS,
} from "@/lib/utils/theme";
import { sampleSimulatedSpectrum } from "@/overlay/sim/simulate";
import { Visualizer } from "@/overlay/visualizers/Visualizer";

interface VisualizerPickerProps {
  grouped?: boolean;
}

export const VisualizerPicker: React.FC<VisualizerPickerProps> = ({
  grouped = true,
}) => {
  const { t } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const currentVisualizer: OverlayVisualizer =
    settings?.overlay_visualizer ?? "bars";
  const motion: WidgetAnimation = settings?.widget_animation ?? "full";
  const [hovered, setHovered] = useState<OverlayVisualizer | null>(null);
  const spectrumRef = useRef<Float32Array>(new Float32Array(16));

  useEffect(() => {
    if (motion !== "full") {
      spectrumRef.current.fill(0);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (!document.hidden) {
        sampleSimulatedSpectrum(
          (now - start) / 1000,
          spectrumRef.current,
          true,
        );
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [motion]);

  const handleSelect = async (visualizer: OverlayVisualizer) => {
    applyOverlayVisualizer(visualizer);
    try {
      await updateSetting("overlay_visualizer", visualizer);
    } catch {
      applyOverlayVisualizer(currentVisualizer);
    }
  };

  return (
    <SettingContainer
      title={t("appearance.visualizer.title")}
      description={t("appearance.visualizer.description")}
      descriptionMode="tooltip"
      layout="stacked"
      grouped={grouped}
    >
      <div className="@container w-full">
        <div
          role="radiogroup"
          aria-label={t("appearance.visualizer.title")}
          className="grid grid-cols-2 gap-2.5 @[440px]:grid-cols-4"
        >
          {OVERLAY_VISUALIZER_OPTIONS.map((visualizer) => {
            const isSelected = currentVisualizer === visualizer;
            const isAnimating =
              motion === "full" && (isSelected || hovered === visualizer);

            return (
              <OptionCard
                key={visualizer}
                selected={isSelected}
                onClick={() => void handleSelect(visualizer)}
                onMouseEnter={() => setHovered(visualizer)}
                onMouseLeave={() =>
                  setHovered((current) =>
                    current === visualizer ? null : current,
                  )
                }
                label={t(`appearance.visualizer.options.${visualizer}`)}
              >
                <div className="flex h-[58px] w-full items-center justify-center bg-background/40 px-2">
                  <div
                    className="flex h-[32px] w-[96px] items-center justify-center rounded-full px-2.5"
                    style={{
                      background: "var(--ov-sheen), var(--ov-bg)",
                      backgroundClip: "padding-box",
                      border: "1px solid var(--ov-edge)",
                      boxShadow:
                        "inset 0 1px 0 var(--ov-rim), 0 0 0 1px var(--ov-keyline), 0 4px 12px -4px oklch(0 0 0 / 0.4)",
                    }}
                  >
                    <Visualizer
                      visualizer={visualizer}
                      frame={isAnimating ? "listening" : "rest"}
                      spectrumRef={spectrumRef}
                      motion={motion}
                      compact={true}
                    />
                  </div>
                </div>
              </OptionCard>
            );
          })}
        </div>
      </div>
    </SettingContainer>
  );
};
