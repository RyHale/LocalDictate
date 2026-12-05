import React from "react";
import { SettingContainer } from "./SettingContainer";

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  isUpdating?: boolean;
  label: string;
  description: string;
  descriptionMode?: "inline" | "tooltip";
  grouped?: boolean;
  tooltipPosition?: "top" | "bottom";
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  isUpdating = false,
  label,
  description,
  descriptionMode = "tooltip",
  grouped = false,
  tooltipPosition = "top",
}) => {
  return (
    <SettingContainer
      title={label}
      description={description}
      descriptionMode={descriptionMode}
      grouped={grouped}
      disabled={disabled}
      tooltipPosition={tooltipPosition}
    >
      <label
        className={`group/toggle inline-flex items-center ${disabled || isUpdating ? "cursor-not-allowed" : "cursor-pointer"}`}
      >
        <input
          type="checkbox"
          value=""
          className="sr-only peer"
          checked={checked}
          disabled={disabled || isUpdating}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span
          className="toggle-track relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-text/12 transition-[background-color,box-shadow] duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-logo-primary peer-checked:bg-background-ui peer-disabled:opacity-50"
          style={
            checked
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
              checked
                ? "translate-x-[18px] rtl:-translate-x-[18px] group-active/toggle:translate-x-[15px] rtl:group-active/toggle:-translate-x-[15px]"
                : "translate-x-[2px] rtl:-translate-x-[2px]"
            }`}
          />
        </span>
      </label>
      {isUpdating && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-4 h-4 border-2 border-logo-primary border-t-transparent rounded-full animate-spin"></div>
        </div>
      )}
    </SettingContainer>
  );
};
