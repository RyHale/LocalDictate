import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { SurfaceStyle, Theme } from "@/bindings";
import { OptionCard } from "@/components/ui/OptionCard";
import { SettingContainer } from "@/components/ui/SettingContainer";
import { useSettings } from "@/hooks/useSettings";
import { applySurfaceStyle, SURFACE_STYLE_OPTIONS } from "@/lib/utils/theme";

interface SurfacePreviewPalette {
  canvas: string;
  sidebar: string;
  raised: string;
  line: string;
  ovBg: string;
  ovRim: string;
  ovAccent: string;
  radius: string;
  sheen?: string;
}

const SURFACE_PREVIEW: Record<
  SurfaceStyle,
  Record<"dark" | "light", SurfacePreviewPalette>
> = {
  obsidian: {
    dark: {
      canvas: "oklch(0.155 0.004 265)",
      sidebar: "oklch(0.125 0.004 265)",
      raised: "oklch(0.205 0.005 265)",
      line: "oklch(1 0 0 / 0.16)",
      ovBg: "linear-gradient(180deg, oklch(0.215 0.004 265 / 0.92), oklch(0.135 0.004 265 / 0.96))",
      ovRim: "oklch(1 0 0 / 0.24)",
      ovAccent: "var(--color-logo-primary)",
      radius: "4px",
      sheen:
        "radial-gradient(80% 60% at 95% 0%, color-mix(in oklch, var(--color-logo-primary) 26%, transparent), transparent 70%)",
    },
    light: {
      canvas: "oklch(0.978 0.002 265)",
      sidebar: "oklch(0.95 0.003 265)",
      raised: "oklch(1 0 0)",
      line: "oklch(0.2 0.01 265 / 0.14)",
      ovBg: "linear-gradient(180deg, oklch(0.215 0.004 265 / 0.9), oklch(0.135 0.004 265 / 0.95))",
      ovRim: "oklch(1 0 0 / 0.22)",
      ovAccent: "var(--color-logo-primary)",
      radius: "4px",
    },
  },
  frost: {
    dark: {
      canvas:
        "linear-gradient(135deg, oklch(0.24 0.03 245), oklch(0.2 0.02 225))",
      sidebar: "oklch(0.22 0.02 240 / 0.65)",
      raised: "oklch(0.34 0.022 240 / 0.58)",
      line: "oklch(1 0 0 / 0.22)",
      ovBg: "linear-gradient(180deg, oklch(0.36 0.02 235 / 0.85), oklch(0.26 0.02 235 / 0.9))",
      ovRim: "oklch(1 0 0 / 0.34)",
      ovAccent: "var(--color-logo-primary)",
      radius: "6px",
      sheen:
        "radial-gradient(70% 70% at 15% 15%, color-mix(in oklch, var(--color-logo-primary) 35%, transparent), transparent 70%)",
    },
    light: {
      canvas:
        "linear-gradient(135deg, oklch(0.93 0.022 235), oklch(0.96 0.014 210))",
      sidebar: "oklch(1 0 0 / 0.5)",
      raised: "oklch(1 0 0 / 0.72)",
      line: "oklch(0.3 0.03 240 / 0.16)",
      ovBg: "linear-gradient(180deg, oklch(0.995 0.003 235 / 0.92), oklch(0.955 0.01 235 / 0.88))",
      ovRim: "oklch(1 0 0)",
      ovAccent: "var(--color-logo-primary)",
      radius: "6px",
    },
  },
  ink: {
    dark: {
      canvas: "oklch(0.165 0.028 272)",
      sidebar: "oklch(0.14 0.026 272)",
      raised: "oklch(0.21 0.034 272)",
      line: "oklch(0.95 0.015 85 / 0.24)",
      ovBg: "linear-gradient(180deg, oklch(0.22 0.038 272 / 0.94), oklch(0.155 0.03 272 / 0.96))",
      ovRim: "oklch(0.92 0.05 272 / 0.24)",
      ovAccent: "oklch(0.95 0.015 85)",
      radius: "3px",
    },
    light: {
      canvas: "oklch(0.968 0.01 85)",
      sidebar: "oklch(0.94 0.014 85)",
      raised: "oklch(0.99 0.006 85)",
      line: "oklch(0.24 0.05 272 / 0.2)",
      ovBg: "oklch(0.985 0.008 85)",
      ovRim: "oklch(1 0 0 / 0.9)",
      ovAccent: "oklch(0.24 0.05 272)",
      radius: "3px",
    },
  },
  studio: {
    dark: {
      canvas: "oklch(0.205 0.006 60)",
      sidebar: "oklch(0.178 0.006 60)",
      raised: "oklch(0.25 0.007 60)",
      line: "oklch(0.94 0.008 80 / 0.18)",
      ovBg: "oklch(0.24 0.007 60)",
      ovRim: "oklch(1 0 0 / 0.14)",
      ovAccent: "var(--color-logo-primary)",
      radius: "3px",
    },
    light: {
      canvas: "oklch(0.925 0.006 75)",
      sidebar: "oklch(0.895 0.007 75)",
      raised: "oklch(0.965 0.005 75)",
      line: "oklch(0.24 0.01 60 / 0.18)",
      ovBg: "oklch(0.97 0.004 75)",
      ovRim: "oklch(1 0 0)",
      ovAccent: "var(--color-logo-primary)",
      radius: "3px",
    },
  },
  classic: {
    dark: {
      canvas: "oklch(0.205 0.012 250)",
      sidebar: "oklch(0.17 0.012 250)",
      raised: "oklch(0.235 0.014 250)",
      line: "oklch(0.955 0.006 240 / 0.16)",
      ovBg: "oklch(0.21 0.012 250)",
      ovRim: "transparent",
      ovAccent: "var(--color-logo-primary)",
      radius: "4px",
    },
    light: {
      canvas: "oklch(0.985 0.004 240)",
      sidebar: "oklch(0.955 0.008 242)",
      raised: "oklch(0.998 0.002 240)",
      line: "oklch(0.205 0.018 250 / 0.16)",
      ovBg: "oklch(0.985 0.004 240)",
      ovRim: "transparent",
      ovAccent: "var(--color-logo-primary)",
      radius: "4px",
    },
  },
};

function useResolvedMode(theme: Theme): "dark" | "light" {
  const [prefersDark, setPrefersDark] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e: MediaQueryListEvent) => setPrefersDark(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  if (theme === "dark") return "dark";
  if (theme === "light") return "light";
  return prefersDark ? "dark" : "light";
}

interface StylePickerProps {
  grouped?: boolean;
}

export const StylePicker: React.FC<StylePickerProps> = ({ grouped = true }) => {
  const { t } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const currentStyle: SurfaceStyle = settings?.surface_style ?? "obsidian";
  const currentTheme: Theme = settings?.theme ?? "system";
  const resolvedMode = useResolvedMode(currentTheme);

  const handleSelect = async (style: SurfaceStyle) => {
    applySurfaceStyle(style);
    try {
      await updateSetting("surface_style", style);
    } catch {
      applySurfaceStyle(currentStyle);
    }
  };

  return (
    <SettingContainer
      title={t("appearance.style.title")}
      description={t("appearance.style.description")}
      descriptionMode="tooltip"
      layout="stacked"
      grouped={grouped}
    >
      <div className="@container w-full">
        <div
          role="radiogroup"
          aria-label={t("appearance.style.title")}
          className="grid grid-cols-3 gap-2.5 @[520px]:grid-cols-5"
        >
          {SURFACE_STYLE_OPTIONS.map((style) => {
            const palette = SURFACE_PREVIEW[style][resolvedMode];
            const label = t(`appearance.style.options.${style}`);
            return (
              <OptionCard
                key={style}
                selected={currentStyle === style}
                onClick={() => void handleSelect(style)}
                label={label}
              >
                <div
                  aria-hidden="true"
                  className="relative flex aspect-[4/3] w-full overflow-hidden"
                  style={{ background: palette.canvas }}
                >
                  {palette.sheen && (
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{ background: palette.sheen }}
                    />
                  )}
                  {/* Mini sidebar strip (22%) */}
                  <div
                    className="flex w-[24%] shrink-0 flex-col gap-1 p-1.5"
                    style={{
                      background: palette.sidebar,
                      borderInlineEnd: `1px solid ${palette.line}`,
                    }}
                  >
                    <span
                      className="h-1 w-full rounded-full"
                      style={{ background: palette.ovAccent, opacity: 0.85 }}
                    />
                    <span
                      className="h-1 w-3/4 rounded-full"
                      style={{ background: palette.line }}
                    />
                    <span
                      className="h-1 w-4/5 rounded-full"
                      style={{ background: palette.line }}
                    />
                  </div>
                  {/* Mini content area + floating capsule */}
                  <div className="relative flex flex-1 flex-col justify-between p-1.5">
                    <div
                      className="flex flex-col gap-1 p-1.5"
                      style={{
                        background: palette.raised,
                        borderRadius: palette.radius,
                        border: `1px solid ${palette.line}`,
                      }}
                    >
                      <span
                        className="h-[5px] w-3/4 rounded-full"
                        style={{ background: palette.line }}
                      />
                      <span
                        className="h-[5px] w-1/2 rounded-full"
                        style={{ background: palette.line, opacity: 0.65 }}
                      />
                    </div>
                    <div className="flex justify-center pb-0.5">
                      <span
                        className="inline-flex h-[10px] w-[42px] items-center justify-center gap-[2px] rounded-full"
                        style={{
                          background: palette.ovBg,
                          boxShadow: `inset 0 1px 0 ${palette.ovRim}, 0 2px 6px oklch(0 0 0 / 0.32)`,
                          border: `1px solid ${palette.line}`,
                        }}
                      >
                        <span
                          className="h-[3px] w-[2px] rounded-full"
                          style={{ background: palette.ovAccent, opacity: 0.7 }}
                        />
                        <span
                          className="h-[5px] w-[2px] rounded-full"
                          style={{ background: palette.ovAccent }}
                        />
                        <span
                          className="h-[4px] w-[2px] rounded-full"
                          style={{
                            background: palette.ovAccent,
                            opacity: 0.85,
                          }}
                        />
                        <span
                          className="h-[3px] w-[2px] rounded-full"
                          style={{ background: palette.ovAccent, opacity: 0.6 }}
                        />
                      </span>
                    </div>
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
