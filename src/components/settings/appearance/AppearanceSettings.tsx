import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  commands,
  type OverlayVisualizer,
  type UiFontSize,
  type WidgetAnimation,
} from "@/bindings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SettingContainer } from "@/components/ui/SettingContainer";
import { SettingsGroup } from "@/components/ui/SettingsGroup";
import { useSettings } from "@/hooks/useSettings";
import {
  applyUiFontSize,
  applyWidgetAnimation,
  UI_FONT_SIZE_OPTIONS,
  WIDGET_ANIMATION_OPTIONS,
} from "@/lib/utils/theme";
import { AppLanguageSelector } from "../AppLanguageSelector";
import { ThemePackSelector } from "../ThemePackSelector";
import { ThemeSelector } from "../ThemeSelector";
import { OverlayPreviewStage } from "./OverlayPreviewStage";
import { StylePicker } from "./StylePicker";
import { VisualizerPicker } from "./VisualizerPicker";

const FontSizeSelector: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const currentSize: UiFontSize = settings?.ui_font_size ?? "default";

  const sizeGlyphClass: Record<UiFontSize, string> = {
    small: "text-[11px]",
    default: "text-[13px]",
    large: "text-[15px]",
  };

  const options = UI_FONT_SIZE_OPTIONS.map((value) => ({
    value,
    ariaLabel: t(`appearance.fontSize.options.${value}`),
    label: (
      <span className={`font-semibold leading-none ${sizeGlyphClass[value]}`}>
        {t("appearance.fontSize.glyph")}
      </span>
    ),
  }));

  const handleChange = async (size: UiFontSize) => {
    applyUiFontSize(size);
    try {
      await updateSetting("ui_font_size", size);
    } catch {
      applyUiFontSize(currentSize);
    }
  };

  return (
    <SettingContainer
      title={t("appearance.fontSize.title")}
      description={t("appearance.fontSize.description")}
      grouped={true}
    >
      <SegmentedControl
        options={options}
        value={currentSize}
        onChange={(size) => void handleChange(size)}
        ariaLabel={t("appearance.fontSize.title")}
      />
    </SettingContainer>
  );
};

const WidgetAnimationSelector: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const currentLevel: WidgetAnimation = settings?.widget_animation ?? "full";
  const options = WIDGET_ANIMATION_OPTIONS.map((value) => ({
    value,
    label: t(`appearance.widgetAnimation.options.${value}`),
  }));

  const handleChange = async (level: WidgetAnimation) => {
    applyWidgetAnimation(level);
    try {
      await updateSetting("widget_animation", level);
    } catch {
      applyWidgetAnimation(currentLevel);
    }
  };

  return (
    <SettingContainer
      title={t("appearance.widgetAnimation.title")}
      description={t("appearance.widgetAnimation.description")}
      grouped={true}
    >
      <SegmentedControl
        options={options}
        value={currentLevel}
        onChange={(level) => void handleChange(level)}
        ariaLabel={t("appearance.widgetAnimation.title")}
      />
    </SettingContainer>
  );
};

export const AppearanceSettings: React.FC = () => {
  const { t } = useTranslation();
  const { settings, refreshSettings } = useSettings();
  const [switchingClassic, setSwitchingClassic] = useState(false);

  const visualizer: OverlayVisualizer = settings?.overlay_visualizer ?? "bars";
  const motion: WidgetAnimation = settings?.widget_animation ?? "full";
  const activePack = settings?.active_theme_pack ?? "classic";
  const isCharacterThemeActive = activePack !== "classic";

  const handleUseClassic = async () => {
    setSwitchingClassic(true);
    try {
      const result = await commands.applyThemePack("classic");
      if (result.status === "error") throw new Error(result.error);
      await refreshSettings();
    } catch (error) {
      toast.error(t("themePacks.errors.apply"), {
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setSwitchingClassic(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <OverlayPreviewStage visualizer={visualizer} motion={motion} />

      <SettingsGroup title={t("appearance.lookTitle")}>
        <StylePicker grouped={true} />
        <ThemeSelector descriptionMode="tooltip" grouped={true} />
      </SettingsGroup>

      <SettingsGroup title={t("appearance.widgetTitle")}>
        {isCharacterThemeActive && (
          <div className="px-4 py-3">
            <Alert variant="info">
              <span className="flex flex-wrap items-center justify-between gap-3">
                <span>{t("appearance.characterThemeNotice")}</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={switchingClassic}
                  onClick={() => void handleUseClassic()}
                >
                  {t("appearance.useClassicOverlay")}
                </Button>
              </span>
            </Alert>
          </div>
        )}
        <VisualizerPicker grouped={true} />
        <WidgetAnimationSelector />
      </SettingsGroup>

      <SettingsGroup title={t("appearance.interfaceTitle")}>
        <FontSizeSelector />
        <AppLanguageSelector descriptionMode="tooltip" grouped={true} />
      </SettingsGroup>

      <SettingsGroup title={t("appearance.themesTitle")}>
        <ThemePackSelector grouped={true} />
      </SettingsGroup>
    </div>
  );
};
