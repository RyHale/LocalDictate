import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { Theme } from "@/bindings";
import { AccentPicker } from "@/components/settings/appearance/AccentPicker";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SettingContainer } from "@/components/ui/SettingContainer";
import { useSettings } from "@/hooks/useSettings";
import { applyTheme } from "@/lib/utils/theme";

interface ThemeSelectorProps {
  descriptionMode?: "inline" | "tooltip";
  grouped?: boolean;
}

export const ThemeSelector: React.FC<ThemeSelectorProps> = React.memo(
  ({ descriptionMode = "tooltip", grouped = false }) => {
    const { t } = useTranslation();
    const { settings, updateSetting } = useSettings();

    const currentTheme: Theme = settings?.theme ?? "system";

    const themeOptions = [
      {
        value: "system" as Theme,
        label: t("theme.options.system"),
        icon: <Monitor className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        value: "light" as Theme,
        label: t("theme.options.light"),
        icon: <Sun className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        value: "dark" as Theme,
        label: t("theme.options.dark"),
        icon: <Moon className="h-3.5 w-3.5" aria-hidden="true" />,
      },
    ];

    const handleThemeChange = async (theme: Theme) => {
      applyTheme(theme);
      try {
        await updateSetting("theme", theme);
      } catch {
        applyTheme(currentTheme);
      }
    };

    return (
      <>
        <SettingContainer
          title={t("theme.title")}
          description={t("theme.description")}
          descriptionMode={descriptionMode}
          grouped={grouped}
        >
          <SegmentedControl
            options={themeOptions}
            value={currentTheme}
            onChange={(theme) => void handleThemeChange(theme)}
            ariaLabel={t("theme.title")}
          />
        </SettingContainer>
        <AccentPicker descriptionMode={descriptionMode} grouped={grouped} />
      </>
    );
  },
);

ThemeSelector.displayName = "ThemeSelector";
