import React from "react";
import { useTranslation } from "react-i18next";

import type { ThemeAccent } from "@/bindings";
import { SettingContainer } from "@/components/ui/SettingContainer";
import { SwatchPicker } from "@/components/ui/SwatchPicker";
import { useSettings } from "@/hooks/useSettings";
import { applyThemeAccent, THEME_ACCENT_OPTIONS } from "@/lib/utils/theme";

const ACCENT_SWATCH_COLORS: Record<ThemeAccent, string> = {
  blue: "oklch(0.67 0.15 238)",
  violet: "oklch(0.68 0.16 295)",
  teal: "oklch(0.66 0.12 185)",
  rose: "oklch(0.68 0.16 15)",
  amber: "oklch(0.74 0.14 78)",
  platinum: "oklch(0.88 0.005 265)",
  lime: "oklch(0.8 0.18 128)",
  coral: "oklch(0.7 0.16 38)",
};

interface AccentPickerProps {
  descriptionMode?: "inline" | "tooltip";
  grouped?: boolean;
}

export const AccentPicker: React.FC<AccentPickerProps> = ({
  descriptionMode = "tooltip",
  grouped = true,
}) => {
  const { t } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const currentAccent: ThemeAccent = settings?.theme_accent ?? "blue";

  const options = THEME_ACCENT_OPTIONS.map((value) => ({
    value,
    label: t(`theme.accents.${value}`),
    color: ACCENT_SWATCH_COLORS[value],
  }));

  const handleAccentChange = async (accent: ThemeAccent) => {
    applyThemeAccent(accent);
    try {
      await updateSetting("theme_accent", accent);
    } catch {
      applyThemeAccent(currentAccent);
    }
  };

  return (
    <SettingContainer
      title={t("theme.accentTitle")}
      description={t("theme.accentDescription")}
      descriptionMode={descriptionMode}
      grouped={grouped}
    >
      <SwatchPicker
        options={options}
        value={currentAccent}
        onChange={(accent) => void handleAccentChange(accent)}
        ariaLabel={t("theme.accentTitle")}
      />
    </SettingContainer>
  );
};
