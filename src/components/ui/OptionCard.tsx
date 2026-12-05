import React from "react";
import { Check } from "lucide-react";

interface OptionCardProps {
  selected: boolean;
  onClick: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  label: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const OptionCard: React.FC<OptionCardProps> = ({
  selected,
  onClick,
  onMouseEnter,
  onMouseLeave,
  label,
  ariaLabel,
  disabled = false,
  className = "",
  children,
}) => {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={ariaLabel ?? label}
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={
        selected
          ? {
              boxShadow:
                "0 0 0 2px var(--color-logo-primary), 0 0 0 5px color-mix(in oklch, var(--color-logo-primary) 18%, transparent)",
            }
          : undefined
      }
      className={`group relative flex flex-col overflow-hidden rounded-[var(--radius-control)] border text-start transition-[transform,box-shadow,border-color] duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
        selected
          ? "border-transparent bg-background-raised"
          : "border-hairline bg-background-raised/70 hover:-translate-y-[1px] hover:border-border hover:shadow-[var(--shadow-card)]"
      } ${className}`}
    >
      <div className="relative w-full overflow-hidden">{children}</div>
      <div className="flex items-center justify-between gap-1.5 px-2.5 py-2">
        <span
          className={`truncate text-[12px] font-medium transition-colors ${
            selected ? "text-text" : "text-text/75 group-hover:text-text"
          }`}
        >
          {label}
        </span>
        {selected && (
          <span
            aria-hidden="true"
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-background-ui text-on-accent"
          >
            <Check className="h-2.5 w-2.5 stroke-[3]" />
          </span>
        )}
      </div>
    </button>
  );
};
