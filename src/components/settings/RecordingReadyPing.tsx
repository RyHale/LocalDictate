import React from "react";
import { Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { commands } from "@/bindings";
import { Button } from "@/components/ui/Button";
import { SettingContainer } from "@/components/ui/SettingContainer";
import { useSettings } from "@/hooks/useSettings";

interface RecordingReadyPingProps {
  descriptionMode?: "inline" | "tooltip";
  grouped?: boolean;
}

export const RecordingReadyPing: React.FC<RecordingReadyPingProps> = React.memo(
  ({ descriptionMode = "tooltip", grouped = false }) => {
    const { t } = useTranslation();
    const { getSetting, updateSetting, isUpdating } = useSettings();

    const enabled = getSetting("recording_ready_ping") ?? true;
    const updating = isUpdating("recording_ready_ping");

    const handlePreview = () => {
      void commands.previewRecordingReadyPing();
    };

    return (
      <SettingContainer
        title={t("settings.sound.readyPing.label")}
        description={t("settings.sound.readyPing.description")}
        descriptionMode={descriptionMode}
        grouped={grouped}
      >
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handlePreview}
            title={t("settings.sound.readyPing.preview")}
            className="gap-1.5"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("settings.sound.readyPing.preview")}</span>
          </Button>
          <label
            className={`group/toggle inline-flex items-center ${
              updating ? "cursor-not-allowed" : "cursor-pointer"
            }`}
          >
            <input
              type="checkbox"
              value=""
              className="sr-only peer"
              checked={enabled}
              disabled={updating}
              aria-label={t("settings.sound.readyPing.label")}
              onChange={(e) =>
                void updateSetting("recording_ready_ping", e.target.checked)
              }
            />
            <span
              className="toggle-track relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-text/12 transition-[background-color,box-shadow] duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-logo-primary peer-checked:bg-background-ui peer-disabled:opacity-50"
              style={
                enabled
                  ? {
                      boxShadow:
                        "inset 0 1px 0 oklch(1 0 0 / 0.25), 0 0 12px -2px color-mix(in oklch, var(--color-logo-primary) calc(var(--glow-strength) * 55%), transparent)",
                    }
                  : {
                      boxShadow: "inset 0 0 0 1px var(--color-hairline)",
                    }
              }
            >
              <span
                className={`pointer-events-none block h-4 w-4 rounded-full bg-[oklch(0.99_0_0)] shadow-[0_1px_2px_oklch(0_0_0/0.35)] transition-[transform,width] duration-[220ms] ease-[cubic-bezier(0.3,1.4,0.5,1)] group-active/toggle:w-[19px] ${
                  enabled
                    ? "translate-x-[18px] rtl:-translate-x-[18px] group-active/toggle:translate-x-[15px] rtl:group-active/toggle:-translate-x-[15px]"
                    : "translate-x-[2px] rtl:-translate-x-[2px]"
                }`}
              />
            </span>
          </label>
        </div>
      </SettingContainer>
    );
  },
);

RecordingReadyPing.displayName = "RecordingReadyPing";
